"""Provider actions on a home-care or rehabilitation visit after it is scheduled.

- Reschedule: the provider proposes a new time; the visit only moves when the customer accepts it.
  The proposal and the answer live in the booking timeline (af_audit_logs, events CARE_RESCHEDULE_PROPOSED,
  CARE_RESCHEDULED, CARE_RESCHEDULE_DECLINED), so no new table is needed.
- Cancel: a doctor may cancel a home-care visit up to 2 hours before it starts (India time). The booking goes to
  CARE_EXCEPTION and an exception opens in the Operations queue so they can find a replacement.
  Inside 2 hours the server refuses and the doctor must call the Operations desk.
- Team: who is registered under the provider (af_provider_members and af_healthcare_professionals).
"""
import json
import re
from datetime import UTC, date, datetime, timedelta, timezone
from uuid import UUID
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncConnection

from ..db import get_conn
from ..deps import require_roles
from ..principal import Principal
from ..roles import Role
from ..services import bookings as svc

router = APIRouter(prefix="/api/v1", tags=["provider actions"])
providers = require_roles(Role.PROVIDER)
customers = require_roles(Role.CUSTOMER)

try:
    IST = ZoneInfo("Asia/Kolkata")
except Exception:  # no time zone database (Windows without the tzdata package): India has no daylight saving
    IST = timezone(timedelta(hours=5, minutes=30), "IST")
CANCEL_CUTOFF = timedelta(hours=2)
_MONTHS = {m: i + 1 for i, m in enumerate(["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"])}
_TIME = re.compile(r"(\d{1,2})(?::(\d{2}))?\s*([AaPp][Mm])?")
_DAY_MONTH = re.compile(r"\b(\d{1,2})\s+([A-Za-z]{3})[a-z]*\b")


def visit_start(visit_date: date | None, slot: str | None, scheduled_for: datetime | None,
                today: date | None = None) -> datetime | None:
    """When the visit starts, from the care row (date + slot such as 'Tue 15 Dec · 10:00 AM – 11:00 AM IST')."""
    today = today or datetime.now(IST).date()
    d = visit_date
    if d is None and slot:
        m = _DAY_MONTH.search(slot)
        if m and m.group(2).lower() in _MONTHS:
            d = date(today.year, _MONTHS[m.group(2).lower()], int(m.group(1)))
            if d < today - timedelta(days=180):
                d = d.replace(year=today.year + 1)
    t = None
    if slot:
        tail = slot.split("·", 1)[1] if "·" in slot else _DAY_MONTH.sub("", slot)
        for m in _TIME.finditer(tail):
            if not (m.group(2) or m.group(3)):
                continue  # a bare number is not a time
            h, mi = int(m.group(1)), int(m.group(2) or 0)
            ap = (m.group(3) or "").lower()
            if ap == "pm" and h < 12:
                h += 12
            elif ap == "am" and h == 12:
                h = 0
            if 0 <= h < 24 and 0 <= mi < 60:
                t = (h, mi)
            break
    if d is not None and t is not None:
        return datetime(d.year, d.month, d.day, t[0], t[1], tzinfo=IST)
    if scheduled_for is not None:
        return scheduled_for
    if d is not None:  # a date without a time: the visit day starts at 08:00
        return datetime(d.year, d.month, d.day, 8, 0, tzinfo=IST)
    return None


async def _care(conn: AsyncConnection, rid: UUID) -> dict:
    row = (await conn.execute(text("""
        SELECT sr.id, sr.request_number, sr.workflow_status, sr.customer_id, sr.scheduled_for,
               cr.category, cr.selected_provider_id, cr.selected_professional_id, cr.provider_response, cr.visit_date, cr.visit_slot
        FROM af_service_requests sr JOIN af_care_requests cr ON cr.request_id = sr.id WHERE sr.id = :r"""),
        {"r": rid})).mappings().first()
    if row is None:
        raise HTTPException(404, "Care booking not found")
    return dict(row)


def _own(c: dict, p: Principal) -> None:
    if c["selected_provider_id"] != p.provider_id or c["provider_response"] != "ACCEPTED":
        raise HTTPException(403, "Only the provider who accepted this visit can change it")


async def _bump(conn: AsyncConnection, rid: UUID) -> None:
    await conn.execute(text("UPDATE af_service_requests SET revision = revision + 1, updated_at = now() WHERE id = :r"),
                       {"r": rid})
    await svc.notify_booking(conn, rid)


async def _open_proposal(conn: AsyncConnection, rid: UUID) -> dict | None:
    """The latest reschedule proposal, unless the customer already answered it."""
    row = (await conn.execute(text("""
        SELECT id, action_type, new_data, created_at FROM af_audit_logs
        WHERE entity_type = 'booking_timeline' AND request_id = :r
          AND action_type IN ('CARE_RESCHEDULE_PROPOSED', 'CARE_RESCHEDULED', 'CARE_RESCHEDULE_DECLINED')
        ORDER BY created_at DESC, id DESC LIMIT 1"""), {"r": rid})).mappings().first()
    if row is None or row["action_type"] != "CARE_RESCHEDULE_PROPOSED":
        return None
    data = (row["new_data"] or {}).get("data") or {}
    return {**data, "proposedAt": svc.iso(row["created_at"])}


