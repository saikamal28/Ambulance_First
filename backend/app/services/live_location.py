"""Live driver GPS in Redis; PostgreSQL keeps the throttled history.

With AF_REDIS_URL set, every driver fix goes to Redis only:
  af:loc:{driver_uuid}         latest fix as JSON, expires after AF_LIVE_LOCATION_TTL_SECONDS (driver went quiet = gone)
  af:loc:trip:{trip_uuid}      the same fix, keyed by the active trip (for booking views)
  af:geo:drivers               GEO index of the latest fixes, for nearest-ambulance search
  af:locations                 pub/sub channel; every API process forwards it to its WebSocket clients
PostgreSQL (af_drivers.last_*, af_trip_locations) is written at most every AF_LOCATION_PERSIST_SECONDS per driver,
on the first fix of a new trip, and at trip events (stage change, completion, cancellation).

Without AF_REDIS_URL everything works as before: each fix is written to PostgreSQL and sent with NOTIFY.
"""
import json
import math
import logging
from typing import Any
from uuid import UUID

from sqlalchemy import text

from ..config import get_settings

log = logging.getLogger("af.live_location")

CHANNEL = "af:locations"
GEO_KEY = "af:geo:drivers"
_client = None


def configured() -> bool:
    return bool(get_settings().redis_url)


def client():
    """Shared redis.asyncio client (lazy). Only call when configured()."""
    global _client
    if _client is None:
        import redis.asyncio as aioredis
        _client = aioredis.from_url(get_settings().redis_url, decode_responses=True, health_check_interval=30)
    return _client


async def close() -> None:
    global _client
    if _client is not None:
        await _client.aclose()
        _client = None


def _loc_key(driver_id) -> str:
    return f"af:loc:{driver_id}"


def _trip_key(trip_id) -> str:
    return f"af:loc:trip:{trip_id}"


def _active_key(driver_id) -> str:
    return f"af:loc:active:{driver_id}"


def _saved_key(driver_id) -> str:
    return f"af:loc:saved:{driver_id}"


# ---- active trip lookup, cached briefly so a fix every few seconds does not query PostgreSQL each time ----

ACTIVE_SQL = """
    SELECT t.id AS trip_id, ta.ambulance_id, b.request_id, sr.customer_id
    FROM af_trips t JOIN af_trip_assignments ta ON ta.id = t.assignment_id
    JOIN af_bookings b ON b.id = t.booking_id JOIN af_service_requests sr ON sr.id = b.request_id
    WHERE ta.driver_id = :d AND ta.assignment_status = 'accepted' AND t.trip_status NOT IN ('completed', 'cancelled')
    ORDER BY t.created_at DESC LIMIT 1"""


async def active_trip(conn, driver_id: UUID) -> dict:
    """{'trip_id', 'ambulance_id', 'request_id', 'customer_id'} as strings, or {} when the driver has no live trip.
    The ambulance falls back to the driver's current vehicle assignment."""
    r = client() if configured() else None
    if r is not None:
        try:
            cached = await r.get(_active_key(driver_id))
        except Exception:  # Redis is down: the database knows too
            log.warning("redis read failed; using the database for the active trip")
            r, cached = None, None
        if cached is not None:
            return json.loads(cached)
    row = (await conn.execute(text(ACTIVE_SQL), {"d": driver_id})).first()
    out: dict[str, Any] = {}
    if row:
        out = {"trip_id": str(row.trip_id), "ambulance_id": str(row.ambulance_id) if row.ambulance_id else None,
               "request_id": str(row.request_id), "customer_id": str(row.customer_id) if row.customer_id else None}
    else:
        amb = (await conn.execute(text(
            "SELECT ambulance_id FROM af_driver_ambulance_assignments WHERE driver_id = :d AND unassigned_at IS NULL"),
            {"d": driver_id})).scalar()
        out = {"ambulance_id": str(amb)} if amb else {}
    if r is not None:
        try:
            await r.set(_active_key(driver_id), json.dumps(out), ex=get_settings().active_trip_cache_seconds)
        except Exception:
            log.warning("redis write failed")
    return out


