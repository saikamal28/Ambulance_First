import json
import logging
import math
from datetime import UTC, datetime, timedelta
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from redis.exceptions import RedisError
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncConnection

from ..config import get_settings
from ..db import get_conn
from ..deps import require_roles
from ..principal import Principal
from ..roles import Role
from ..services import live_location as live
from ..services.bookings import NOTIFY_CHANNEL, iso, num

router = APIRouter(prefix="/api/v1", tags=["drivers and fleet"])
log = logging.getLogger("af.fleet")
MAX_FIX_AGE = timedelta(minutes=2)
staff = require_roles(Role.OPERATOR, Role.SUPERVISOR, Role.ADMIN, Role.REGISTRAR)


class LocationIn(BaseModel):
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)
    speedKmh: float | None = Field(default=None, ge=0)
    headingDegrees: float | None = Field(default=None, ge=0, le=360)
    accuracyMeters: float | None = Field(default=None, ge=0)
    observedAt: datetime | None = None
    source: Literal["DEVICE", "SIMULATED"] = "DEVICE"


class AvailabilityIn(BaseModel):
    status: Literal["available", "offline", "unavailable"]
    # Why the Driver app changed it: the driver switched duty, the phone's location went off or came back,
    # or the driver signed out.
    reason: Literal["DUTY_ON", "DUTY_OFF", "LOCATION_OFF", "LOCATION_ON", "SIGN_OUT"] | None = None


_ALERT_TEXT = {
    "LOCATION_OFF": "turned location off in the Driver app",
    "DUTY_OFF": "went off duty",
    "SIGN_OUT": "signed out of the Driver app",
}


async def _allocated_booking(conn: AsyncConnection, driver_id) -> dict | None:
    """The booking this driver is allocated to or driving now, if any."""
    row = (await conn.execute(text("""
        SELECT sr.id, sr.request_number FROM af_trip_assignments ta
        JOIN af_bookings b ON b.id = ta.booking_id JOIN af_service_requests sr ON sr.id = b.request_id
        WHERE ta.driver_id = :d AND ta.assignment_status IN ('assigned', 'accepted')
          AND COALESCE(sr.workflow_status, '') NOT IN ('COMPLETED', 'CANCELLED')
        ORDER BY ta.assigned_at DESC LIMIT 1"""), {"d": driver_id})).mappings().first()
    return dict(row) if row else None


async def _alert_operations(conn: AsyncConnection, p: Principal, reason: str) -> bool:
    """Tells every operator and supervisor; with an allocated booking also opens an exception on it."""
    from .field_ops import _new_id, _save, now_iso
    from ..services.notifications import notify_users, staff_user_ids
    d = (await conn.execute(text("SELECT full_name, phone FROM af_drivers WHERE id = :d"),
                            {"d": p.driver_id})).mappings().first() or {"full_name": "A driver", "phone": None}
    booking = await _allocated_booking(conn, p.driver_id)
    what = _ALERT_TEXT.get(reason, "is unavailable")
    on = f" while allocated to {booking['request_number']}" if booking else ""
    body = f"{d['full_name']} {what}{on}. Call {d['phone'] or 'the driver'}."
    record = None
    if booking:
        exc_id = _new_id("DRV")
        record = {"id": exc_id, "bookingId": str(booking["id"]), "bookingReference": booking["request_number"],
                  "category": "FLEET_CONFLICT", "severity": "HIGH", "status": "OPEN", "reason": body,
                  "owner": "Operations",
                  "nextAllowedAction": "Call the driver. If they cannot continue, reassign the booking to another ambulance.",
                  "evidenceSummary": f"Reported by the Driver app ({reason}).", "createdAt": now_iso(),
                  "driverAlert": reason}
        await _save(conn, "EXCEPTION", exc_id, booking["id"], record, p.user_id)
    await notify_users(conn, await staff_user_ids(conn, ("operator", "supervisor")), "DRIVER_ALERT",
                       f"{d['full_name']} {what}", body,
                       entity_type="service_request" if booking else None, entity_id=booking["id"] if booking else None)
    return True