class RescheduleIn(BaseModel):
    visitSlot: str = Field(min_length=3, max_length=40)
    visitDate: date | None = None
    reason: str | None = Field(default=None, max_length=300)


class RescheduleAnswer(BaseModel):
    accept: bool


@router.post("/bookings/{rid}/reschedule")
async def propose_reschedule(rid: UUID, body: RescheduleIn, p: Principal = Depends(providers),
                             conn: AsyncConnection = Depends(get_conn, scope="function")):
    """The provider proposes a new visit time. The customer must accept it before the visit moves."""
    c = await _care(conn, rid)
    _own(c, p)
    if c["workflow_status"] != "CARE_SCHEDULED":
        raise HTTPException(409, "Only a scheduled visit can be moved")
    start = visit_start(body.visitDate, body.visitSlot, None)
    if start is not None and start < datetime.now(UTC):
        raise HTTPException(422, "The new time is in the past")
    if c["selected_professional_id"]:
        # The chosen doctor or nurse must be free at the new time (same check as a new booking).
        await svc.check_clinician_free(conn, rid, c["selected_professional_id"], body.visitDate or c["visit_date"], body.visitSlot)
    proposal = svc.drop_none({"visitSlot": body.visitSlot, "visitDate": body.visitDate.isoformat() if body.visitDate else None,
                              "previousSlot": c["visit_slot"], "reason": body.reason})
    await svc._add_event(conn, rid, p, "CARE_RESCHEDULE_PROPOSED", note=body.reason, data=proposal)
    await _bump(conn, rid)
    return {"bookingId": str(rid), "proposal": proposal}


@router.get("/bookings/{rid}/reschedule")
async def get_reschedule(rid: UUID, p: Principal = Depends(require_roles(Role.CUSTOMER, Role.PROVIDER)),
                         conn: AsyncConnection = Depends(get_conn, scope="function")):
    c = await _care(conn, rid)
    if (p.role is Role.CUSTOMER and c["customer_id"] != p.user_id) or (
            p.role is Role.PROVIDER and c["selected_provider_id"] != p.provider_id):
        raise HTTPException(404, "Care booking not found")
    return {"bookingId": str(rid), "proposal": await _open_proposal(conn, rid)}


@router.post("/bookings/{rid}/reschedule/answer")
async def answer_reschedule(rid: UUID, body: RescheduleAnswer, p: Principal = Depends(customers),
                            conn: AsyncConnection = Depends(get_conn, scope="function")):
    """The customer accepts or declines the provider's proposed time."""
    c = await _care(conn, rid)
    if c["customer_id"] != p.user_id:
        raise HTTPException(404, "Care booking not found")
    proposal = await _open_proposal(conn, rid)
    if proposal is None:
        raise HTTPException(409, "There is no new time waiting for your answer")
    if body.accept:
        if c["selected_professional_id"]:
            # Someone may have booked that time since it was proposed: check again before moving the visit.
            new_day = date.fromisoformat(proposal["visitDate"]) if proposal.get("visitDate") else c["visit_date"]
            await svc.check_clinician_free(conn, rid, c["selected_professional_id"], new_day, proposal["visitSlot"])
        await conn.execute(text("""UPDATE af_care_requests SET visit_slot = :s, visit_date = COALESCE(:d, visit_date),
            updated_at = now() WHERE request_id = :r"""),
            {"s": proposal["visitSlot"], "d": date.fromisoformat(proposal["visitDate"]) if proposal.get("visitDate") else None,
             "r": rid})
        await svc._add_event(conn, rid, p, "CARE_RESCHEDULED", data=proposal)
    else:
        await svc._add_event(conn, rid, p, "CARE_RESCHEDULE_DECLINED", data=proposal)
    await _bump(conn, rid)
    return {"bookingId": str(rid), "accepted": body.accept,
            "visitSlot": proposal["visitSlot"] if body.accept else c["visit_slot"]}


class ProviderCancelIn(BaseModel):
    reason: str = Field(min_length=3, max_length=300)