async def active_trip_now(conn, driver_id: UUID) -> bool:
    """Is the driver on a trip according to the database (not the cache)?"""
    return (await conn.execute(text(ACTIVE_SQL), {"d": driver_id})).first() is not None


async def forget_active(driver_id) -> None:
    """Call when a driver's trip starts, changes stage or ends, so the next fix reads the new trip."""
    if configured() and driver_id:
        try:
            await client().delete(_active_key(driver_id))
        except Exception:
            log.exception("redis delete failed")


# ---- writes ----

async def forget_live(driver_id) -> None:
    """Driver went off duty or lost location: take them off the live map and the nearest-driver index."""
    if configured() and driver_id:
        try:
            r = client()
            await r.delete(_loc_key(driver_id))
            await r.zrem(GEO_KEY, str(driver_id))
        except Exception:
            log.exception("redis delete failed")


async def store_live(driver_id: UUID, fix: dict, trip_id: str | None) -> bool:
    """Keep the fix in Redis. Returns True when PostgreSQL should also get it (throttle window passed or new trip)."""
    s = get_settings()
    r = client()
    body = json.dumps(fix)
    marker = trip_id or "-"
    async with r.pipeline(transaction=False) as pipe:
        pipe.set(_loc_key(driver_id), body, ex=s.live_location_ttl_seconds)
        if trip_id:
            pipe.set(_trip_key(trip_id), body, ex=s.live_location_ttl_seconds)
        pipe.geoadd(GEO_KEY, (fix["lng"], fix["lat"], str(driver_id)))
        pipe.get(_saved_key(driver_id))
        res = await pipe.execute()
    last_saved = res[-1]
    if last_saved is None or last_saved != marker:
        await r.set(_saved_key(driver_id), marker, ex=s.location_persist_seconds)
        return True
    return False


async def publish(message: dict) -> None:
    await client().publish(CHANNEL, json.dumps(message))


async def persist(conn, driver_id: UUID, fix: dict, active: dict) -> None:
    """Write one fix to PostgreSQL: the driver's latest position and, during a trip, a breadcrumb."""
    args = {"d": driver_id, "a": active.get("ambulance_id"), "lat": fix["lat"], "lng": fix["lng"],
            "sp": fix.get("speedKmh"), "hd": fix.get("headingDegrees"), "acc": fix.get("accuracyMeters"),
            "src": fix.get("source") or "DEVICE", "at": fix["at"]}
    await conn.execute(text("""
        UPDATE af_drivers SET last_ambulance_id = COALESCE(CAST(:a AS uuid), last_ambulance_id), last_latitude = :lat,
            last_longitude = :lng, last_speed_kmh = :sp, last_heading_degrees = :hd, last_accuracy_meters = :acc,
            last_location_source = :src, last_location_at = :at
        WHERE id = :d AND (last_location_at IS NULL OR last_location_at <= :at)"""), args)
    if active.get("trip_id"):
        await conn.execute(text("""
            INSERT INTO af_trip_locations (trip_id, latitude, longitude, speed_kmh, heading_degrees, accuracy_meters,
                location_source, recorded_at) VALUES (:t, :lat, :lng, :sp, :hd, :acc, :src, :at)"""),
            args | {"t": active["trip_id"]})


async def flush_trip(conn, driver_id: UUID | None, trip_id) -> None:
    """At a trip event, save the driver's latest live fix to PostgreSQL so the trip history has it."""
    if not configured() or not driver_id:
        return
    try:
        raw = await client().get(_loc_key(driver_id))
    except Exception:
        log.exception("redis read failed")
        return
    await forget_active(driver_id)
    if not raw:
        return
    fix = json.loads(raw)
    from datetime import datetime
    fix["at"] = datetime.fromisoformat(fix["observedAt"])
    have = (await conn.execute(text("SELECT 1 FROM af_trip_locations WHERE trip_id = :t AND recorded_at = :at"),
                               {"t": trip_id, "at": fix["at"]})).first() if trip_id else None
    await persist(conn, driver_id, fix, {"trip_id": None if have else (str(trip_id) if trip_id else None)})


