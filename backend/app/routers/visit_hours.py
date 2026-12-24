"""Home visit hours and the customer's list of doctors and nurses who can visit.

A doctor or nurse sets their weekly home-visit hours in the Provider app (Profile > Home visit hours). The customer
app's Home Services booking lists a clinician on a date when all of these hold:
  - af_healthcare_professionals.verification_status = 'verified' (Admin > Verification approval),
  - availability_status is not 'unavailable',
  - they have a Provider app login (user_id) so they can accept the visit,
  - their visit hours cover that weekday (future times only for today).
Hours are kept in af_ops_records (kind PROVIDER_PROFILE, id visit-hours:<professional id>): no schema change.
"""
import json
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncConnection

from ..services import microcache
from ..db import get_conn
from ..deps import require_roles
from ..principal import Principal
from ..roles import Role
from ..services import fares
from ..services.bookings import slot_key

router = APIRouter(prefix="/api/v1", tags=["visit hours"])
providers = require_roles(Role.PROVIDER)
IST = ZoneInfo("Asia/Kolkata")
DAYS = ("mon", "tue", "wed", "thu", "fri", "sat", "sun")


def _key(hid) -> str:
    return f"visit-hours:{hid}"


def _minutes(hhmm: str) -> int:
    h, m = hhmm.split(":")
    return int(h) * 60 + int(m)


class Window(BaseModel):
    start: str = Field(pattern=r"^([01]\d|2[0-3]):[0-5]\d$")
    end: str = Field(pattern=r"^([01]\d|2[0-3]):[0-5]\d$|^24:00$")


class VisitHoursIn(BaseModel):
    slotMinutes: int = Field(default=60, ge=15, le=240)
    feeRupees: int | None = Field(default=None, ge=0, le=100000)  # fare for the first hour of a visit
    extraHourRupees: int | None = Field(default=None, ge=0, le=100000)  # each hour after the first
    days: dict[str, list[Window]] = {}

    @field_validator("days")
    @classmethod
    def _days(cls, v: dict) -> dict:
        for day, windows in v.items():
            if day not in DAYS:
                raise ValueError(f"Unknown day {day}: use {', '.join(DAYS)}")
            for w in windows:
                if _minutes(w.end) <= _minutes(w.start):
                    raise ValueError(f"{day}: the end time must be after the start time")
        return v


async def _my_professional(conn: AsyncConnection, p: Principal):
    row = (await conn.execute(text("""SELECT id, full_name, professional_type, verification_status, availability_status
        FROM af_healthcare_professionals WHERE user_id = :u ORDER BY created_at LIMIT 1"""), {"u": p.user_id})).first()
    if row is None:
        raise HTTPException(404, "Home visit hours are for registered Home Care providers. This account is not one.")
    return row


async def _hours(conn: AsyncConnection, hid) -> dict | None:
    data = (await conn.execute(text("SELECT data FROM af_ops_records WHERE kind = 'PROVIDER_PROFILE' AND record_id = :i"),
                               {"i": _key(hid)})).scalar()
    return dict(data) if data else None


def _status(row, hours: dict | None = None) -> dict:
    has_fare = fares.fares_of(hours)[0] is not None
    listed = row.verification_status == "verified" and row.availability_status != "unavailable" and has_fare
    why = None
    if not has_fare and row.verification_status == "verified":
        why = "Set your fare for the first hour of a visit: customers see it before they book you."
    elif row.verification_status != "verified":
        why = "Customers will see you once Ambulance First approves your verification."
    elif row.availability_status == "unavailable":
        why = "You are marked unavailable. Ask the Operations desk to change it."
    return {"verification": row.verification_status, "availability": row.availability_status,
            "visibleToCustomers": listed, "reason": why}


@router.get("/providers/me/visit-hours")
async def my_visit_hours(p: Principal = Depends(providers), conn: AsyncConnection = Depends(get_conn, scope="function")):
    row = await _my_professional(conn, p)
    h = await _hours(conn, row.id) or {"slotMinutes": 60, "days": {}}
    first, extra = fares.fares_of(h)
    return h | {"feeRupees": first, "extraHourRupees": extra, "group": fares.GROUP_OF_TYPE.get(row.professional_type)} \
        | _status(row, h)


@router.put("/providers/me/visit-hours")
async def set_visit_hours(body: VisitHoursIn, p: Principal = Depends(providers), conn: AsyncConnection = Depends(get_conn, scope="function")):
    row = await _my_professional(conn, p)
    before = await _hours(conn, row.id) or {}
    data = before | {"slotMinutes": body.slotMinutes,
                     "days": {d: [w.model_dump() for w in body.days.get(d, [])] for d in DAYS if body.days.get(d)}}
    # A fare left out keeps the one already set (by the admin or on the upload page).
    if body.feeRupees is not None:
        data["feeRupees"] = body.feeRupees
    if body.extraHourRupees is not None:
        data["extraHourRupees"] = body.extraHourRupees
    await conn.execute(text("""INSERT INTO af_ops_records (kind, record_id, data, updated_by)
        VALUES ('PROVIDER_PROFILE', :i, CAST(:d AS jsonb), :u)
        ON CONFLICT (kind, record_id) DO UPDATE SET data = EXCLUDED.data, updated_by = EXCLUDED.updated_by,
            updated_at = now()"""), {"i": _key(row.id), "d": json.dumps(data), "u": p.user_id})
    if row.availability_status == "unavailable" and data["days"]:
        # Setting hours means "I take home visits": not the 'unavailable' a new registration starts with.
        await conn.execute(text("UPDATE af_healthcare_professionals SET availability_status = 'available', "
                                "updated_at = now() WHERE id = :h"), {"h": row.id})
    await conn.commit()
    row = await _my_professional(conn, p)
    first, extra = fares.fares_of(data)
    return data | {"feeRupees": first, "extraHourRupees": extra} | _status(row, data)