@router.post("/bookings/{rid}/provider-cancel")
async def provider_cancel(rid: UUID, body: ProviderCancelIn, p: Principal = Depends(providers),
                          conn: AsyncConnection = Depends(get_conn, scope="function")):
    """A doctor cancels a home-care visit. Allowed until 2 hours before the start; then call Operations."""
    if p.provider_group != "doctor":
        raise HTTPException(403, "Only doctors can cancel a home-care visit in the app")
    c = await _care(conn, rid)
    _own(c, p)
    if c["category"] != "HOME_SERVICE":
        raise HTTPException(409, "Only home-care visits can be cancelled here")
    if c["workflow_status"] != "CARE_SCHEDULED":
        raise HTTPException(409, "This visit is not scheduled any more")
    start = visit_start(c["visit_date"], c["visit_slot"], c["scheduled_for"])
    if start is None:
        raise HTTPException(409, {"code": "VISIT_TIME_UNKNOWN",
                                  "message": "The visit time is not set. Call the Operations desk to cancel."})
    if start - datetime.now(UTC) < CANCEL_CUTOFF:
        raise HTTPException(409, {"code": "TOO_LATE_TO_CANCEL",
                                  "message": "The visit starts in less than 2 hours. Call the Operations desk to cancel.",
                                  "visitStart": svc.iso(start)})
    await conn.execute(text("""UPDATE af_care_requests SET provider_response = 'DECLINED', provider_response_at = now(),
        responded_by = :u, provider_decline_reason = :why, updated_at = now() WHERE request_id = :r"""),
        {"u": p.user_id, "why": body.reason, "r": rid})
    await svc._apply_status(conn, rid, c["request_number"], c["workflow_status"], "CARE_EXCEPTION", p, {})
    exc_id = f"SRV-PROVCANCEL-{rid}"
    exc = {"id": exc_id, "bookingId": str(rid), "bookingReference": c["request_number"] or "",
           "category": "PROVIDER_CANCELLATION", "severity": "HIGH", "status": "OPEN", "reason": body.reason,
           "owner": "Unassigned", "nextAllowedAction": "Offer the visit to another provider and tell the customer",
           "evidenceSummary": f"{p.provider_name or 'The provider'} cancelled in the app; visit was {c['visit_slot'] or ''}".strip(),
           "createdAt": svc.iso(datetime.now(UTC))}
    await conn.execute(text("""INSERT INTO af_ops_records (kind, record_id, request_id, data, created_by, updated_by)
        VALUES ('EXCEPTION', :i, :r, CAST(:d AS jsonb), :u, :u)
        ON CONFLICT (kind, record_id) DO UPDATE SET data = EXCLUDED.data, updated_by = EXCLUDED.updated_by, updated_at = now()"""),
        {"i": exc_id, "r": rid, "d": json.dumps(exc), "u": p.user_id})
    await conn.execute(text("SELECT pg_notify(:c, :p)"), {"c": svc.NOTIFY_CHANNEL, "p": json.dumps(
        {"t": "ops", "kinds": ["EXCEPTION"], "by": str(p.user_id)})})
    await svc._add_event(conn, rid, p, "PROVIDER_CANCELLED", from_s="CARE_SCHEDULED", to_s="CARE_EXCEPTION", note=body.reason)
    await _bump(conn, rid)
    return {"bookingId": str(rid), "status": "CARE_EXCEPTION", "exceptionId": exc_id}


@router.get("/providers/me/team")
async def my_team(p: Principal = Depends(providers), conn: AsyncConnection = Depends(get_conn, scope="function")):
    """Everyone registered under the signed-in user's provider, from the Admin team's records."""
    if p.provider_id is None:
        raise HTTPException(404, "This account is not linked to a provider")
    members = (await conn.execute(text("""
        SELECT u.id, u.full_name, u.email, u.phone, pm.member_role, pm.is_active,
               hp.professional_type, hp.qualification, hp.specialization, hp.verification_status, hp.availability_status
        FROM af_provider_members pm JOIN af_users u ON u.id = pm.user_id
        LEFT JOIN af_healthcare_professionals hp ON hp.user_id = pm.user_id AND hp.provider_id = pm.provider_id
        WHERE pm.provider_id = :p ORDER BY pm.is_active DESC, u.full_name"""), {"p": p.provider_id})).mappings().all()
    others = (await conn.execute(text("""
        SELECT hp.id, hp.full_name, hp.professional_type, hp.qualification, hp.specialization,
               hp.verification_status, hp.availability_status
        FROM af_healthcare_professionals hp
        WHERE hp.provider_id = :p AND (hp.user_id IS NULL OR NOT EXISTS (
            SELECT 1 FROM af_provider_members pm WHERE pm.provider_id = hp.provider_id AND pm.user_id = hp.user_id))
        ORDER BY hp.full_name"""), {"p": p.provider_id})).mappings().all()
    team = [svc.drop_none({"id": str(m["id"]), "name": m["full_name"], "email": m["email"], "phone": m["phone"],
                           "role": m["member_role"], "active": m["is_active"], "hasAppAccess": True,
                           "professionalType": m["professional_type"], "qualification": m["qualification"],
                           "specialization": m["specialization"], "verification": m["verification_status"],
                           "availability": m["availability_status"]}) for m in members]
    team += [svc.drop_none({"id": str(h["id"]), "name": h["full_name"], "role": "practitioner", "active": True,
                            "hasAppAccess": False, "professionalType": h["professional_type"],
                            "qualification": h["qualification"], "specialization": h["specialization"],
                            "verification": h["verification_status"], "availability": h["availability_status"]})
             for h in others]
    return {"providerId": str(p.provider_id), "providerName": p.provider_name, "members": team}
