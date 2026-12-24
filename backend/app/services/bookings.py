"""af.booking/v1 <-> the DB team's tables.

Read: one booking is assembled from af_service_requests (+ service type, customer), af_request_patients,
af_care_requests, af_quotations, af_bookings, af_trip_assignments, af_trips, af_trip_locations,
af_trip_status_history and the booking timeline in af_audit_logs (entity_type 'booking_timeline'). Nothing is stored as an opaque JSON blob.

Write: the client sends a patch of the contract plus the revision it started from. The server merges it
into the current booking, checks the role's status and field ownership, validates against the JSON Schema,
then writes each changed section to its table and bumps af_service_requests.revision.
"""
import json
import re
from dataclasses import dataclass, field
from datetime import UTC, date, datetime, timedelta, timezone
from decimal import Decimal
from pathlib import Path
from typing import Any
from uuid import UUID, uuid4, uuid5

from fastapi import HTTPException
from jsonschema import Draft202012Validator
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncConnection

from ..config import get_settings
from ..principal import Principal
from ..roles import OPS_ROLES, STAFF_ROLES, Role
from . import contract as C
from . import geo, live_location
from .notifications import notify_event, notify_users

_SCHEMA = json.loads((Path(__file__).parent.parent / "contract_schema" / "booking.schema.json").read_text())
_VALIDATOR = Draft202012Validator(_SCHEMA)
NOTIFY_CHANNEL = "af_events"


# ---------------------------------------------------------------- small converters
def iso(v: datetime | date | None) -> str | None:
    if v is None:
        return None
    if isinstance(v, datetime):
        return v.astimezone(UTC).isoformat().replace("+00:00", "Z")
    return v.isoformat()


