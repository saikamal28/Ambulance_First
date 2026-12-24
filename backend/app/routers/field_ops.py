"""What drivers send to Operations from the road: SOS alerts, vehicle inventory checks and ALS medicine audits.

All three are af_ops_records rows (kinds SOS, VEHICLE_CHECK and MEDICINE_AUDIT; migration 002), so the
Operations and Admin dashboards read them with the records they already load. An SOS also notifies every
operator and supervisor at once (in the app and by push) and the driver is told when someone acknowledges it.
"""
import json
import secrets
from datetime import UTC, datetime
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncConnection

from ..db import get_conn
from ..deps import require_roles
from ..principal import Principal
from ..roles import Role
from ..services import live_location
from ..services.bookings import NOTIFY_CHANNEL
from ..services.notifications import notify_users, staff_user_ids

router = APIRouter(prefix="/api/v1", tags=["field operations"])
drivers = require_roles(Role.DRIVER)
staff = require_roles(Role.OPERATOR, Role.SUPERVISOR, Role.ADMIN, Role.REGISTRAR)
responders = require_roles(Role.OPERATOR, Role.SUPERVISOR, Role.ADMIN)

LEVEL = {"BLS": "BLS", "ALS": "ALS", "ICU": "ICU", "VENTILATOR": "ICU", "NEONATAL": "NICU", "BASIC": "Oxygen-only"}


def now_iso() -> str:
    return datetime.now(UTC).isoformat().replace("+00:00", "Z")


async def _driver(conn: AsyncConnection, p: Principal) -> dict:
    if p.driver_id is None:
        raise HTTPException(404, "This account is not linked to a driver record")
    return dict((await conn.execute(text("""
        SELECT d.id, COALESCE(d.driver_code, d.id::text) AS code, d.full_name, d.phone, d.user_id,
               a.id AS amb_uuid, COALESCE(a.vehicle_code, a.id::text) AS vehicle_id, a.registration_number, a.ambulance_type
        FROM af_drivers d
        LEFT JOIN af_driver_ambulance_assignments da ON da.driver_id = d.id AND da.unassigned_at IS NULL
        LEFT JOIN af_ambulances a ON a.id = da.ambulance_id WHERE d.id = :d LIMIT 1"""),
        {"d": p.driver_id})).mappings().one())


async def _save(conn: AsyncConnection, kind: str, rec_id: str, request_id: UUID | None, data: dict, user_id: UUID) -> None:
    await conn.execute(text("""
        INSERT INTO af_ops_records (kind, record_id, request_id, data, created_by, updated_by)
        VALUES (:k, :i, :r, CAST(:d AS jsonb), :u, :u)
        ON CONFLICT (kind, record_id) DO UPDATE SET data = EXCLUDED.data, updated_by = EXCLUDED.updated_by, updated_at = now()"""),
        {"k": kind, "i": rec_id, "r": request_id, "d": json.dumps(data), "u": user_id})
    await conn.execute(text("SELECT pg_notify(:c, :p)"), {"c": NOTIFY_CHANNEL, "p": json.dumps(
        {"t": "ops", "kinds": [kind], "by": str(user_id)})})


def _new_id(prefix: str) -> str:
    return f"{prefix}-{datetime.now(UTC):%Y%m%d}-{secrets.token_hex(3).upper()}"


# ------------------------------------------------------------------ SOS
class SosIn(BaseModel):
    lat: float | None = Field(default=None, ge=-90, le=90)
    lng: float | None = Field(default=None, ge=-180, le=180)
    note: str | None = Field(default=None, max_length=1000)
    bookingId: UUID | None = None


class SosUpdateIn(BaseModel):
    status: Literal["ACKNOWLEDGED", "RESOLVED"]
    note: str | None = Field(default=None, max_length=1000)