# ---- reads ----

async def latest(driver_ids: list) -> dict[str, dict]:
    """Live fixes by driver uuid (only drivers seen within the TTL)."""
    if not configured() or not driver_ids:
        return {}
    try:
        vals = await client().mget([_loc_key(d) for d in driver_ids])
    except Exception:
        log.exception("redis read failed")
        return {}
    return {str(d): json.loads(v) for d, v in zip(driver_ids, vals, strict=True) if v}


async def latest_for_trips(trip_ids: list) -> dict[str, dict]:
    if not configured() or not trip_ids:
        return {}
    try:
        vals = await client().mget([_trip_key(t) for t in trip_ids])
    except Exception:
        log.exception("redis read failed")
        return {}
    return {str(t): json.loads(v) for t, v in zip(trip_ids, vals, strict=True) if v}


def in_area(shape: str, lat: float, lng: float, plat: float, plng: float, radius_km: float) -> bool:
    """Is (plat, plng) inside the search area around (lat, lng)?

    circle: great-circle distance <= radius. square: north-south and east-west offsets each <= radius (a box
    2 x radius wide). rhombus: north-south + east-west offset <= radius (a diamond, "taxi-cab" distance, close
    to how far roads make you drive in a grid city)."""
    dy = abs(plat - lat) * 111.32
    dx = abs(plng - lng) * 111.32 * math.cos(math.radians(lat))
    if shape == "square":
        return dx <= radius_km and dy <= radius_km
    if shape == "rhombus":
        return dx + dy <= radius_km
    return haversine_km(lat, lng, plat, plng) <= radius_km


def haversine_km(a_lat: float, a_lng: float, b_lat: float, b_lng: float) -> float:
    h = (math.sin(math.radians(b_lat - a_lat) / 2) ** 2 + math.cos(math.radians(a_lat)) * math.cos(math.radians(b_lat))
         * math.sin(math.radians(b_lng - a_lng) / 2) ** 2)
    return 6371 * 2 * math.asin(math.sqrt(h))


async def nearest(lat: float, lng: float, radius_km: float, count: int,
                  shape: str = "circle") -> list[tuple[str, float]] | None:
    """[(driver uuid, km)] nearest first, from live fixes only. None when Redis is not configured.
    shape circle searches a radius; square and rhombus search a box (Redis GEOSEARCH BYBOX), rhombus then keeps
    the diamond inside it."""
    if not configured():
        return None
    r = client()
    if shape == "circle":
        found = await r.geosearch(GEO_KEY, longitude=lng, latitude=lat, radius=radius_km, unit="km",
                                  withdist=True, withcoord=True, sort="ASC", count=max(count * 4, 20))
    else:
        found = await r.geosearch(GEO_KEY, longitude=lng, latitude=lat, width=2 * radius_km, height=2 * radius_km,
                                  unit="km", withdist=True, withcoord=True, sort="ASC", count=max(count * 4, 20))
    if not found:
        return []
    members = [(m.decode() if isinstance(m, bytes) else m, float(dist), coord) for m, dist, coord in found]
    alive = await r.mget([_loc_key(m) for m, _, _ in members])
    stale = [m for (m, _, _), v in zip(members, alive, strict=True) if v is None]
    if stale:
        await r.zrem(GEO_KEY, *stale)   # driver went quiet: drop from the index
    return [(m, dist) for (m, dist, (plng, plat)), v in zip(members, alive, strict=True)
            if v is not None and in_area(shape, lat, lng, float(plat), float(plng), radius_km)]