_IST = timezone(timedelta(hours=5, minutes=30))
_MONTHS = {m: i + 1 for i, m in enumerate(
    ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"])}
# "Dec 16 at 10:00 AM", "16 Dec 10 AM": what older Customer app builds sent for a home visit slot.
_SLOT_TEXT = re.compile(
    r"^\s*(?:(?P<mon1>[A-Za-z]{3})[a-z]*\s+(?P<day1>\d{1,2})|(?P<day2>\d{1,2})\s+(?P<mon2>[A-Za-z]{3})[a-z]*)"
    r"(?:,?\s*(?P<year>\d{4}))?\s*(?:at\s+)?(?P<h>\d{1,2})(?::(?P<m>\d{2}))?\s*(?P<ap>[AaPp][Mm])\s*$")


def _slot_text(raw: str) -> datetime | None:
    m = _SLOT_TEXT.match(raw)
    if not m:
        return None
    mon = _MONTHS.get((m["mon1"] or m["mon2"] or "").lower()[:3])
    if not mon:
        return None
    day_n, hour, minute = int(m["day1"] or m["day2"]), int(m["h"]) % 12, int(m["m"] or 0)
    if m["ap"].lower() == "pm":
        hour += 12
    now = datetime.now(_IST)
    year = int(m["year"]) if m["year"] else now.year
    try:
        d = datetime(year, mon, day_n, hour, minute, tzinfo=_IST)
    except ValueError:
        return None
    if not m["year"] and d < now - timedelta(days=180):  # "Jan 2" typed in December means next year
        d = d.replace(year=year + 1)
    return d


def ts(v: Any) -> datetime | None:
    """A contract date-time. ISO 8601 (a time without an offset is taken as UTC); a slot label such as
    "Dec 16 at 10:00 AM" is read as India time. Anything else is refused with 422, never a 500."""
    if not v:
        return None
    if isinstance(v, datetime):
        return v
    raw = str(v).strip()
    try:
        d = datetime.fromisoformat(raw.replace("Z", "+00:00"))
    except ValueError:
        d = _slot_text(raw)
        if d is None:
            raise bad(422, {"code": "INVALID_DATETIME",
                            "message": f"'{raw[:40]}' is not a date and time. Send ISO 8601, e.g. 2026-12-16T10:00:00+05:30."})
    return d if d.tzinfo else d.replace(tzinfo=UTC)


def day(v: Any) -> date | None:
    """A contract date: ISO yyyy-mm-dd, or a label such as "Dec 16" from older app builds. Else 422."""
    if not v:
        return None
    if isinstance(v, date):
        return v
    raw = str(v).strip()
    try:
        return date.fromisoformat(raw[:10])
    except ValueError:
        d = _slot_text(f"{raw} 12:00 PM")
        if d is None:
            raise bad(422, {"code": "INVALID_DATE",
                            "message": f"'{raw[:40]}' is not a date. Send ISO 8601, e.g. 2026-12-16."})
        return d.date()


def num(v: Decimal | float | None) -> float | None:
    return None if v is None else float(v)


def money(v: Decimal | float | None) -> int | None:
    return None if v is None else int(round(float(v)))


def drop_none(d: dict) -> dict:
    return {k: v for k, v in d.items() if v is not None}


def as_uuid(v: Any) -> UUID | None:
    try:
        return UUID(str(v))
    except (ValueError, TypeError):
        return None


def bad(code: int, msg: str | dict) -> HTTPException:
    return HTTPException(code, msg)


# ---------------------------------------------------------------- read
@dataclass
class Ctx:
    """Facts used for visibility checks without another query (also used by realtime)."""
    request_id: UUID
    customer_user_id: UUID
    status: str
    revision: int
    booking_id: UUID | None = None
    driver_ids: set[UUID] = field(default_factory=set)       # drivers with a live assignment
    care: dict | None = None                                  # routing, group, response, provider ids
    trip_id: UUID | None = None
    assignment_id: UUID | None = None
    assignment_status: str | None = None

    def provider_accepted(self, p: Principal) -> bool:
        return bool(self.care and self.care["selected_provider_id"] == p.provider_id
                    and self.care["provider_response"] == "ACCEPTED")

    def visible_to(self, p: Principal) -> bool:
        if p.role in STAFF_ROLES:
            return True
        if p.role is Role.CUSTOMER:
            return self.customer_user_id == p.user_id
        if p.role is Role.DRIVER:
            return p.driver_id in self.driver_ids
        if p.role is Role.PROVIDER and self.care:
            c = self.care
            if p.provider_group == "operations":  # provider-network staff see every care request
                return True
            if c["selected_provider_id"] == p.provider_id or c["centre_provider_id"] == p.provider_id:
                # A visit booked with a named doctor/nurse is theirs, not every clinician's on the same team.
                return (c.get("selected_professional_id") is None or p.professional_id is None
                        or c["selected_professional_id"] == p.professional_id)
            return (c["routing"] == "PROVIDER_POOL" and c["provider_response"] == "PENDING"
                    and c["selected_provider_id"] is None and c["provider_group"] == p.provider_group)
        return False


VISIBLE_SQL = {
    "customer": "sr.customer_id = :me",
    # Written as "id IN (small set)" so the database starts from the driver's or provider's own rows (indexed) instead
    # of walking every booking newest-first and testing each one: that walk read lakhs of rows per request at scale.
    "driver": """sr.id IN (SELECT b2.request_id FROM af_trip_assignments ta JOIN af_bookings b2 ON b2.id = ta.booking_id
                 WHERE ta.driver_id = :driver AND ta.assignment_status IN ('assigned', 'accepted'))""",
    "provider": """sr.id IN (SELECT cr.request_id FROM af_care_requests cr LEFT JOIN af_rehabilitation_centers rc ON rc.id = cr.rehab_center_id
                   WHERE (:pgroup = 'operations'
                   OR (cr.selected_provider_id = :prov AND (cr.selected_professional_id IS NULL
                       OR CAST(:hp AS uuid) IS NULL OR cr.selected_professional_id = CAST(:hp AS uuid)))
                   OR rc.provider_id = :prov
                   OR (cr.routing = 'PROVIDER_POOL' AND cr.provider_response = 'PENDING'
                       AND cr.selected_provider_id IS NULL AND cr.provider_group = :pgroup)))""",
}


async def visible_ids(conn: AsyncConnection, p: Principal, *, statuses: list[str] | None = None,
                      updated_since: datetime | None = None, limit: int = 200) -> list[UUID]:
    where, params = ["TRUE"], {"lim": limit}
    if p.role is Role.CUSTOMER:
        where.append(VISIBLE_SQL["customer"]); params["me"] = p.user_id
    elif p.role is Role.DRIVER:
        where.append(VISIBLE_SQL["driver"]); params["driver"] = p.driver_id
    elif p.role is Role.PROVIDER:
        where.append(VISIBLE_SQL["provider"]); params |= {"prov": p.provider_id, "pgroup": p.provider_group, "hp": p.professional_id}
    elif p.role not in STAFF_ROLES:
        return []
    if statuses:
        where.append("sr.workflow_status = ANY(:sts)"); params["sts"] = statuses
    if updated_since:
        where.append("sr.updated_at > :since"); params["since"] = updated_since
    rows = await conn.execute(text(
        f"SELECT sr.id FROM af_service_requests sr WHERE {' AND '.join(where)} ORDER BY sr.created_at DESC LIMIT :lim"),
        params)
    return [r.id for r in rows]


async def load_many(conn: AsyncConnection, ids: list[UUID]) -> list[tuple[dict, Ctx]]:
    if not ids:
        return []
    q = lambda sql: conn.execute(text(sql), {"ids": ids})  # noqa: E731
    core = (await q("""
        SELECT sr.*, st.service_code, st.service_line, u.full_name AS cust_name, u.phone AS cust_phone,
               u.email AS cust_email, cp.customer_code, b.id AS booking_id, b.booking_status
        FROM af_service_requests sr
        JOIN af_service_types st ON st.id = sr.service_type_id
        JOIN af_users u ON u.id = sr.customer_id
        LEFT JOIN af_customer_profiles cp ON cp.user_id = sr.customer_id
        LEFT JOIN af_bookings b ON b.request_id = sr.id
        WHERE sr.id = ANY(:ids)""")).mappings().all()
    patients = {r["request_id"]: r for r in (await q(
        "SELECT * FROM af_request_patients WHERE request_id = ANY(:ids)")).mappings()}
    cares = {r["request_id"]: r for r in (await q("""
        SELECT cr.*, pr.provider_code, pr.provider_name, rc.center_name, rc.provider_id AS centre_provider_id,
               rcp.provider_code AS centre_code, hp.full_name AS clinician_name,
               hp.professional_type AS clinician_type, hp.qualification AS clinician_qualification
        FROM af_care_requests cr
        LEFT JOIN af_providers pr ON pr.id = cr.selected_provider_id
        LEFT JOIN af_healthcare_professionals hp ON hp.id = cr.selected_professional_id
        LEFT JOIN af_rehabilitation_centers rc ON rc.id = cr.rehab_center_id
        LEFT JOIN af_providers rcp ON rcp.id = rc.provider_id
        WHERE cr.request_id = ANY(:ids)""")).mappings()}
    quotes = {r["request_id"]: r for r in (await q("""
        SELECT DISTINCT ON (request_id) * FROM af_quotations WHERE request_id = ANY(:ids)
        ORDER BY request_id, (quotation_status = 'superseded'), version DESC, created_at DESC""")).mappings()}
    assigns = {r["request_id"]: r for r in (await q("""
        SELECT DISTINCT ON (b.request_id) ta.*, b.request_id, d.driver_code, d.full_name AS driver_name,
               d.phone AS driver_phone, a.vehicle_code, a.registration_number, a.display_name, a.ambulance_type,
               ub.full_name AS assigned_by_name,
               (SELECT round(avg(t2.review_rating)::numeric, 1) FROM af_trips t2
                JOIN af_trip_assignments ta2 ON ta2.id = t2.assignment_id
                WHERE ta2.driver_id = ta.driver_id AND t2.review_rating IS NOT NULL AND NOT t2.review_hidden) AS driver_rating,
               (SELECT count(*) FROM af_trips t2 JOIN af_trip_assignments ta2 ON ta2.id = t2.assignment_id
                WHERE ta2.driver_id = ta.driver_id AND t2.review_rating IS NOT NULL AND NOT t2.review_hidden) AS driver_rating_count,
               -- Same count as the driver sees in the Driver app (GET /drivers/me).
               (SELECT count(DISTINCT b2.request_id) FROM af_trip_assignments ta2 JOIN af_bookings b2 ON b2.id = ta2.booking_id
                JOIN af_service_requests sr2 ON sr2.id = b2.request_id
                LEFT JOIN af_trips t2 ON t2.assignment_id = ta2.id
                WHERE ta2.driver_id = ta.driver_id AND (t2.trip_status = 'completed'
                      OR (ta2.assignment_status = 'accepted' AND sr2.workflow_status = 'COMPLETED'))) AS driver_completed_trips
        FROM af_trip_assignments ta
        JOIN af_bookings b ON b.id = ta.booking_id
        JOIN af_drivers d ON d.id = ta.driver_id
        JOIN af_ambulances a ON a.id = ta.ambulance_id
        LEFT JOIN af_users ub ON ub.id = ta.assigned_by
        WHERE b.request_id = ANY(:ids) AND ta.assignment_status <> 'released'
        ORDER BY b.request_id, ta.assigned_at DESC""")).mappings()}
    live_drivers: dict[UUID, set[UUID]] = {}
    for r in await q("""SELECT b.request_id, ta.driver_id FROM af_trip_assignments ta JOIN af_bookings b ON b.id = ta.booking_id
                        WHERE b.request_id = ANY(:ids) AND ta.assignment_status IN ('assigned', 'accepted')"""):
        live_drivers.setdefault(r.request_id, set()).add(r.driver_id)
    trips = {r["request_id"]: r for r in (await q("""
        SELECT DISTINCT ON (b.request_id) t.*, b.request_id FROM af_trips t JOIN af_bookings b ON b.id = t.booking_id
        WHERE b.request_id = ANY(:ids) ORDER BY b.request_id, t.created_at DESC""")).mappings()}
    # After a reassignment the newest trip still belongs to the previous driver until the new one accepts.
    trips = {rid: t for rid, t in trips.items() if rid in assigns and assigns[rid]["id"] == t["assignment_id"]}
    trip_ids = [t["id"] for t in trips.values()]
    last_loc, milestones = {}, {}
    if trip_ids:
        for r in (await conn.execute(text("""
            SELECT DISTINCT ON (trip_id) trip_id, latitude, longitude, recorded_at, location_source
            FROM af_trip_locations WHERE trip_id = ANY(:t) ORDER BY trip_id, recorded_at DESC"""), {"t": trip_ids})).mappings():
            last_loc[r["trip_id"]] = r
        for tid, fix in (await live_location.latest_for_trips(trip_ids)).items():  # live fix from Redis, if newer
            loc, seen = last_loc.get(UUID(tid)), datetime.fromisoformat(fix["observedAt"])
            if loc is None or loc["recorded_at"] < seen:
                last_loc[UUID(tid)] = {"latitude": fix["lat"], "longitude": fix["lng"], "recorded_at": seen,
                                       "location_source": fix.get("source")}
        for r in (await conn.execute(text("""
            SELECT trip_id, new_status, changed_at, change_reason FROM af_trip_status_history
            WHERE trip_id = ANY(:t) ORDER BY changed_at, id"""), {"t": trip_ids})).mappings():
            milestones.setdefault(r["trip_id"], []).append(r)
    events: dict[UUID, list] = {}
    for r in (await conn.execute(text("""SELECT request_id, action_type, new_data, actor_user_id, created_at
            FROM af_audit_logs WHERE entity_type = 'booking_timeline' AND entity_id = ANY(:sids) ORDER BY id"""),
            {"sids": [str(i) for i in ids]})).mappings():
        ev = r["new_data"] or {}
        events.setdefault(r["request_id"], []).append(drop_none({
            "at": iso(r["created_at"]), "type": r["action_type"], "actorRole": ev.get("actorRole"),
            "actorId": str(r["actor_user_id"]) if r["actor_user_id"] else None, "note": ev.get("note")}))

    out = []
    order = {i: n for n, i in enumerate(ids)}
    for sr in sorted(core, key=lambda r: order[r["id"]]):
        rid = sr["id"]
        b = _core_to_contract(sr)
        if (pt := patients.get(rid)) is not None:
            b["patient"], b["support"] = _patient_to_contract(pt)
        if (cr := cares.get(rid)) is not None:
            b["care"] = _care_to_contract(cr)
        if (qt := quotes.get(rid)) is not None:
            b["quote"] = _quote_to_contract(qt)
        ta = assigns.get(rid)
        if ta is not None:
            b["allocation"] = _allocation_to_contract(ta)
        tr = trips.get(rid)
        if tr is not None:
            b["trip"] = _trip_to_contract(tr, last_loc.get(tr["id"]), milestones.get(tr["id"], []))
        if tr is not None and tr["review_rating"] is not None:
            b["review"] = review_to_contract(tr)
        b["events"] = events.get(rid, [])
        ctx = Ctx(request_id=rid, customer_user_id=sr["customer_id"], status=sr["workflow_status"],
                  revision=sr["revision"], booking_id=sr["booking_id"], driver_ids=live_drivers.get(rid, set()),
                  trip_id=tr["id"] if tr else None, assignment_id=ta["id"] if ta else None,
                  assignment_status=ta["assignment_status"] if ta else None,
                  care=None if cr is None else {
                      "routing": cr["routing"], "provider_group": cr["provider_group"],
                      "provider_response": cr["provider_response"],
                      "selected_provider_id": cr["selected_provider_id"],
                      "selected_professional_id": cr["selected_professional_id"],
                      "centre_provider_id": cr["centre_provider_id"]})
        out.append((b, ctx))
    return out


async def load_one(conn: AsyncConnection, request_id: UUID) -> tuple[dict, Ctx] | None:
    got = await load_many(conn, [request_id])
    return got[0] if got else None


def _place(prefix: str, sr: dict) -> dict | None:
    addr = sr[f"{prefix}_address"]
    if addr is None and sr[f"{prefix}_city"] is None:
        return None
    return drop_none({
        "name": sr[f"{prefix}_name"], "address": addr or "", "city": sr[f"{prefix}_city"] or "",
        "pincode": sr[f"{prefix}_pincode"], "landmark": sr[f"{prefix}_landmark"],
        "lat": num(sr[f"{prefix}_latitude"]), "lng": num(sr[f"{prefix}_longitude"]),
        "contactPhone": sr[f"{prefix}_contact_phone"]})


def _core_to_contract(sr: dict) -> dict:
    b = {
        "id": str(sr["id"]),
        "reference": sr["request_number"],
        "serviceLine": sr["service_line"] or ("TRANSPORT" if sr["service_code"] in C.TRANSPORT_TYPES else sr["service_code"]),
        "serviceType": sr["service_code"],
        "status": sr["workflow_status"],
        "requestedTier": sr["requested_tier"] or "UNSURE",
        "priority": sr["priority"],
        "isUrgent": sr["is_urgent"],
        "intakeSource": sr["intake_source"],
        "customer": drop_none({"id": sr["customer_code"] or str(sr["customer_id"]), "name": sr["cust_name"],
                               "phone": sr["cust_phone"] or "", "email": sr["cust_email"]}),
        "patient": {"name": "", "age": 0, "gender": "Other"},
        "support": {},
        "createdAt": iso(sr["created_at"]),
        "updatedAt": iso(sr["updated_at"]),
        "revision": sr["revision"],
    }
    if sr["confirmed_tier"]:
        b["confirmedTier"] = sr["confirmed_tier"]
    if sr["scheduled_for"]:
        b["scheduledAt"] = iso(sr["scheduled_for"])
    if sr["caller_name"] or sr["caller_phone"]:
        b["caller"] = drop_none({"name": sr["caller_name"] or "", "phone": sr["caller_phone"] or "",
                                 "relationship": sr["caller_relationship"]})
    b["pickup"] = _place("pickup", sr) or {"address": "", "city": ""}
    if (dest := _place("destination", sr)) is not None:
        b["destination"] = dest
    if sr.get("route_distance_km") is not None:
        b["route"] = drop_none({"distanceKm": num(sr["route_distance_km"]),
                                "durationMinutes": sr["route_duration_minutes"], "source": sr["route_source"],
                                "computedAt": iso(sr["route_computed_at"])})
    if sr["cancellation_reason"]:
        b["cancellationReason"] = sr["cancellation_reason"]
    return b


def _patient_to_contract(pt: dict) -> tuple[dict, dict]:
    patient = drop_none({
        "name": pt["patient_name"], "age": pt["age_years"] if pt["age_years"] is not None else 0,
        "gender": pt["gender"] or "Other", "relationshipToCustomer": pt["relationship_to_customer"],
        "conditionSummary": pt["condition_summary"], "mobility": pt["mobility"],
        "consciousState": pt["conscious_state"], "breathingDifficulty": pt["breathing_difficulty"]})
    support = drop_none({
        "oxygenRequired": pt["oxygen_required"], "oxygenMethod": pt["oxygen_method"],
        "ventilatorRequired": pt["ventilator_required"], "doctorRequired": pt["doctor_required"],
        "paramedicRequired": pt["paramedic_required"]})
    return patient, support


def _care_to_contract(cr: dict) -> dict:
    consent = drop_none({"status": cr["consent_status"], "version": cr["consent_version"],
                         "scope": list(cr["consent_scope"]) if cr["consent_scope"] is not None else None,
                         "recordedAt": iso(cr["consent_recorded_at"])})
    return drop_none({
        "category": cr["category"], "serviceName": cr["service_name"], "routing": cr["routing"],
        "providerGroup": cr["provider_group"],
        "providerId": cr["provider_code"] or (str(cr["selected_provider_id"]) if cr["selected_provider_id"] else None),
        "providerName": cr["provider_name"],
        "clinicianId": str(cr["selected_professional_id"]) if cr["selected_professional_id"] else None,
        "clinicianName": cr["clinician_name"],
        "clinicianType": cr["clinician_type"],
        "clinicianQualification": cr["clinician_qualification"],
        "rehabCentreId": cr["centre_code"] or (str(cr["rehab_center_id"]) if cr["rehab_center_id"] else None),
        "rehabCentreName": cr["center_name"],
        "visitDate": iso(cr["visit_date"]), "visitSlot": cr["visit_slot"], "visitHours": cr.get("visit_hours"),
        "consent": consent,
        "providerResponse": cr["provider_response"], "providerResponseAt": iso(cr["provider_response_at"]),
        "providerDeclineReason": cr["provider_decline_reason"],
        "customerVisibleSummary": cr["customer_visible_summary"], "fee": money(cr["fee"])})


def _quote_to_contract(qt: dict) -> dict:
    status_ = C.QUOTE_FROM_DB.get(qt["quotation_status"], "DRAFT")
    decision = status_ if status_ in ("ACCEPTED", "REJECTED") else None
    return drop_none({
        "id": str(qt["id"]), "version": qt["version"], "status": status_, "tier": qt["tier"] or "BLS",
        "distanceKm": num(qt["distance_km"]), "baseFare": money(qt["base_fare"]),
        "distanceFare": money(qt["distance_fare"]), "equipmentFare": money(qt["equipment_fare"]),
        "subtotal": money(qt["subtotal"]) if qt["subtotal"] is not None else money(qt["quoted_amount"]),
        "taxPercent": num(qt["tax_percent"]) if qt["tax_percent"] is not None else 0.0,
        "taxAmount": money(qt["tax_amount"]) if qt["tax_amount"] is not None else 0,
        "total": money(qt["quoted_amount"]), "currency": "INR",
        "validUntil": iso(qt["valid_until"]) or "", "sentAt": iso(qt["sent_at"]),
        "decision": decision, "decisionAt": iso(qt["decided_at"]), "rejectionReason": qt["rejection_reason"]})


def _allocation_to_contract(ta: dict) -> dict:
    resp = {"accepted": "ACCEPTED", "rejected": "DECLINED"}.get(ta["assignment_status"])
    if resp is None and ta["driver_response_at"] and ta["assignment_status"] in ("released", "cancelled"):
        resp = None
    return drop_none({
        "id": str(ta["id"]), "vehicleId": ta["vehicle_code"] or str(ta["ambulance_id"]),
        "vehicleNumber": ta["registration_number"], "vehicleName": ta["display_name"],
        "tier": ta["ambulance_type"] if ta["ambulance_type"] in ("BASIC", "BLS", "ALS", "ICU", "VENTILATOR", "NEONATAL") else "BLS",
        "driverId": ta["driver_code"] or str(ta["driver_id"]), "driverName": ta["driver_name"],
        "driverPhone": ta["driver_phone"], "crewName": ta["crew_name"],
        "allocatedAt": iso(ta["assigned_at"]), "allocatedBy": ta["assigned_by_name"] or "Operations",
        "driverResponse": resp, "driverResponseAt": iso(ta["driver_response_at"]),
        # Average of customers' visible ratings; absent for a driver nobody has rated yet.
        "driverRating": num(ta.get("driver_rating")), "driverRatingCount": ta.get("driver_rating_count") or None,
        "driverCompletedTrips": ta.get("driver_completed_trips")})


def review_to_contract(tr: dict) -> dict:
    """The customer's review of the driver, kept on the trip row (af_trips.review_*)."""
    out = {"rating": tr["review_rating"], "tags": list(tr["review_tags"] or []), "createdAt": iso(tr["reviewed_at"])}
    if tr["review_comment"]:
        out["comment"] = tr["review_comment"]
    if tr["review_hidden"]:
        out["hidden"] = True
    return out


def _trip_to_contract(tr: dict, loc: dict | None, history: list) -> dict:
    out = {"stage": C.TRIP_DB_TO_STAGE.get(tr["trip_status"], "DISPATCHED")}
    if tr["eta_minutes"] is not None:
        out["etaMinutes"] = tr["eta_minutes"]
    if loc:
        out["lastLocation"] = {"lat": num(loc["latitude"]), "lng": num(loc["longitude"]),
                               "observedAt": iso(loc["recorded_at"]), "source": loc["location_source"]}
    if history:
        out["milestones"] = [drop_none({"label": C.TRIP_DB_TO_STAGE.get(h["new_status"], h["new_status"]),
                                        "at": iso(h["changed_at"]), "note": h["change_reason"]}) for h in history]
    return out


# ---------------------------------------------------------------- lookups for writes
async def _service_type(conn, code: str) -> tuple[UUID, str]:
    r = (await conn.execute(text("SELECT id, service_line FROM af_service_types WHERE service_code = :c AND is_active"),
                            {"c": code})).first()
    if r is None:
        raise bad(422, f"Unknown or inactive serviceType {code}")
    return r.id, r.service_line or ("TRANSPORT" if code in C.TRANSPORT_TYPES else code)


async def _resolve(conn, table: str, code_col: str, ref: Any) -> UUID | None:
    if not ref:
        return None
    u = as_uuid(ref)
    sql = f"SELECT id FROM {table} WHERE {code_col} = :r" + (" OR id = :u" if u else "")
    return (await conn.execute(text(sql), {"r": str(ref), "u": u} if u else {"r": str(ref)})).scalar()


async def house_provider_id(conn) -> UUID:
    key = get_settings().house_provider_setting_key
    v = (await conn.execute(text("SELECT setting_value FROM af_system_settings WHERE setting_key = :k"), {"k": key})).scalar()
    pid = as_uuid(v if isinstance(v, str) else (v or {}).get("id") if isinstance(v, dict) else None)
    if pid is None:
        raise bad(500, f"af_system_settings '{key}' is not set: create Ambulance First's own af_providers row first")
    return pid


async def next_reference(conn) -> str:
    n = (await conn.execute(text("SELECT nextval('af_request_number_seq')"))).scalar_one()
    return f"AF-{datetime.now(UTC).year}-{n:06d}"


# ---------------------------------------------------------------- section writers
async def _write_core(conn, rid: UUID, b: dict, *, service_type_id: UUID | None = None) -> None:
    pk, de = b.get("pickup") or {}, b.get("destination") or {}
    caller = b.get("caller") or {}
    params = {
        "id": rid, "pa": pk.get("address"), "plat": pk.get("lat"), "plng": pk.get("lng"), "pn": pk.get("name"),
        "pc": pk.get("city"), "ppin": pk.get("pincode"), "plm": pk.get("landmark"), "pph": pk.get("contactPhone"),
        "da": de.get("address"), "dlat": de.get("lat"), "dlng": de.get("lng"), "dn": de.get("name"),
        "dc": de.get("city"), "dpin": de.get("pincode"), "dlm": de.get("landmark"), "dph": de.get("contactPhone"),
        "sched": ts(b.get("scheduledAt")), "prio": b.get("priority", "MEDIUM"), "urg": bool(b.get("isUrgent")),
        "rt": b.get("requestedTier"), "ct": b.get("confirmedTier"), "src": b.get("intakeSource", "CUSTOMER_APP"),
        "cn": caller.get("name"), "cp": caller.get("phone"), "cr": caller.get("relationship"),
        "notes": (b.get("patient") or {}).get("conditionSummary"),
    }
    st = ", service_type_id = :st" if service_type_id else ""
    if service_type_id:
        params["st"] = service_type_id
    await conn.execute(text(f"""
        UPDATE af_service_requests SET
          pickup_address = :pa, pickup_latitude = :plat, pickup_longitude = :plng, pickup_name = :pn,
          pickup_city = :pc, pickup_pincode = :ppin, pickup_landmark = :plm, pickup_contact_phone = :pph,
          destination_address = :da, destination_latitude = :dlat, destination_longitude = :dlng,
          destination_name = :dn, destination_city = :dc, destination_pincode = :dpin,
          destination_landmark = :dlm, destination_contact_phone = :dph,
          scheduled_for = :sched, priority = :prio, is_urgent = :urg, requested_tier = :rt, confirmed_tier = :ct,
          intake_source = :src, caller_name = :cn, caller_phone = :cp, caller_relationship = :cr,
          special_requirements = :notes {st}
        WHERE id = :id"""), params)


async def _locate_places(b: dict, old: dict | None = None) -> None:
    """Phone bookings and typed addresses: find coordinates for a place that has none (best search hit)."""
    for side in ("pickup", "destination"):
        place = b.get(side)
        if not isinstance(place, dict) or (place.get("lat") is not None and place.get("lng") is not None):
            continue
        if not (place.get("address") or "").strip():
            continue
        prev = (old or {}).get(side) or {}
        if prev.get("address") == place.get("address") and prev.get("lat") is not None:
            place["lat"], place["lng"] = prev["lat"], prev.get("lng")
            continue
        hit = await geo.locate(place)
        if hit:
            place["lat"], place["lng"] = round(hit["lat"], 7), round(hit["lng"], 7)
            if hit.get("city"):  # the form's city is often just the pickup city
                place["city"] = hit["city"]
            if hit.get("pincode") and not place.get("pincode"):
                place["pincode"] = hit["pincode"]


def _coords(b: dict) -> tuple | None:
    pk, de = b.get("pickup") or {}, b.get("destination") or {}
    pts = (pk.get("lat"), pk.get("lng"), de.get("lat"), de.get("lng"))
    return tuple(float(x) for x in pts) if all(x is not None for x in pts) else None


async def _write_route(conn, rid: UUID, b: dict, old: dict | None = None) -> None:
    """Road distance pickup -> destination, worked out from the coordinates; cleared when either is missing."""
    pts = _coords(b)
    if old is not None and pts == _coords(old) and (old.get("route") or {}).get("source") not in (None, "STRAIGHT_LINE"):
        return
    r = await geo.route(*pts) if pts else None
    await conn.execute(text("""UPDATE af_service_requests SET route_distance_km = CAST(:d AS numeric), route_duration_minutes = CAST(:m AS integer),
        route_source = CAST(:s AS varchar), route_computed_at = CASE WHEN CAST(:d AS numeric) IS NULL THEN NULL ELSE now() END
        WHERE id = :id"""),
        {"d": r and r["distanceKm"], "m": r and r["durationMinutes"], "s": r and r["source"], "id": rid})


async def refresh_route(conn, rid: UUID, b: dict) -> bool:
    """Looks up missing coordinates and works out the distance again. True when something changed."""
    before = (_coords(b), (b.get("route") or {}).get("distanceKm"))
    await _locate_places(b)
    await _write_core(conn, rid, b)
    await conn.execute(text("UPDATE af_service_requests SET route_distance_km = NULL, route_source = NULL WHERE id = :id"),
                       {"id": rid})
    await _write_route(conn, rid, b)
    return before[0] != _coords(b) or before[1] is None


async def _write_patient(conn, rid: UUID, patient: dict, support: dict) -> None:
    await conn.execute(text("""
        INSERT INTO af_request_patients (request_id, patient_name, age_years, gender, relationship_to_customer,
            condition_summary, mobility, conscious_state, breathing_difficulty, oxygen_required, oxygen_method,
            ventilator_required, doctor_required, paramedic_required)
        VALUES (:r, :n, :a, :g, :rel, :cs, :mob, :con, :br, :o2, :o2m, :ven, :doc, :para)
        ON CONFLICT (request_id) DO UPDATE SET patient_name = EXCLUDED.patient_name, age_years = EXCLUDED.age_years,
            gender = EXCLUDED.gender, relationship_to_customer = EXCLUDED.relationship_to_customer,
            condition_summary = EXCLUDED.condition_summary, mobility = EXCLUDED.mobility,
            conscious_state = EXCLUDED.conscious_state, breathing_difficulty = EXCLUDED.breathing_difficulty,
            oxygen_required = EXCLUDED.oxygen_required, oxygen_method = EXCLUDED.oxygen_method,
            ventilator_required = EXCLUDED.ventilator_required, doctor_required = EXCLUDED.doctor_required,
            paramedic_required = EXCLUDED.paramedic_required, updated_at = now()"""),
        {"r": rid, "n": patient.get("name", ""), "a": patient.get("age"), "g": patient.get("gender"),
         "rel": patient.get("relationshipToCustomer"), "cs": patient.get("conditionSummary"),
         "mob": patient.get("mobility"), "con": patient.get("consciousState"),
         "br": patient.get("breathingDifficulty"), "o2": bool(support.get("oxygenRequired")),
         "o2m": support.get("oxygenMethod"), "ven": bool(support.get("ventilatorRequired")),
         "doc": bool(support.get("doctorRequired")), "para": bool(support.get("paramedicRequired"))})


async def _write_care(conn, rid: UUID, care: dict, p: Principal, old_care: dict | None) -> None:
    provider_id = await _resolve(conn, "af_providers", "provider_code", care.get("providerId"))
    hid = None
    if care.get("providerId") and provider_id is None and as_uuid(str(care["providerId"])):
        # The customer picked a doctor or nurse (Home Services): the visit goes to their provider.
        hid = as_uuid(str(care["providerId"]))
        provider_id = (await conn.execute(text("SELECT provider_id FROM af_healthcare_professionals WHERE id = :h"),
                                          {"h": hid})).scalar()
        if provider_id is not None and care.get("fee") is None:
            # The provider's own fare: first hour + each extra hour booked (admin, upload page or Provider app).
            from . import fares  # noqa: PLC0415 (fares has no dependency on this module)
            first, extra = fares.fares_of(await fares.profile(conn, hid))
            fee = fares.visit_fare(first, extra, care.get("visitHours"))
            if fee is not None:
                care["fee"] = fee
    if care.get("providerId") and provider_id is None:
        raise bad(422, f"Unknown provider {care.get('providerId')}")
    # Which doctor or nurse: the one the customer picked by name, else the one already on the visit (server-owned:
    # a client cannot write clinicianId), else, below, the clinician who accepts a pool request.
    professional_id = hid if hid is not None and provider_id is not None else None
    if professional_id is None and old_care and old_care.get("clinicianId"):
        old_prov = await _resolve(conn, "af_providers", "provider_code", old_care.get("providerId"))
        if old_prov is None or old_prov == provider_id:
            professional_id = as_uuid(str(old_care["clinicianId"]))
    responded_by = None
    if p.role is Role.PROVIDER and care.get("providerResponse") != (old_care or {}).get("providerResponse"):
        responded_by = p.user_id
        if care.get("providerResponse") == "ACCEPTED":
            provider_id = p.provider_id  # a provider can only accept for themselves
            if professional_id is None and p.professional_id is not None:
                professional_id = p.professional_id  # the doctor/nurse who took the visit
        elif care.get("providerResponse") == "DECLINED" and care.get("routing") == "PROVIDER_POOL":
            # One provider passing on a pool request must not withdraw it from the others in the group.
            # The decline is kept in the booking timeline (PROVIDER_DECLINED event) instead.
            provider_id = None
            professional_id = None
            care = {**care, "providerResponse": "PENDING", "providerResponseAt": None}
            responded_by = None
    centre_id = None
    if care.get("rehabCentreId"):
        ref = care["rehabCentreId"]
        u = as_uuid(ref)
        centre_id = (await conn.execute(text(
            """SELECT rc.id FROM af_rehabilitation_centers rc LEFT JOIN af_providers pr ON pr.id = rc.provider_id
               WHERE pr.provider_code = :r""" + (" OR rc.id = :u" if u else "") + " ORDER BY rc.created_at LIMIT 1"),
            {"r": str(ref), "u": u} if u else {"r": str(ref)})).scalar()
        if centre_id is None:
            raise bad(422, f"Unknown rehab centre {ref}")
    consent = care.get("consent") or {}
    visit_day = day(care.get("visitDate"))
    if professional_id is not None and visit_day and care.get("visitSlot") and (
            old_care is None or old_care.get("clinicianId") != str(professional_id)
            or old_care.get("visitDate") != care.get("visitDate") or old_care.get("visitSlot") != care.get("visitSlot")):
        await check_clinician_free(conn, rid, professional_id, visit_day, care["visitSlot"])
    await conn.execute(text("""
        INSERT INTO af_care_requests (request_id, category, service_name, routing, provider_group, selected_provider_id,
            selected_professional_id, rehab_center_id, visit_date, visit_slot, provider_response, provider_response_at, responded_by,
            provider_decline_reason, customer_visible_summary, fee, consent_status, consent_version, consent_scope,
            consent_recorded_at, visit_hours)
        VALUES (:r, :cat, :sn, :rt, :pg, :pid, :hp, :rc, :vd, :vs, :resp, :resp_at, :rb, :dr, :cvs, :fee, :cst, :cv, :csc, :cra,
            :vh)
        ON CONFLICT (request_id) DO UPDATE SET category = EXCLUDED.category, service_name = EXCLUDED.service_name,
            routing = EXCLUDED.routing, provider_group = EXCLUDED.provider_group,
            selected_provider_id = EXCLUDED.selected_provider_id,
            selected_professional_id = EXCLUDED.selected_professional_id, rehab_center_id = EXCLUDED.rehab_center_id,
            visit_date = EXCLUDED.visit_date, visit_slot = EXCLUDED.visit_slot,
            provider_response = EXCLUDED.provider_response, provider_response_at = EXCLUDED.provider_response_at,
            responded_by = COALESCE(EXCLUDED.responded_by, af_care_requests.responded_by),
            provider_decline_reason = EXCLUDED.provider_decline_reason,
            customer_visible_summary = EXCLUDED.customer_visible_summary, fee = EXCLUDED.fee,
            consent_status = EXCLUDED.consent_status, consent_version = EXCLUDED.consent_version,
            consent_scope = EXCLUDED.consent_scope, consent_recorded_at = EXCLUDED.consent_recorded_at,
            visit_hours = EXCLUDED.visit_hours, updated_at = now()"""),
        {"r": rid, "cat": care.get("category"), "sn": care.get("serviceName"), "rt": care.get("routing"),
         "pg": care.get("providerGroup"), "pid": provider_id, "hp": professional_id, "rc": centre_id, "vd": visit_day,
         "vs": care.get("visitSlot"), "resp": care.get("providerResponse", "PENDING"),
         "resp_at": ts(care.get("providerResponseAt")) or (datetime.now(UTC) if responded_by else None),
         "rb": responded_by, "dr": care.get("providerDeclineReason"), "cvs": care.get("customerVisibleSummary"),
         "fee": care.get("fee"), "cst": consent.get("status", "NOT_REQUESTED"), "cv": consent.get("version"),
         "csc": consent.get("scope"), "cra": ts(consent.get("recordedAt")), "vh": _hours(care.get("visitHours"))})


def _hours(v) -> int | None:
    try:
        h = int(v)
    except (TypeError, ValueError):
        return None
    return h if 1 <= h <= 24 else None


# Visits that still hold the clinician's time.
_CLOSED_FOR_SLOTS = ("CANCELLED", "CARE_COMPLETED", "COMPLETED", "CUSTOMER_REJECTED", "EXPIRED")


def slot_key(slot: str | None) -> str:
    """'Dec 16 at 11:00 AM', '11:00 AM', '11:00 AM – 12:00 PM IST' -> '11:00 AM' (the slot's start time)."""
    m = re.search(r"(\d{1,2}):(\d{2})\s*([AaPp][Mm])", slot or "")
    if not m:
        return (slot or "").strip().lower()
    return f"{int(m.group(1)):02d}:{m.group(2)} {m.group(3).upper()}"


async def check_clinician_free(conn, rid: UUID, professional_id: UUID, visit_day, slot: str) -> None:
    """One clinician, one visit per slot: refuse a second booking for the same doctor/nurse, day and slot.
    Used for new bookings and for reschedules. The lock makes two people booking the same clinician and day at the
    same moment wait for each other, so both cannot pass the check; it is released when the transaction ends."""
    await conn.execute(text("SELECT pg_advisory_xact_lock(hashtextextended(:k, 0))"),
                       {"k": f"clinician-day:{professional_id}:{visit_day}"})
    rows = (await conn.execute(text("""
        SELECT sr.request_number, cr.visit_slot FROM af_care_requests cr
        JOIN af_service_requests sr ON sr.id = cr.request_id
        WHERE cr.selected_professional_id = :hp AND cr.visit_date = :d
          AND cr.request_id <> :r AND cr.provider_response <> 'DECLINED'
          AND sr.workflow_status <> ALL(:closed)"""),
        {"hp": professional_id, "d": visit_day, "r": rid, "closed": list(_CLOSED_FOR_SLOTS)})).all()
    if any(slot_key(r.visit_slot) == slot_key(slot) for r in rows):
        raise bad(409, {"code": "SLOT_TAKEN",
                        "message": "That doctor or nurse is already booked for this time. Please choose another slot."})


async def _ensure_booking(conn, rid: UUID, reference: str) -> UUID:
    bid = (await conn.execute(text("SELECT id FROM af_bookings WHERE request_id = :r"), {"r": rid})).scalar()
    if bid is None:
        bid = (await conn.execute(text(
            """INSERT INTO af_bookings (request_id, booking_number, booking_status, confirmed_at)
               VALUES (:r, :n, 'confirmed', now()) RETURNING id"""), {"r": rid, "n": reference})).scalar_one()
    return bid


async def _write_quote(conn, rid: UUID, quote: dict, old: dict | None, b: dict, p: Principal) -> UUID:
    db_status = C.QUOTE_TO_DB.get(quote.get("status", "DRAFT"), "pending")
    decided = quote.get("decision") != (old or {}).get("decision")
    if old is None or quote.get("version") != old.get("version"):
        provider = None
        if b.get("care"):
            provider = await _resolve(conn, "af_providers", "provider_code", b["care"].get("providerId"))
        provider = provider or await house_provider_id(conn)
        await conn.execute(text("""UPDATE af_quotations SET quotation_status = 'superseded', updated_at = now()
            WHERE request_id = :r AND quotation_status IN ('pending', 'submitted')"""), {"r": rid})
        return (await conn.execute(text("""
            INSERT INTO af_quotations (request_id, provider_id, quoted_amount, quotation_status, valid_until, version,
                tier, distance_km, base_fare, distance_fare, equipment_fare, subtotal, tax_percent, tax_amount, sent_at,
                created_by)
            VALUES (:r, :p, :tot, :st, :vu, :v, :tier, :dk, :bf, :df, :ef, :sub, :tp, :ta, :sent, :by) RETURNING id"""),
            {"r": rid, "p": provider, "tot": quote.get("total", 0), "st": db_status, "vu": ts(quote.get("validUntil")),
             "v": quote.get("version", 1), "tier": quote.get("tier"), "dk": quote.get("distanceKm"),
             "bf": quote.get("baseFare"), "df": quote.get("distanceFare"), "ef": quote.get("equipmentFare"),
             "sub": quote.get("subtotal"), "tp": quote.get("taxPercent"), "ta": quote.get("taxAmount"),
             "sent": ts(quote.get("sentAt")) or (datetime.now(UTC) if db_status == "submitted" else None),
             "by": p.user_id})).scalar_one()
    qid = UUID(old["id"])
    await conn.execute(text("""
        UPDATE af_quotations SET quotation_status = :st, quoted_amount = :tot, valid_until = :vu, tier = :tier,
            distance_km = :dk, base_fare = :bf, distance_fare = :df, equipment_fare = :ef, subtotal = :sub,
            tax_percent = :tp, tax_amount = :ta, sent_at = COALESCE(sent_at, :sent),
            decided_at = CASE WHEN CAST(:decided AS boolean) THEN COALESCE(CAST(:dat AS timestamptz), now()) ELSE decided_at END,
            decided_by = CASE WHEN CAST(:decided AS boolean) THEN CAST(:by AS uuid) ELSE decided_by END,
            rejection_reason = :rr, updated_at = now()
        WHERE id = :q"""),
        {"q": qid, "st": db_status, "tot": quote.get("total", 0), "vu": ts(quote.get("validUntil")),
         "tier": quote.get("tier"), "dk": quote.get("distanceKm"), "bf": quote.get("baseFare"),
         "df": quote.get("distanceFare"), "ef": quote.get("equipmentFare"), "sub": quote.get("subtotal"),
         "tp": quote.get("taxPercent"), "ta": quote.get("taxAmount"),
         "sent": ts(quote.get("sentAt")) or (datetime.now(UTC) if db_status == "submitted" else None),
         "decided": decided, "dat": ts(quote.get("decisionAt")), "by": p.user_id,
         "rr": quote.get("rejectionReason")})
    return qid


async def _set_availability(conn, driver_id: UUID, ambulance_id: UUID, status_: str) -> None:
    await conn.execute(text("UPDATE af_drivers SET availability_status = :s, updated_at = now() WHERE id = :d"),
                       {"s": status_, "d": driver_id})
    await conn.execute(text("UPDATE af_ambulances SET availability_status = :s, updated_at = now() WHERE id = :a"),
                       {"s": "on_trip" if status_ == "on_trip" else "available", "a": ambulance_id})


async def _release_assignment(conn, booking_id: UUID, reference: str, actor: Principal | None) -> None:
    """Takes the booking away from its current driver: their trip is closed, driver and ambulance are free again and
    their GPS is no longer shown to this customer. Used when Operations reassigns or un-assigns."""
    ta = (await conn.execute(text("""SELECT ta.id, ta.driver_id, ta.ambulance_id, ta.assignment_status, d.user_id
        FROM af_trip_assignments ta JOIN af_drivers d ON d.id = ta.driver_id
        WHERE ta.booking_id = :b AND ta.released_at IS NULL FOR UPDATE OF ta"""), {"b": booking_id})).first()
    if ta is None:
        return
    trip = (await conn.execute(text("""UPDATE af_trips SET trip_status = 'cancelled', cancelled_at = now(), updated_at = now()
        WHERE assignment_id = :t AND trip_status NOT IN ('completed', 'cancelled') RETURNING id"""), {"t": ta.id})).scalar()
    await conn.execute(text("""UPDATE af_trip_assignments SET assignment_status = 'released', released_at = now()
        WHERE id = :t"""), {"t": ta.id})
    if ta.assignment_status == "accepted":
        await live_location.flush_trip(conn, ta.driver_id, trip)
        await _set_availability(conn, ta.driver_id, ta.ambulance_id, "available")
    await live_location.forget_active(ta.driver_id)
    if ta.user_id:
        await notify_users(conn, [ta.user_id], "TRIP_REASSIGNED", "Trip taken back",
                           f"Operations gave {reference} to another crew. You are free for the next trip.",
                           skip=actor.user_id if actor else None)


async def _write_allocation(conn, booking_id: UUID, alloc: dict, p: Principal, reference: str) -> None:
    driver = await _resolve(conn, "af_drivers", "driver_code", alloc.get("driverId"))
    amb = await _resolve(conn, "af_ambulances", "vehicle_code", alloc.get("vehicleId"))
    if driver is None or amb is None:
        raise bad(422, {"code": "ALLOCATION_INCOMPLETE",
                        "message": "Pick an ambulance that has a driver linked to it (Admin > Fleet > ambulance > driver)"})
    # Two operators allocating the same crew at the same moment: the second waits here and then sees it is taken.
    await conn.execute(text("SELECT 1 FROM af_drivers WHERE id = :d FOR NO KEY UPDATE"), {"d": driver})
    await conn.execute(text("SELECT 1 FROM af_ambulances WHERE id = :a FOR NO KEY UPDATE"), {"a": amb})
    # The previous driver first, so the same driver can be put on another vehicle. A refusal below undoes it.
    await _release_assignment(conn, booking_id, reference, p)
    d = (await conn.execute(text("""SELECT d.full_name, d.availability_status, d.user_id, d.verification_status,
            (SELECT account_status FROM af_users WHERE id = d.user_id) AS account_status,
            (SELECT verification_status FROM af_ambulances WHERE id = :a) AS amb_verification,
            EXISTS (SELECT 1 FROM af_driver_ambulance_assignments da WHERE da.driver_id = d.id
                    AND da.ambulance_id = :a AND da.unassigned_at IS NULL) AS linked,
            (SELECT availability_status FROM af_ambulances WHERE id = :a) AS amb_status
        FROM af_drivers d WHERE d.id = :d"""), {"d": driver, "a": amb})).mappings().one()
    if d["user_id"] is None:
        raise bad(409, {"code": "DRIVER_HAS_NO_LOGIN",
                        "message": f"{d['full_name']} has no Driver app sign-in, so the trip could not reach them"})
    if d["account_status"] != "active" or d["verification_status"] in ("rejected", "suspended"):
        raise bad(409, {"code": "DRIVER_NOT_ALLOWED",
                        "message": f"{d['full_name']}'s account is suspended or not approved, so they cannot take a trip"})
    if d["amb_verification"] in ("rejected", "suspended"):
        raise bad(409, {"code": "VEHICLE_NOT_ALLOWED", "message": "That ambulance is suspended or was not approved"})
    if not d["linked"]:
        raise bad(409, {"code": "DRIVER_NOT_ON_VEHICLE",
                        "message": f"{d['full_name']} is not linked to that ambulance; link them in Admin first"})
    if d["amb_status"] in ("maintenance", "unavailable"):
        raise bad(409, {"code": "VEHICLE_UNAVAILABLE", "message": f"That ambulance is marked {d['amb_status']} in Admin"})
    if d["availability_status"] != "available":
        raise bad(409, {"code": "DRIVER_OFFLINE",
                        "message": f"{d['full_name']} is {d['availability_status'] or 'offline'}; "
                                   "they must go online in the Driver app before a trip can be allocated"})
    busy = (await conn.execute(text("""
        SELECT 1 FROM af_trip_assignments WHERE released_at IS NULL AND booking_id <> :b
          AND assignment_status IN ('assigned', 'accepted') AND (driver_id = :d OR ambulance_id = :a)
          AND booking_id NOT IN (SELECT id FROM af_bookings WHERE booking_status IN ('completed', 'cancelled'))"""),
        {"b": booking_id, "d": driver, "a": amb})).first()
    if busy:
        raise bad(409, "That driver or vehicle is already on another booking")
    provider = (await conn.execute(text("SELECT provider_id FROM af_ambulances WHERE id = :a"), {"a": amb})).scalar_one()
    await conn.execute(text("""
        INSERT INTO af_trip_assignments (booking_id, provider_id, ambulance_id, driver_id, assigned_by, crew_name)
        VALUES (:b, :p, :a, :d, :by, :crew)"""),
        {"b": booking_id, "p": provider, "a": amb, "d": driver, "by": p.user_id, "crew": alloc.get("crewName")})


async def _driver_response(conn, ctx: Ctx, booking_id: UUID, response: str, p: Principal, note: str | None) -> None:
    ta = (await conn.execute(text("""SELECT id, driver_id, ambulance_id FROM af_trip_assignments
        WHERE booking_id = :b AND released_at IS NULL ORDER BY assigned_at DESC LIMIT 1 FOR UPDATE"""),
        {"b": booking_id})).first()
    if ta is None or ta.driver_id != p.driver_id:
        raise bad(403, "This booking is not allocated to you")
    if response == "ACCEPTED":
        await conn.execute(text("""UPDATE af_trip_assignments SET assignment_status = 'accepted',
            driver_response_at = now() WHERE id = :t"""), {"t": ta.id})
        trip = (await conn.execute(text("""INSERT INTO af_trips (booking_id, assignment_id) VALUES (:b, :t)
            ON CONFLICT (assignment_id) DO NOTHING RETURNING id"""), {"b": booking_id, "t": ta.id})).scalar()
        if trip:
            await conn.execute(text("""INSERT INTO af_trip_status_history (trip_id, previous_status, new_status, changed_by)
                VALUES (:t, NULL, 'assigned', :u)"""), {"t": trip, "u": p.user_id})
        await _set_availability(conn, ta.driver_id, ta.ambulance_id, "on_trip")
        await live_location.forget_active(ta.driver_id)
    else:
        await conn.execute(text("""UPDATE af_trip_assignments SET assignment_status = 'rejected', driver_response_at = now(),
            released_at = now(), decline_reason = :n WHERE id = :t"""), {"t": ta.id, "n": note})
        await notify_event(conn, ctx.request_id, "DRIVER_DECLINED", p.user_id)


async def _write_trip(conn, booking_id: UUID, trip: dict, old_trip: dict | None, p: Principal) -> None:
    t = (await conn.execute(text("""SELECT t.id, t.trip_status, ta.driver_id FROM af_trips t JOIN af_trip_assignments ta ON ta.id = t.assignment_id
        WHERE t.booking_id = :b ORDER BY t.created_at DESC LIMIT 1 FOR UPDATE"""), {"b": booking_id})).first()
    if t is None:
        raise bad(409, "The driver has not accepted this booking yet")
    stage = trip.get("stage")
    if stage and stage != (old_trip or {}).get("stage"):
        new = C.TRIP_STAGE_TO_DB.get(stage)
        if new is None:
            raise bad(422, f"Unknown trip stage {stage}")
        # A new trip already starts at DISPATCHED, with that milestone.
        repeated = stage == "DISPATCHED" and new == t.trip_status
    if stage and stage != (old_trip or {}).get("stage") and not repeated:
        col = C.TRIP_STAGE_TIME.get(new)
        extra = f", {col} = COALESCE({col}, now())" if col else ""
        await conn.execute(text(f"UPDATE af_trips SET trip_status = :s, updated_at = now(){extra} WHERE id = :t"),
                           {"s": new, "t": t.id})
        await conn.execute(text("""INSERT INTO af_trip_status_history (trip_id, previous_status, new_status, changed_by)
            VALUES (:t, :prev, :new, :u)"""), {"t": t.id, "prev": t.trip_status, "new": new, "u": p.user_id})
        await live_location.flush_trip(conn, t.driver_id, t.id)   # keep the position at each milestone
    if trip.get("etaMinutes") != (old_trip or {}).get("etaMinutes"):
        await conn.execute(text("UPDATE af_trips SET eta_minutes = :e, eta_updated_at = now() WHERE id = :t"),
                           {"e": trip.get("etaMinutes"), "t": t.id})


async def _apply_status(conn, rid: UUID, ref: str, old: str, new: str, p: Principal, b: dict) -> UUID | None:
    req_status, booking_status = C.STATUS_MAP[new]
    sets = ["workflow_status = :w"]
    params: dict[str, Any] = {"w": new, "id": rid}
    if req_status:
        sets.append("request_status = :rs"); params["rs"] = req_status
    if new == "ESCALATED":
        sets.append("escalated_at = now()")
    if new == "CANCELLED":
        sets += ["cancelled_at = now()", "cancelled_by = :by"]; params["by"] = p.user_id
    await conn.execute(text(f"UPDATE af_service_requests SET {', '.join(sets)} WHERE id = :id"), params)

    booking_id = (await conn.execute(text("SELECT id FROM af_bookings WHERE request_id = :r"), {"r": rid})).scalar()
    if booking_status and booking_id is None and new != "CANCELLED":
        booking_id = await _ensure_booking(conn, rid, ref)
    if booking_id and booking_status:
        await conn.execute(text("""UPDATE af_bookings SET booking_status = CAST(:s AS varchar), updated_at = now(),
            cancelled_at = CASE WHEN CAST(:s AS varchar) = 'cancelled' THEN now() ELSE cancelled_at END,
            cancellation_reason = CASE WHEN CAST(:s AS varchar) = 'cancelled' THEN CAST(:reason AS text)
                                       ELSE cancellation_reason END
            WHERE id = :b"""), {"s": booking_status, "b": booking_id, "reason": b.get("cancellationReason")})
    if booking_id and new in ("ALLOCATION_PENDING", *C.INTAKE) and p.role in OPS_ROLES:
        await _release_assignment(conn, booking_id, ref, p)  # un-assigned: the driver must not stay on the trip
    if booking_id and new in ("COMPLETED", "CANCELLED"):
        live = (await conn.execute(text("""SELECT id, driver_id, ambulance_id, assignment_status FROM af_trip_assignments
            WHERE booking_id = :b AND released_at IS NULL"""), {"b": booking_id})).first()
        trip_status = "completed" if new == "COMPLETED" else "cancelled"
        col = C.TRIP_STAGE_TIME[trip_status]
        if live:
            open_trip = (await conn.execute(text("""SELECT id FROM af_trips WHERE booking_id = :b
                AND trip_status NOT IN ('completed', 'cancelled') ORDER BY created_at DESC LIMIT 1"""),
                {"b": booking_id})).scalar()
            await live_location.flush_trip(conn, live.driver_id, open_trip)
        await conn.execute(text(f"""UPDATE af_trips SET trip_status = :s, {col} = COALESCE({col}, now()), updated_at = now()
            WHERE booking_id = :b AND trip_status NOT IN ('completed', 'cancelled')"""), {"s": trip_status, "b": booking_id})
        if live:
            if new == "CANCELLED":
                await conn.execute(text("""UPDATE af_trip_assignments SET assignment_status = 'cancelled', released_at = now()
                    WHERE id = :t"""), {"t": live.id})
            if live.assignment_status == "accepted" or new == "COMPLETED":
                await _set_availability(conn, live.driver_id, live.ambulance_id, "available")
    if booking_id and new == "CANCELLED":
        # Money already taken on a cancelled booking: raise a refund for a supervisor to approve.
        from ..routers.money import request_refunds_on_cancel
        await request_refunds_on_cancel(conn, booking_id, rid, p)
    return booking_id


async def _add_event(conn, rid: UUID, p: Principal | None, type_: str, *, note: str | None = None,
                     from_s: str | None = None, to_s: str | None = None, data: dict | None = None) -> None:
    # The booking timeline lives in the DB team's af_audit_logs, apart from the field-level audit ('service_request').
    ev = drop_none({"actorRole": p.event_role if p else "SYSTEM", "from": from_s, "to": to_s, "note": note, "data": data})
    await conn.execute(text("""INSERT INTO af_audit_logs (actor_user_id, action_type, entity_type, entity_id, request_id, new_data)
        VALUES (:u, :t, 'booking_timeline', :e, :r, CAST(:d AS jsonb))"""),
        {"r": rid, "e": str(rid), "t": type_[:100], "u": p.user_id if p else None, "d": json.dumps(ev)})
    for key in dict.fromkeys(k for k in (type_, to_s) if k):
        await notify_event(conn, rid, key, p.user_id if p else None)


async def _audit(conn, p: Principal, rid: UUID, action: str, old: dict | None, new: dict) -> None:
    await conn.execute(text("""INSERT INTO af_audit_logs (actor_user_id, action_type, entity_type, entity_id, old_data, new_data)
        VALUES (:u, :a, 'service_request', :e, CAST(:o AS jsonb), CAST(:n AS jsonb))"""),
        {"u": p.user_id, "a": action, "e": str(rid), "o": json.dumps(old) if old else None, "n": json.dumps(new)})


async def notify_booking(conn, rid: UUID) -> None:
    await conn.execute(text("SELECT pg_notify(:c, :p)"), {"c": NOTIFY_CHANNEL, "p": json.dumps({"t": "booking", "id": str(rid)})})


def _refuse_redacted(obj: Any, path: str = "booking") -> None:
    """A role's redacted view must never be written back: "(hidden)" is a display value, not data."""
    if isinstance(obj, str):
        if obj == C.HIDDEN:
            raise bad(422, {"code": "REDACTED_VALUE", "message": f"{path} holds a hidden value from a redacted view; "
                            "reload the booking and try again.", "field": path})
    elif isinstance(obj, dict):
        for k, v in obj.items():
            _refuse_redacted(v, f"{path}.{k}")
    elif isinstance(obj, list):
        for i, v in enumerate(obj):
            _refuse_redacted(v, f"{path}[{i}]")


_MONEY = ("baseFare", "distanceFare", "equipmentFare", "subtotal", "taxAmount", "total")


def _whole_rupees(quote: dict | None) -> None:
    """Money is whole rupees in the contract; round a client's 6222.5 instead of refusing the whole quote."""
    if isinstance(quote, dict):
        for k in _MONEY:
            if isinstance(quote.get(k), float):
                quote[k] = int(round(quote[k]))


def _check_quote(old: dict, new: dict, p: Principal) -> None:
    q, oq = new.get("quote"), old.get("quote")
    accepted = bool(oq) and (oq.get("decision") == "ACCEPTED" or oq.get("status") == "ACCEPTED")
    if accepted and p.role is not Role.CUSTOMER and new.get("status") in ("QUOTE_DRAFT", "QUOTE_SENT") \
            and new.get("status") != old.get("status"):
        raise bad(409, {"code": "QUOTE_ALREADY_ACCEPTED",
                        "message": "The customer has already accepted the quote; it cannot be sent again."})
    if not isinstance(q, dict) or q == oq:
        return
    if accepted and p.role is not Role.CUSTOMER and q.get("version") != oq.get("version"):
        raise bad(409, {"code": "QUOTE_ALREADY_ACCEPTED",
                        "message": "The customer has already accepted the quote; it cannot be changed or sent again."})
    same = bool(oq) and q.get("version") == oq.get("version")
    if same and oq.get("decision") and q.get("decision") != oq.get("decision") and p.role is not Role.CUSTOMER:
        raise bad(409, {"code": "QUOTE_ALREADY_ANSWERED",
                        "message": f"The customer already {oq['decision'].lower()} this quote; send a new version instead."})
    if q.get("status") == "SENT" and not (q.get("total") or 0) > 0:
        raise bad(422, {"code": "QUOTE_AMOUNT_MISSING",
                        "message": "A quote must have an amount above ₹0. Set up the rate card in Admin > Pricing."})


def _settle_trip(old: dict, new: dict, p: Principal, ctx: Ctx) -> None:
    """Keeps status, driver answer and trip stage in step when a client sends only one of them, and refuses a driver's
    change that skips a step (finishing a trip that was never accepted, declining one that is running)."""
    a, oa = new.get("allocation") or {}, old.get("allocation") or {}
    if p.role in OPS_ROLES:
        moved = (a.get("vehicleId"), a.get("driverId")) != (oa.get("vehicleId"), oa.get("driverId"))
        if oa and not a:  # allocation cleared: un-assign the crew; _apply_status releases them
            new["allocation"] = a = dict(oa)
            moved = False
            if new["status"] == old["status"] and old["status"] in C.DRIVER_ACTIVE:
                new["status"] = "ALLOCATION_PENDING"
        if moved:
            if new["status"] == old["status"] and old["status"] in C.AGREED:
                new["status"] = "ALLOCATED"  # a new crew starts from the beginning, whatever the last one had done
            for k in ("driverResponse", "driverResponseAt"):  # the last driver's answer; the new row has none yet
                a.pop(k, None)
                if k in oa:
                    a[k] = oa[k]
        return
    if p.role is not Role.DRIVER:
        return
    answer = a.get("driverResponse")
    if answer != oa.get("driverResponse"):
        if ctx.assignment_status == "accepted":
            raise bad(409, {"code": "TRIP_ALREADY_ACCEPTED",
                            "message": "You have already accepted this trip. Call Operations if you cannot continue."})
        if new["status"] == old["status"]:
            new["status"] = "DRIVER_ASSIGNED" if answer == "ACCEPTED" else "ALLOCATION_PENDING"
    stage, old_stage = (new.get("trip") or {}).get("stage"), (old.get("trip") or {}).get("stage")
    if new["status"] == old["status"] and stage != old_stage and stage in C.STATUS_FOR_STAGE:
        new["status"] = C.STATUS_FOR_STAGE[stage]
    if new["status"] == old["status"]:
        return
    if new["status"] == "DRIVER_ASSIGNED" and ctx.assignment_status != "accepted":
        new.setdefault("allocation", {})["driverResponse"] = "ACCEPTED"
    elif new["status"] == "ALLOCATION_PENDING":
        new.setdefault("allocation", {})["driverResponse"] = "DECLINED"
    elif ctx.assignment_status != "accepted" and new["status"] in C.TRIP_ORDER:
        raise bad(409, {"code": "TRIP_NOT_ACCEPTED", "message": "Accept the trip before you start it."})
    if stage == old_stage and new["status"] in C.STAGE_FOR_STATUS:
        new["trip"] = {**(new.get("trip") or {}), "stage": C.STAGE_FOR_STATUS[new["status"]]}


def _settle_quote(old: dict, new: dict, p: Principal) -> None:
    """The booking status and the customer's answer on the quote always say the same thing."""
    q, oq = new.get("quote"), old.get("quote") or {}
    os, ns = old["status"], new["status"]
    if ns == "QUOTE_SENT" and ns != os and not q:
        raise bad(422, {"code": "QUOTE_MISSING", "message": "Add the quote before sending it to the customer."})
    if ns == "CUSTOMER_ACCEPTED" and ns != os and new.get("serviceLine") == "TRANSPORT" \
            and (not oq or oq.get("status") in ("DRAFT", "WITHDRAWN", "SUPERSEDED")):
        raise bad(409, {"code": "QUOTE_MISSING", "message": "There is no quote for the customer to accept yet."})
    if not q:
        return
    new_version = q.get("version") != oq.get("version")
    if q.get("status") == "SENT" and (new_version or q.get("validUntil") != oq.get("validUntil")):
        until = ts(q.get("validUntil"))
        if until is not None and until <= datetime.now(UTC):
            raise bad(422, {"code": "QUOTE_EXPIRED", "message": "The quote's valid-until time has already passed. Pick a later time."})
    answer = q.get("decision")
    touched = (q.get("status"), answer) != (oq.get("status"), oq.get("decision"))
    if p.role is Role.CUSTOMER and ns == os and touched and (not answer or answer == oq.get("decision")):
        raise bad(409, {"code": "QUOTE_NOT_OPEN", "message": "Answer the quote with accept or decline."})
    if answer != oq.get("decision") and answer and ns == os:
        if os != "QUOTE_SENT":
            raise bad(409, {"code": "QUOTE_NOT_OPEN", "message": "This quote is not waiting for an answer any more."})
        new["status"] = ns = "CUSTOMER_ACCEPTED" if answer == "ACCEPTED" else "CUSTOMER_REJECTED"
    if ns != os and ns in ("CUSTOMER_ACCEPTED", "CUSTOMER_REJECTED"):
        want = "ACCEPTED" if ns == "CUSTOMER_ACCEPTED" else "REJECTED"
        if answer not in (None, want):
            raise bad(422, {"code": "QUOTE_ANSWER_MISMATCH", "message": f"The quote cannot be {answer.lower()} and {want.lower()} at once."})
        if want == "ACCEPTED" and (until := ts(q.get("validUntil"))) is not None and until <= datetime.now(UTC):
            raise bad(409, {"code": "QUOTE_EXPIRED",
                            "message": "This quote has expired. Ask Operations for a new one."})
        q["status"] = q["decision"] = want


def _check_care(old: dict, new: dict, p: Principal) -> None:
    """A provider starts or finishes only a visit they accepted, and cannot take an acceptance back silently."""
    c, oc = new.get("care"), old.get("care")
    if p.role is not Role.PROVIDER or not c or not oc:
        return
    was, now_ = oc.get("providerResponse"), c.get("providerResponse")
    if was == "ACCEPTED" and now_ == "PENDING":
        raise bad(409, {"code": "VISIT_ALREADY_ACCEPTED", "message": "You already accepted this visit. Cancel or reschedule it instead."})
    if new["status"] != old["status"] and new["status"] in ("CARE_SCHEDULED", "CARE_VISIT_IN_PROGRESS", "CARE_COMPLETED") \
            and now_ != "ACCEPTED":
        raise bad(409, {"code": "VISIT_NOT_ACCEPTED", "message": "Accept the visit first."})


# Longest text each column takes (see migrations/001); past it PostgreSQL refuses the row.
_PLACE_MAX = {"name": 200, "city": 100, "pincode": 15, "landmark": 255, "contactPhone": 20, "address": 1000}
_MAX = {"patient": {"name": 150, "relationshipToCustomer": 60, "conditionSummary": 4000},
        "caller": {"name": 150, "phone": 20, "relationship": 60}, "pickup": _PLACE_MAX, "destination": _PLACE_MAX,
        "care": {"serviceName": 200, "visitSlot": 40, "providerDeclineReason": 2000, "customerVisibleSummary": 4000},
        "allocation": {"crewName": 150}}
_LABEL = {"name": "name", "contactPhone": "contact phone", "conditionSummary": "condition", "serviceName": "service name",
          "relationshipToCustomer": "relationship", "visitSlot": "visit time", "crewName": "crew name"}
_MAX_MONEY = 10_000_000  # one crore rupees


def _no_nul(obj: Any) -> None:
    if isinstance(obj, str):
        if "\x00" in obj:
            raise bad(422, {"code": "INVALID_TEXT", "message": "The text contains a character that cannot be saved."})
    elif isinstance(obj, dict):
        for v in obj.values():
            _no_nul(v)
    elif isinstance(obj, list):
        for v in obj:
            _no_nul(v)


def _check_values(b: dict, old: dict | None = None) -> None:
    """Refuses, with a message a person can act on, what the JSON Schema allows but the database or common sense
    does not. For an update only the sections that changed are checked, so an old booking stays editable."""
    old = old or {}

    def no(field_: str, message: str) -> HTTPException:
        return bad(422, {"code": "INVALID_VALUE", "field": field_, "message": message})

    for section, limits in _MAX.items():
        now_, was = b.get(section) or {}, old.get(section) or {}
        if now_ == was:
            continue
        _no_nul(now_)
        for key, limit in limits.items():
            if isinstance(now_.get(key), str) and len(now_[key]) > limit and now_[key] != was.get(key):
                raise no(f"{section}.{key}", f"The {section} {_LABEL.get(key, key)} is too long (at most {limit} characters).")
    for section in ("pickup", "destination"):
        place = b.get(section) or {}
        if place == (old.get(section) or {}):
            continue
        for key, limit in (("lat", 90), ("lng", 180)):
            v = place.get(key)
            if v is not None and not -limit <= v <= limit:
                raise no(f"{section}.{key}", f"The {section} map position is not valid. Pick the place on the map again.")
    pickup = b.get("pickup") or {}
    if pickup != old.get("pickup") and not (pickup.get("address") or "").strip():
        raise no("pickup.address", "Enter the pickup address.")
    patient = b.get("patient") or {}
    if patient != old.get("patient"):
        if not (patient.get("name") or "").strip():
            raise no("patient.name", "Enter the patient's name.")
        if patient.get("age", 0) > 130:
            raise no("patient.age", "Enter an age between 0 and 130.")
    _no_nul(b.get("cancellationReason"))
    now = datetime.now(UTC)
    if b.get("scheduledAt") and b.get("scheduledAt") != old.get("scheduledAt"):
        # An hour's grace: a pickup "now" typed a while ago, or a phone whose clock is a little behind.
        when = ts(b["scheduledAt"])
        if when < now - timedelta(hours=1):
            raise no("scheduledAt", "The scheduled time has already passed. Pick a later time.")
        if when > now + timedelta(days=366):
            raise no("scheduledAt", "Pick a date within the next year.")
    care, old_care = b.get("care") or {}, old.get("care") or {}
    if care.get("visitDate") and care.get("visitDate") != old_care.get("visitDate"):
        if day(care["visitDate"]) < now.astimezone(_IST).date():
            raise no("care.visitDate", "The visit date has already passed. Pick another day.")
    fee = care.get("fee")
    if fee is not None and fee != old_care.get("fee") and not 0 <= fee <= _MAX_MONEY:
        raise no("care.fee", "Enter a fee between ₹0 and ₹1,00,00,000.")
    quote, old_quote = b.get("quote") or {}, old.get("quote") or {}
    if quote != old_quote:
        for key in (*_MONEY, "distanceKm", "taxPercent"):
            v = quote.get(key)
            top = {"distanceKm": 20_000, "taxPercent": 100}.get(key, _MAX_MONEY)
            if v is not None and v != old_quote.get(key) and not 0 <= v <= top:
                raise no(f"quote.{key}", f"The quote's {key} is outside the allowed range.")
        if not 1 <= quote.get("version", 1) <= 10_000:
            raise no("quote.version", "The quote version is not valid.")
    eta = (b.get("trip") or {}).get("etaMinutes")
    if eta is not None and eta != (old.get("trip") or {}).get("etaMinutes") and not 0 <= eta <= 10_080:
        raise no("trip.etaMinutes", "Enter an arrival time between 0 minutes and 7 days.")


def _validate(b: dict) -> None:
    errors = sorted(_VALIDATOR.iter_errors(b), key=lambda e: list(e.path))
    if errors:
        raise bad(422, {"code": "CONTRACT_INVALID",
                        "errors": [{"path": "/".join(map(str, e.path)), "message": e.message} for e in errors[:20]]})


# ---------------------------------------------------------------- public operations
async def create_booking(conn: AsyncConnection, p: Principal, body: dict, event: dict | None) -> UUID:
    """Creates a booking and returns its id. A customer app that sends the same request again (a second tap, or the
    first answer was lost on a weak connection) keeps the id it gave the request, and gets the first booking back."""
    if p.role not in (Role.CUSTOMER, Role.OPERATOR, Role.SUPERVISOR):
        raise bad(403, "Your role cannot create bookings")
    app_id = body.get("id")
    rid = uuid5(p.user_id, app_id) if p.role is Role.CUSTOMER and isinstance(app_id, str) and app_id else uuid4()
    if (await conn.execute(text("SELECT 1 FROM af_service_requests WHERE id = :r"), {"r": rid})).first():
        return rid
    _refuse_redacted(body)
    if not isinstance(body.get("serviceType", ""), str):
        raise bad(422, "serviceType must be text, e.g. ROAD")
    if not all(isinstance(e, dict) for e in (body.get("events") if isinstance(body.get("events"), list) else ["x"] if body.get("events") else [])):
        raise bad(422, "events must be a list of timeline entries")
    if body.get("customer") is not None and not isinstance(body["customer"], dict):
        raise bad(422, "customer must hold a name and a phone number")
    _no_nul(body.get("serviceType"))
    st_id, line = await _service_type(conn, body.get("serviceType", ""))
    if line == "TRANSPORT":
        default_status = "NEW"
    else:
        default_status = "CARE_COORDINATION_PENDING" if line == "REHABILITATION" else "CARE_OFFERED"
    initial = body.get("status") or default_status
    allowed_initial = {default_status} if p.role is Role.CUSTOMER else C.INTAKE | {default_status}
    if initial not in allowed_initial:
        raise bad(422, f"A new booking cannot start as {initial}")
    if line != "TRANSPORT" and not body.get("care"):
        raise bad(422, "Home care and rehabilitation bookings need a care section")

    if p.role is Role.CUSTOMER:
        customer_id = p.user_id
    else:
        customer_id = await _customer_for_intake(conn, body.get("customer") or {})
    ref = await next_reference(conn)
    now = iso(datetime.now(UTC))
    draft = C.merge({"id": "00000000-0000-0000-0000-000000000000", "reference": ref, "serviceLine": line,
                     "requestedTier": "UNSURE", "priority": "MEDIUM", "isUrgent": False,
                     "intakeSource": "CUSTOMER_APP" if p.role is Role.CUSTOMER else "PHONE_CALL",
                     "customer": {"name": p.name, "phone": p.phone or ""}, "support": {}, "events": [],
                     "createdAt": now, "updatedAt": now, "revision": 1},
                    {k: v for k, v in body.items() if k not in C.SERVER_OWNED or k in ("customer",)})
    draft["status"] = initial
    if p.role is Role.CUSTOMER:
        draft["intakeSource"] = "CUSTOMER_APP"
        draft.pop("quote", None); draft.pop("allocation", None); draft.pop("trip", None)
    draft.pop("confirmedTier", None) if p.role is Role.CUSTOMER else None
    _validate(draft)
    _check_values(draft)

    made = (await conn.execute(text("""
        INSERT INTO af_service_requests (id, customer_id, service_type_id, request_number, request_status, workflow_status,
            created_by) VALUES (:id, :c, :st, :ref, :rs, :ws, :by) ON CONFLICT (id) DO NOTHING RETURNING id"""),
        {"id": rid, "c": customer_id, "st": st_id, "ref": ref, "rs": C.STATUS_MAP[initial][0], "ws": initial,
         "by": p.user_id})).first()
    if made is None:  # the same request arrived twice at the same moment, and the other one was first
        return rid
    await _locate_places(draft)
    await _write_core(conn, rid, draft)
    await _write_route(conn, rid, draft)
    await _write_patient(conn, rid, draft.get("patient") or {}, draft.get("support") or {})
    if draft.get("care"):
        await _write_care(conn, rid, draft["care"], p, None)
    await _add_event(conn, rid, p, "BOOKING_CREATED", to_s=initial)
    for e in body.get("events") or []:
        if e.get("type") and e["type"] != "BOOKING_CREATED":
            await _add_event(conn, rid, p, e["type"], note=e.get("note"))
    if event and event.get("type") and event["type"] != "BOOKING_CREATED":
        await _add_event(conn, rid, p, event["type"], note=event.get("note"))
    await _audit(conn, p, rid, "BOOKING_CREATED", None, {"status": initial, "reference": ref})
    await notify_booking(conn, rid)
    return rid


async def _customer_for_intake(conn, cust: dict) -> UUID:
    """Ops phone intake: reuse the caller's account by e-mail or phone, else create a pending one (no password)."""
    _no_nul(cust)
    name, phone = str(cust.get("name") or "").strip(), str(cust.get("phone") or "").strip()
    email = str(cust.get("email") or "").strip() or None
    if not name or not phone:
        raise bad(422, "customer.name and customer.phone are required for an Operations booking")
    digits = re.sub(r"\D", "", phone)
    if len(digits) < 6 or len(phone) > 20:
        raise bad(422, {"code": "INVALID_VALUE", "field": "customer.phone", "message": "Enter a valid phone number for the caller."})
    if len(name) > 150:
        raise bad(422, {"code": "INVALID_VALUE", "field": "customer.name", "message": "The caller's name is too long (at most 150 characters)."})
    if email and (len(email) > 255 or not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email)):
        raise bad(422, {"code": "INVALID_VALUE", "field": "customer.email", "message": "Enter a valid email address, or leave it empty."})
    uid = (await conn.execute(text("""SELECT u.id FROM af_users u JOIN af_customer_profiles cp ON cp.user_id = u.id
        WHERE (CAST(:e AS text) IS NOT NULL AND lower(u.email) = lower(CAST(:e AS text))) OR u.phone = :p ORDER BY u.created_at LIMIT 1"""),
        {"e": email, "p": phone})).scalar()
    if uid is None and len(digits) >= 10:
        # The same number typed another way ("98765 43210", "+91 98765-43210") is the same caller.
        uid = (await conn.execute(text("""SELECT u.id FROM af_users u JOIN af_customer_profiles cp ON cp.user_id = u.id
            WHERE right(regexp_replace(u.phone, '\\D', '', 'g'), 10) = :d ORDER BY u.created_at LIMIT 1"""),
            {"d": digits[-10:]})).scalar()
    if uid:
        return uid
    if email and (await conn.execute(text("SELECT 1 FROM af_users WHERE lower(email) = lower(:e)"), {"e": email})).first():
        raise bad(409, {"code": "EMAIL_IN_USE",
                        "message": "That email belongs to a staff, driver or provider account. Use the caller's own email or leave it empty."})
    uid = (await conn.execute(text("""INSERT INTO af_users (full_name, email, phone, account_status)
        VALUES (:n, lower(:e), :p, 'pending') RETURNING id"""), {"n": name, "e": email, "p": phone})).scalar_one()
    await conn.execute(text("INSERT INTO af_customer_profiles (user_id) VALUES (:u)"), {"u": uid})
    await conn.execute(text("INSERT INTO af_user_roles (user_id, role_id) SELECT :u, id FROM af_roles WHERE role_code = 'customer'"),
                       {"u": uid})
    return uid


async def update_booking(conn: AsyncConnection, p: Principal, rid: UUID, patch: dict, base_revision: int,
                         event: dict | None) -> None:
    locked = (await conn.execute(text("SELECT revision FROM af_service_requests WHERE id = :r FOR UPDATE"),
                                 {"r": rid})).first()
    if locked is None:
        raise bad(404, "Booking not found")
    loaded = await load_one(conn, rid)
    assert loaded is not None
    old, ctx = loaded
    if not ctx.visible_to(p):
        raise bad(404, "Booking not found")
    if base_revision != locked.revision:
        raise bad(409, {"code": "REVISION_CONFLICT", "message": "Someone else changed this booking; reload and retry.",
                        "currentRevision": locked.revision})

    _refuse_redacted(patch)
    if p.role is Role.DRIVER and "allocation" in patch and patch["allocation"] is None:
        # The Driver app declines by clearing the allocation; what it means is "declined".
        patch = {**patch, "allocation": {"driverResponse": "DECLINED"}}
    new = C.merge(old, patch)
    for k in ("id", "reference", "revision", "createdAt", "updatedAt", "events", "serviceLine", "customer"):
        new[k] = old.get(k)
    for section, keys in (("trip", ("lastLocation", "milestones")), ("allocation", ("id", "allocatedAt", "allocatedBy"))):
        if isinstance(new.get(section), dict):
            for k in keys:
                if k in (old.get(section) or {}):
                    new[section][k] = old[section][k]
                else:
                    new[section].pop(k, None)
    if isinstance(new.get("quote"), dict):
        same = old.get("quote") and new["quote"].get("version") == old["quote"].get("version")
        new["quote"]["id"] = old["quote"]["id"] if same else "pending"  # server assigns the real id
    if isinstance(new.get("allocation"), dict):  # fresh allocation: server fills these on write
        new["allocation"].setdefault("id", "pending")
        new["allocation"].setdefault("allocatedAt", iso(datetime.now(UTC)))
        new["allocation"].setdefault("allocatedBy", p.name)

    _settle_trip(old, new, p, ctx)
    old_status, new_status = old["status"], new["status"]
    if new_status != old_status and (err := C.status_change_error(p.role, old_status, new_status)):
        raise bad(403, err)
    if bad_paths := C.forbidden_changes(p.role, old_status, old, new):
        raise bad(403, {"code": "FIELD_NOT_OWNED", "message": "Your role cannot change these fields",
                        "fields": bad_paths})
    if new.get("serviceType") != old.get("serviceType") and old_status not in C.INTAKE:
        raise bad(409, "Service type can only change before a quote is sent")
    _whole_rupees(new.get("quote"))
    _validate(new)
    _check_quote(old, new, p)
    _settle_quote(old, new, p)
    _check_care(old, new, p)
    _check_values(new, old)
    new_status = new["status"]

    changed = {path.split(".", 1)[0] for path in C.changed_paths(old, new)}
    if not changed and p.role is Role.DRIVER and (event or {}).get("type") == f"TRIP_{(old.get('trip') or {}).get('stage')}":
        # The same stage again (older apps repeat it with every GPS fix): nothing to store or announce.
        return old
    st_id = None
    if "serviceType" in changed:
        st_id, _ = await _service_type(conn, new["serviceType"])
    if not old.get("route") and (new.get("destination") or {}).get("address") and p.role in OPS_ROLES | {Role.CUSTOMER}:
        changed |= {"destination"}  # a booking saved before distances existed: work it out now
    if changed & {"pickup", "destination", "scheduledAt", "priority", "isUrgent", "requestedTier", "confirmedTier",
                  "intakeSource", "caller", "serviceType", "patient"}:
        if changed & {"pickup", "destination"}:
            await _locate_places(new, old)
        await _write_core(conn, rid, new, service_type_id=st_id)
        if changed & {"pickup", "destination"}:
            await _write_route(conn, rid, new, old)
    if changed & {"patient", "support"}:
        await _write_patient(conn, rid, new.get("patient") or {}, new.get("support") or {})
    if "care" in changed and new.get("care"):
        await _write_care(conn, rid, new["care"], p, old.get("care"))
    if "cancellationReason" in changed:
        await conn.execute(text("""UPDATE af_service_requests SET cancellation_reason = :r,
            cancellation_requested_at = COALESCE(cancellation_requested_at, now()) WHERE id = :id"""),
            {"r": new.get("cancellationReason"), "id": rid})
        if p.role is Role.CUSTOMER and new.get("cancellationReason") and new_status != "CANCELLED":
            # Raised into the Operations exceptions queue (af_ops_records, kind EXCEPTION), in the dashboard's shape.
            # One per booking; a resolved one opens again if the customer asks again.
            exc_id = f"SRV-CANCEL-{rid}"
            exc = {"id": exc_id, "bookingId": str(rid), "bookingReference": old.get("reference") or "",
                   "category": "CUSTOMER_CANCELLATION", "severity": "HIGH" if new.get("isUrgent") else "MEDIUM",
                   "status": "OPEN", "reason": new["cancellationReason"], "owner": "Unassigned",
                   "nextAllowedAction": "Call the customer and confirm the cancellation",
                   "evidenceSummary": "Customer asked to cancel in the app", "createdAt": iso(datetime.now(UTC))}
            await conn.execute(text("""INSERT INTO af_ops_records (kind, record_id, request_id, data, created_by, updated_by)
                VALUES ('EXCEPTION', :i, :r, CAST(:d AS jsonb), :u, :u)
                ON CONFLICT (kind, record_id) DO UPDATE SET data = EXCLUDED.data, updated_by = EXCLUDED.updated_by,
                    updated_at = now() WHERE af_ops_records.data->>'status' = 'RESOLVED'"""),
                {"i": exc_id, "r": rid, "d": json.dumps(exc), "u": p.user_id})
            await notify_event(conn, rid, "CANCELLATION_REQUESTED", p.user_id)

    booking_id = ctx.booking_id
    if new_status == "ALLOCATED" and new_status != old_status and not (new.get("allocation") or {}).get("driverId"):
        raise bad(422, {"code": "ALLOCATION_INCOMPLETE",
                        "message": "A booking can only be allocated together with an ambulance and its driver"})
    if new_status != old_status:
        booking_id = await _apply_status(conn, rid, old["reference"], old_status, new_status, p, new)
    if "quote" in changed and new.get("quote"):
        qid = await _write_quote(conn, rid, new["quote"], old.get("quote"), new, p)
        if new["quote"].get("status") == "ACCEPTED":
            booking_id = booking_id or await _ensure_booking(conn, rid, old["reference"])
            await conn.execute(text("UPDATE af_bookings SET accepted_quotation_id = :q WHERE id = :b"),
                               {"q": qid, "b": booking_id})
    if "allocation" in changed and new.get("allocation"):
        a_old, a_new = old.get("allocation") or {}, new["allocation"]
        if booking_id is None:
            raise bad(409, "The customer has not accepted a quote yet")
        moved = (a_new.get("vehicleId"), a_new.get("driverId")) != (a_old.get("vehicleId"), a_old.get("driverId"))
        if moved or (p.role in OPS_ROLES and a_old.get("driverResponse") == "DECLINED"):
            await _write_allocation(conn, booking_id, a_new, p, old["reference"])
        elif a_new.get("crewName") != a_old.get("crewName"):
            await conn.execute(text("""UPDATE af_trip_assignments SET crew_name = :c WHERE booking_id = :b
                AND released_at IS NULL"""), {"c": a_new.get("crewName"), "b": booking_id})
        if a_new.get("driverResponse") != a_old.get("driverResponse") and a_new.get("driverResponse"):
            await _driver_response(conn, ctx, booking_id, a_new["driverResponse"], p, (event or {}).get("note"))
    if "trip" in changed and new.get("trip") and booking_id:
        await _write_trip(conn, booking_id, new["trip"], old.get("trip"), p)

    if new_status != old_status:
        await _add_event(conn, rid, p, (event or {}).get("type") or "STATUS_CHANGED", note=(event or {}).get("note"),
                         from_s=old_status, to_s=new_status)
    elif event and event.get("type"):
        await _add_event(conn, rid, p, event["type"], note=event.get("note"))
    await conn.execute(text("UPDATE af_service_requests SET revision = revision + 1, updated_at = now() WHERE id = :r"),
                       {"r": rid})
    await _audit(conn, p, rid, "BOOKING_UPDATED", {"status": old_status, "revision": locked.revision},
                 {"status": new_status, "changed": sorted(changed)})
    await notify_booking(conn, rid)