@router.post("/drivers/me/sos", status_code=201)
async def raise_sos(body: SosIn, p: Principal = Depends(drivers), conn: AsyncConnection = Depends(get_conn, scope="function")):
    """The driver's emergency button. Every operator and supervisor is alerted at once."""
    d = await _driver(conn, p)
    booking = None
    if body.bookingId:
        booking = (await conn.execute(text("""SELECT sr.id, sr.request_number FROM af_service_requests sr
            JOIN af_bookings b ON b.request_id = sr.id JOIN af_trip_assignments ta ON ta.booking_id = b.id
            WHERE sr.id = :r AND ta.driver_id = :d LIMIT 1"""), {"r": body.bookingId, "d": p.driver_id})).first()
    if booking is None:  # the driver's live trip, if any
        booking = (await conn.execute(text("""SELECT sr.id, sr.request_number FROM af_trips t
            JOIN af_trip_assignments ta ON ta.id = t.assignment_id JOIN af_bookings b ON b.id = t.booking_id
            JOIN af_service_requests sr ON sr.id = b.request_id
            WHERE ta.driver_id = :d AND t.trip_status NOT IN ('completed', 'cancelled')
            ORDER BY t.created_at DESC LIMIT 1"""), {"d": p.driver_id})).first()
    lat, lng = body.lat, body.lng
    if lat is None or lng is None:
        fix = (await live_location.latest([p.driver_id])).get(str(p.driver_id))
        if fix:
            lat, lng = fix["lat"], fix["lng"]
    if lat is None or lng is None:
        last = (await conn.execute(text("SELECT last_latitude, last_longitude FROM af_drivers WHERE id = :d"),
                                   {"d": p.driver_id})).first()
        if last and last[0] is not None:
            lat, lng = float(last[0]), float(last[1])
    sos_id = _new_id("SOS")
    data = {"id": sos_id, "status": "OPEN", "raisedAt": now_iso(), "driverId": d["code"], "driverName": d["full_name"],
            "driverPhone": d["phone"], "vehicleId": d["vehicle_id"], "vehicleNumber": d["registration_number"],
            "bookingId": str(booking.id) if booking else None,
            "bookingReference": booking.request_number if booking else None,
            "lat": lat, "lng": lng, "note": (body.note or "").strip() or None}
    await _save(conn, "SOS", sos_id, booking.id if booking else None, data, p.user_id)
    where = f" near {lat:.5f}, {lng:.5f}" if lat is not None else ""
    trip = f" on {booking.request_number}" if booking else ""
    await notify_users(conn, await staff_user_ids(conn, ("operator", "supervisor", "admin")), "DRIVER_SOS",
                       f"SOS from {d['full_name']}",
                       f"{d['full_name']} pressed SOS{trip}{where}. Call {d['phone'] or 'the driver'} now.",
                       entity_type="service_request" if booking else None, entity_id=booking.id if booking else None)
    await conn.commit()
    return data


@router.get("/drivers/me/sos")
async def my_sos(p: Principal = Depends(drivers), conn: AsyncConnection = Depends(get_conn, scope="function")):
    """The driver's latest alert that is not resolved yet (or null), so the app can show "Operations is on it"."""
    row = (await conn.execute(text("""SELECT data FROM af_ops_records WHERE kind = 'SOS' AND created_by = :u
        AND data->>'status' <> 'RESOLVED' ORDER BY created_at DESC LIMIT 1"""), {"u": p.user_id})).scalar()
    return {"sos": row}