@router.post("/drivers/me/location", status_code=202)
async def post_location(body: LocationIn, p: Principal = Depends(require_roles(Role.DRIVER)),
                        conn: AsyncConnection = Depends(get_conn, scope="function")):
    """Driver app GPS fix, pushed live to Operations and to the customer of the active trip.

    With Redis (AF_REDIS_URL) the fix is kept in Redis and PostgreSQL gets at most one write per driver every
    AF_LOCATION_PERSIST_SECONDS (plus the first fix of each trip). Without Redis every fix goes to PostgreSQL."""
    now = datetime.now(UTC)
    at = body.observedAt or now
    if at.tzinfo is None:
        at = at.replace(tzinfo=UTC)
    # Apps send a fix as soon as they have it. A time ahead of ours, or minutes behind, is a phone with a wrong
    # clock: taken as sent it would freeze this driver's position, or show the customer "last seen 2 h ago".
    if at > now or at < now - MAX_FIX_AGE:
        at = now
    active = await live.active_trip(conn, p.driver_id)
    data = {"driverId": p.subject_id, "bookingId": active.get("request_id"),
            "lat": body.lat, "lng": body.lng, "speedKmh": body.speedKmh, "headingDegrees": body.headingDegrees,
            "observedAt": iso(at), "source": body.source}
    message = {"t": "location", "driver": str(p.driver_id), "customer": active.get("customer_id"), "data": data}
    fix = data | {"accuracyMeters": body.accuracyMeters, "at": at, "tripId": active.get("trip_id")}
    sent = False
    if live.configured():
        stored = {k: v for k, v in fix.items() if k != "at"}
        try:
            save = await live.store_live(p.driver_id, stored, active.get("trip_id"))
            await live.publish(message)
            sent = True
        except (RedisError, OSError):
            log.warning("redis did not answer; sending this GPS fix through the database")
        if sent and save:
            await live.persist(conn, p.driver_id, fix, active)
            await conn.commit()
    if not sent:
        await live.persist(conn, p.driver_id, fix, active)
        await conn.execute(text("SELECT pg_notify(:c, :p)"), {"c": NOTIFY_CHANNEL, "p": json.dumps(message)})
        await conn.commit()
    return {"accepted": True, "bookingId": data["bookingId"]}


@router.put("/drivers/me/availability")
async def set_availability(body: AvailabilityIn, p: Principal = Depends(require_roles(Role.DRIVER)),
                           conn: AsyncConnection = Depends(get_conn, scope="function")):
    """Duty on/off from the Driver app. Going off duty, signing out or losing location while allocated to a
    booking alerts Operations (notification + an exception on the booking). Location off always alerts."""
    cur = (await conn.execute(text("SELECT availability_status FROM af_drivers WHERE id = :d FOR UPDATE"),
                              {"d": p.driver_id})).scalar()
    leaving = body.status != "available"
    alert = False
    if leaving and body.reason in _ALERT_TEXT:
        allocated = await _allocated_booking(conn, p.driver_id)
        if body.reason == "LOCATION_OFF" or allocated:
            alert = await _alert_operations(conn, p, body.reason)
    if cur == "on_trip" and not (await live.active_trip_now(conn, p.driver_id)):
        cur = "available"  # left over from a trip that was taken away or closed: do not lock the driver in
    if cur == "on_trip":
        if body.reason in ("LOCATION_OFF", "LOCATION_ON", "DUTY_ON"):  # keep the trip; Operations has been told
            await conn.commit()
            return {"status": cur, "alerted": alert}
        raise HTTPException(409, "Finish or hand over the current trip first")
    await conn.execute(text("UPDATE af_drivers SET availability_status = :s, updated_at = now() WHERE id = :d"),
                       {"s": body.status, "d": p.driver_id})
    if leaving:
        await live.forget_live(p.driver_id)
    await conn.execute(text("SELECT pg_notify(:c, :p)"), {"c": NOTIFY_CHANNEL, "p": json.dumps(
        {"t": "ops", "kinds": ["DIRECTORY"], "by": str(p.user_id)})})
    await conn.commit()
    return {"status": body.status, "alerted": alert}


def _location_row(r, fix: dict | None, distance_km: float | None = None) -> dict:
    out = {"driverId": r["driver_code"] or str(r["id"]), "driverName": r["full_name"],
           "availability": r["availability_status"], "vehicleId": r["vehicle_code"],
           "vehicleNumber": r["registration_number"], "lat": num(r["latitude"]), "lng": num(r["longitude"]),
           "speedKmh": num(r["speed_kmh"]), "headingDegrees": num(r["heading_degrees"]),
           "source": r["location_source"], "observedAt": iso(r["recorded_at"]), "live": False}
    if fix:  # newer live fix from Redis
        out |= {"lat": fix["lat"], "lng": fix["lng"], "speedKmh": fix.get("speedKmh"),
                "headingDegrees": fix.get("headingDegrees"), "source": fix.get("source"),
                "observedAt": fix["observedAt"], "live": True}
    if distance_km is not None:
        out["distanceKm"] = round(distance_km, 2)
    return out