def _slots(hours: dict, now: datetime) -> dict[str, list[str]]:
    """Next 7 days (IST) -> ['09:00 AM', ...] from the weekly hours; past times today are left out."""
    step = int(hours.get("slotMinutes") or 60)
    out: dict[str, list[str]] = {}
    for i in range(7):
        day = (now + timedelta(days=i)).date()
        slots = []
        for w in (hours.get("days") or {}).get(DAYS[day.weekday()], []):
            t, end = _minutes(w["start"]), _minutes(w["end"])
            while t + step <= end:
                if i > 0 or t > now.hour * 60 + now.minute + 30:   # today: at least 30 minutes ahead
                    h, m = divmod(t, 60)
                    slots.append(f"{(h % 12) or 12:02d}:{m:02d} {'AM' if h < 12 else 'PM'}")
                t += step
        if slots:
            out[day.isoformat()] = slots
    return out


@router.get("/public/home-clinicians")
async def home_clinicians():
    """Cached for 3 s (same answer for everyone). A slot taken in those 3 s is still refused by the booking API."""
    return await microcache.cached("home-clinicians", 3, _home_clinicians)


async def _home_clinicians(conn: AsyncConnection):
    """Verified Home Care providers of all six types (doctor, nurse, lab, attendant/caregiver, dietitian, equipment and
    medicine delivery) with visit hours and a fare, for the customer's Home Care booking, cheapest first. Public (a
    guest picks before creating an account): names, qualifications, city, fares and free times only, no contact
    details. Someone without a first-hour fare is not listed: the customer must see the price."""
    rows = (await conn.execute(text("""
        SELECT h.id, h.full_name, h.professional_type, h.qualification, h.specialization, h.years_of_experience,
               pr.id AS provider_uuid, pr.provider_code, pr.city, o.data AS hours
        FROM af_healthcare_professionals h
        JOIN af_providers pr ON pr.id = h.provider_id
        JOIN af_ops_records o ON o.kind = 'PROVIDER_PROFILE' AND o.record_id = 'visit-hours:' || h.id::text
        WHERE h.verification_status = 'verified' AND h.availability_status <> 'unavailable' AND h.user_id IS NOT NULL
        ORDER BY h.full_name"""))).mappings().all()
    now = datetime.now(IST)
    # Slots already booked with a clinician are not offered again (the booking API refuses them too).
    booked: dict[str, set[tuple[str, str]]] = {}
    for b in (await conn.execute(text("""
        SELECT cr.selected_professional_id AS hp, cr.visit_date, cr.visit_slot
        FROM af_care_requests cr JOIN af_service_requests sr ON sr.id = cr.request_id
        WHERE cr.selected_professional_id IS NOT NULL AND cr.visit_date >= CURRENT_DATE - 1
          AND cr.provider_response <> 'DECLINED'
          AND sr.workflow_status NOT IN ('CANCELLED', 'CARE_COMPLETED', 'COMPLETED', 'CUSTOMER_REJECTED', 'EXPIRED')"""))):
        booked.setdefault(str(b.hp), set()).add((b.visit_date.isoformat(), slot_key(b.visit_slot)))
    out = []
    for r in rows:
        slots = _slots(dict(r["hours"] or {}), now)
        taken = booked.get(str(r["id"]), set())
        if taken:
            slots = {d: [s for s in v if (d, slot_key(s)) not in taken] for d, v in slots.items()}
            slots = {d: v for d, v in slots.items() if v}
        if not slots:
            continue
        first, extra = fares.fares_of(r["hours"])
        if first is None:
            continue
        out.append({"id": str(r["id"]), "name": r["full_name"], "type": r["professional_type"],
                    "group": fares.GROUP_OF_TYPE.get(r["professional_type"], "attendant"),
                    "firstHourRupees": first, "extraHourRupees": extra,
                    "qualification": r["qualification"], "specialization": r["specialization"],
                    "yearsOfExperience": r["years_of_experience"],
                    "providerId": r["provider_code"] or str(r["provider_uuid"]), "city": r["city"],
                    "slotMinutes": int((r["hours"] or {}).get("slotMinutes") or 60),
                    "feeRupees": first, "slots": slots})
    out.sort(key=lambda c: (c["firstHourRupees"], c["extraHourRupees"] or 0, c["name"]))
    return {"clinicians": out}