@router.put("/sos/{sos_id}")
async def update_sos(sos_id: str, body: SosUpdateIn, p: Principal = Depends(responders),
                     conn: AsyncConnection = Depends(get_conn, scope="function")):
    """Operations acknowledges ("help is on the way") or resolves an alert. The driver is told."""
    row = (await conn.execute(text("SELECT data, created_by FROM af_ops_records WHERE kind = 'SOS' AND record_id = :i FOR UPDATE"),
                              {"i": sos_id})).first()
    if row is None:
        raise HTTPException(404, "Alert not found")
    data = dict(row.data)
    if data.get("status") == "RESOLVED":
        raise HTTPException(409, "This alert is already resolved")
    data["status"] = body.status
    if body.status == "ACKNOWLEDGED":
        data |= {"acknowledgedAt": now_iso(), "acknowledgedBy": p.name, "acknowledgeNote": body.note}
    else:
        data |= {"resolvedAt": now_iso(), "resolvedBy": p.name, "resolution": body.note}
        data.setdefault("acknowledgedAt", data["resolvedAt"])
        data.setdefault("acknowledgedBy", p.name)
    await _save(conn, "SOS", sos_id, UUID(data["bookingId"]) if data.get("bookingId") else None, data, p.user_id)
    msg = (f"{p.name} from Operations has your alert and is responding." if body.status == "ACKNOWLEDGED"
           else f"{p.name} closed your alert.") + (f" {body.note}" if body.note else "")
    await notify_users(conn, [row.created_by], "SOS_" + body.status,
                       "Operations is responding" if body.status == "ACKNOWLEDGED" else "SOS closed", msg)
    await conn.commit()
    return data


# ------------------------------------------------------------------ vehicle inventory check
class CheckItem(BaseModel):
    id: str = Field(max_length=80)
    label: str = Field(max_length=200)
    category: str | None = Field(default=None, max_length=80)
    status: Literal["OK", "MISSING", "DAMAGED", "LOW", "EXPIRED", "NOT_CHECKED"]
    note: str | None = Field(default=None, max_length=500)


class VehicleCheckIn(BaseModel):
    items: list[CheckItem] = Field(min_length=1, max_length=300)
    remarks: str | None = Field(default=None, max_length=2000)


@router.post("/drivers/me/vehicle-checks", status_code=201)
async def submit_vehicle_check(body: VehicleCheckIn, p: Principal = Depends(drivers),
                               conn: AsyncConnection = Depends(get_conn, scope="function")):
    d = await _driver(conn, p)
    issues = [i for i in body.items if i.status not in ("OK", "NOT_CHECKED")]
    rec_id = _new_id("VCK")
    data = {"id": rec_id, "submittedAt": now_iso(), "driverId": d["code"], "driverName": d["full_name"],
            "vehicleId": d["vehicle_id"], "vehicleNumber": d["registration_number"],
            "items": [i.model_dump(exclude_none=True) for i in body.items],
            "okCount": sum(i.status == "OK" for i in body.items), "issueCount": len(issues),
            "notCheckedCount": sum(i.status == "NOT_CHECKED" for i in body.items), "remarks": body.remarks}
    await _save(conn, "VEHICLE_CHECK", rec_id, None, data, p.user_id)
    if issues:
        names = ", ".join(i.label for i in issues[:4]) + ("…" if len(issues) > 4 else "")
        await notify_users(conn, await staff_user_ids(conn), "VEHICLE_CHECK_ISSUES",
                           f"{d['registration_number'] or 'Vehicle'}: {len(issues)} check issue(s)",
                           f"{d['full_name']} reported: {names}.")
    await conn.commit()
    return data


# ------------------------------------------------------------------ ALS medicine audit
class AuditItem(BaseModel):
    candidateId: str = Field(max_length=80)
    name: str = Field(max_length=200)
    group: Literal["baseline", "conditional", "neonatal"]
    result: Literal["present", "absent", "unchecked"]
    note: str | None = Field(default=None, max_length=500)
    batch: str | None = Field(default=None, max_length=80)
    expiry: str | None = Field(default=None, max_length=20)


class AuditIn(BaseModel):
    items: list[AuditItem] = Field(min_length=1, max_length=500)
    remarks: str | None = Field(default=None, max_length=2000)
    catalogueVersion: str | None = Field(default=None, max_length=40)
    startedAt: str | None = None