FLEET_SQL = """
    SELECT d.id, d.driver_code, d.full_name, d.availability_status, COALESCE(a.vehicle_code, a.id::text) AS vehicle_code,
           a.registration_number,
           d.last_latitude AS latitude, d.last_longitude AS longitude, d.last_speed_kmh AS speed_kmh,
           d.last_heading_degrees AS heading_degrees, d.last_location_source AS location_source,
           d.last_location_at AS recorded_at
    FROM af_drivers d LEFT JOIN af_ambulances a ON a.id = d.last_ambulance_id"""


@router.get("/fleet/locations")
async def fleet_locations(p: Principal = Depends(staff), conn: AsyncConnection = Depends(get_conn, scope="function")):
    """Every driver's latest known position: live from Redis when it is running, else the last stored fix."""
    rows = (await conn.execute(text(FLEET_SQL + " WHERE d.last_location_at IS NOT NULL"
                                                " ORDER BY d.last_location_at DESC"))).mappings().all()
    fixes = await live.latest([r["id"] for r in rows])
    out = [_location_row(r, fixes.get(str(r["id"]))) for r in rows]
    out.sort(key=lambda x: x["observedAt"] or "", reverse=True)
    return {"locations": out}


@router.get("/fleet/nearest")
async def fleet_nearest(lat: float = Query(ge=-90, le=90), lng: float = Query(ge=-180, le=180),
                        radiusKm: float = Query(default=15, gt=0, le=200), limit: int = Query(default=5, ge=1, le=50),
                        availableOnly: bool = True,
                        shape: Literal["circle", "square", "rhombus"] = Query(
                            default="square", description="Search area around the pickup: circle (radius), square "
                            "(box 2 x radiusKm wide) or rhombus (diamond: north-south + east-west km <= radiusKm)"),
                        p: Principal = Depends(staff),
                        conn: AsyncConnection = Depends(get_conn, scope="function")):
    """Nearest ambulances to a pickup point, nearest first. Uses the Redis GEO index of live fixes when Redis is
    running, otherwise fixes stored in PostgreSQL within AF_NEAREST_MAX_AGE_MINUTES."""
    avail = " AND d.availability_status = 'available'" if availableOnly else ""
    hits = await live.nearest(lat, lng, radiusKm, limit, shape)
    if hits is not None:
        if not hits:
            return {"source": "redis", "shape": shape, "drivers": []}
        dist = dict(hits)
        rows = (await conn.execute(text(FLEET_SQL + " WHERE d.id = ANY(CAST(:ids AS uuid[]))" + avail),
                                   {"ids": list(dist)})).mappings().all()
        fixes = await live.latest([r["id"] for r in rows])
        out = [_location_row(r, fixes.get(str(r["id"])), dist[str(r["id"])]) for r in rows]
        out.sort(key=lambda x: x["distanceKm"])
        return {"source": "redis", "shape": shape, "drivers": out[:limit]}
    # Box pre-filter in SQL (cheap, uses plain comparisons), exact shape check below.
    dlat = radiusKm / 111.32
    dlng = radiusKm / (111.32 * max(0.01, math.cos(math.radians(lat))))
    rows = (await conn.execute(text(f"""
        SELECT * FROM (
            SELECT f.*, 6371 * 2 * asin(sqrt(power(sin(radians(f.latitude - :lat) / 2), 2) + cos(radians(:lat))
                   * cos(radians(f.latitude)) * power(sin(radians(f.longitude - :lng) / 2), 2))) AS km
            FROM ({FLEET_SQL} WHERE d.last_location_at > now() - make_interval(mins => :age){avail}
                  AND d.last_latitude BETWEEN :lat_lo AND :lat_hi
                  AND d.last_longitude BETWEEN :lng_lo AND :lng_hi) f
        ) x ORDER BY km"""),
        {"lat": lat, "lng": lng, "lat_lo": lat - dlat, "lat_hi": lat + dlat, "lng_lo": lng - dlng, "lng_hi": lng + dlng,
         "age": get_settings().nearest_max_age_minutes}
    )).mappings().all()
    rows = [r for r in rows if live.in_area(shape, lat, lng, float(r["latitude"]), float(r["longitude"]), radiusKm)]
    return {"source": "postgres", "shape": shape,
            "drivers": [_location_row(r, None, float(r["km"])) for r in rows[:limit]]}