@router.post("/drivers/me/medicine-audits", status_code=201)
async def submit_medicine_audit(body: AuditIn, p: Principal = Depends(drivers), conn: AsyncConnection = Depends(get_conn, scope="function")):
    """Saved in the Admin dashboard's medicine-audit shape; a new audit supersedes the vehicle's previous one."""
    d = await _driver(conn, p)
    if d["vehicle_id"] is None:
        raise HTTPException(409, "No ambulance is assigned to you. Ask Operations to assign one first.")
    prev = (await conn.execute(text("""SELECT record_id, data FROM af_ops_records WHERE kind = 'MEDICINE_AUDIT'
        AND data->>'ambulanceId' = :a AND data->>'status' = 'Submitted' ORDER BY created_at DESC LIMIT 1 FOR UPDATE"""),
        {"a": d["vehicle_id"]})).first()
    audit_id = f"AUD-{datetime.now(UTC):%Y}-{secrets.token_hex(3).upper()}"
    items = [i.model_dump(exclude_none=True) for i in body.items]
    checked = [i for i in body.items if i.result != "unchecked"]
    data = {"id": audit_id, "ambulanceId": d["vehicle_id"], "ambulanceLevel": LEVEL.get(d["ambulance_type"] or "", "ALS"),
            "auditorId": d["code"], "auditorName": d["full_name"], "auditorRole": "Driver",
            "startedAt": body.startedAt or now_iso(), "submittedAt": now_iso(), "attestationAt": now_iso(),
            "status": "Submitted", "catalogueVersion": body.catalogueVersion, "overallRemarks": body.remarks,
            "items": items, "totalItemsCount": len(items), "totalCheckedCount": len(checked),
            "totalItemsChecked": len(checked), "presentCount": sum(i.result == "present" for i in body.items),
            "baselineAbsentCount": sum(i.group == "baseline" and i.result == "absent" for i in body.items),
            "conditionalAbsentCount": sum(i.group != "baseline" and i.result == "absent" for i in body.items)}
    if prev:
        data["supersedesAuditId"] = prev.record_id
        old = dict(prev.data) | {"status": "Superseded", "supersededByAuditId": audit_id}
        await _save(conn, "MEDICINE_AUDIT", prev.record_id, None, old, p.user_id)
    await _save(conn, "MEDICINE_AUDIT", audit_id, None, data, p.user_id)
    if data["baselineAbsentCount"]:
        await notify_users(conn, await staff_user_ids(conn, ("operator", "supervisor", "admin")), "MEDICINE_AUDIT_GAP",
                           f"{d['registration_number'] or d['vehicle_id']}: {data['baselineAbsentCount']} mandatory drug(s) missing",
                           f"{d['full_name']} submitted the medicine audit with gaps. Restock before the next ALS trip.")
    await conn.commit()
    return data


@router.get("/drivers/me/reports")
async def my_reports(p: Principal = Depends(drivers), conn: AsyncConnection = Depends(get_conn, scope="function")):
    """The driver's latest vehicle check and medicine audit, for "last submitted" on the screens."""
    out = {}
    for kind, key in (("VEHICLE_CHECK", "vehicleCheck"), ("MEDICINE_AUDIT", "medicineAudit")):
        out[key] = (await conn.execute(text("""SELECT data FROM af_ops_records WHERE kind = :k AND created_by = :u
            AND COALESCE(data->>'status', '') <> 'Superseded' ORDER BY created_at DESC LIMIT 1"""),
            {"k": kind, "u": p.user_id})).scalar()
    return out


@router.get("/sos")
async def list_sos(open_only: bool = False, _: Principal = Depends(staff), conn: AsyncConnection = Depends(get_conn, scope="function")):
    rows = (await conn.execute(text("""SELECT data FROM af_ops_records WHERE kind = 'SOS'
        AND (NOT :o OR data->>'status' <> 'RESOLVED') ORDER BY created_at DESC LIMIT 200"""), {"o": open_only})).scalars()
    return {"alerts": list(rows)}
