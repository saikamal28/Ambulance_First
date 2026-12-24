"""Per-visit fares for the six Home Care provider types.

Every doctor, nurse, lab technician, caregiver/attendant, dietitian and equipment/medicine delivery person is paid
per visit: their first-hour fare, plus their extra-hour fare for each hour after the first. The fares are kept with
their home-visit hours (af_ops_records kind PROVIDER_PROFILE, id visit-hours:<professional id>, keys
feeRupees = first hour and extraHourRupees). They are set by the admin at registration, by the person on their
document upload page, or later in the Provider app (Profile > Home visit hours).
"""
import json

from sqlalchemy import text

# af_healthcare_professionals.professional_type -> customer app Home Care group (home_services_data.dart).
GROUP_OF_TYPE = {
    "doctor": "doctor",
    "nurse": "nurse",
    "physiotherapist": "nurse",
    "lab_technician": "lab",
    "caregiver": "attendant",
    "dietitian": "dietitian",
    "equipment_delivery": "equipment_delivery",
    "other": "attendant",
}
PROFESSIONAL_TYPES = tuple(GROUP_OF_TYPE)
# Verification subject types the dashboard uses for each professional type.
SUBJECT_TYPES = ("Doctor", "Nurse", "Lab Technician", "Caregiver", "Dietitian", "Equipment Delivery")

MAX_RUPEES = 100000


def extra_hour(first: int | None, extra: int | None) -> int | None:
    """Extra-hour fare; when not set, half the first-hour fare rounded to Rs 10."""
    if extra is not None:
        return int(extra)
    if first is None:
        return None
    return int(round(first / 20.0)) * 10


def visit_fare(first: int | None, extra: int | None, hours: int | None) -> int | None:
    if first is None:
        return None
    h = max(1, int(hours or 1))
    return int(first) + (h - 1) * (extra_hour(first, extra) or 0)


def fares_of(data: dict | None) -> tuple[int | None, int | None]:
    data = data or {}
    first = data.get("feeRupees")
    first = int(first) if isinstance(first, (int, float)) or (isinstance(first, str) and first.isdigit()) else None
    extra = data.get("extraHourRupees")
    extra = int(extra) if isinstance(extra, (int, float)) or (isinstance(extra, str) and extra.isdigit()) else None
    return first, extra_hour(first, extra) if first is not None else extra


def _key(hid) -> str:
    return f"visit-hours:{hid}"


async def profile(conn, hid) -> dict:
    data = (await conn.execute(text("SELECT data FROM af_ops_records WHERE kind = 'PROVIDER_PROFILE' AND record_id = :i"),
                               {"i": _key(hid)})).scalar()
    return dict(data) if data else {}


async def set_fares(conn, hid, first: int | None, extra: int | None, user_id=None) -> dict:
    """Merges the fares into the professional's visit-hours record (hours stay as they are)."""
    data = await profile(conn, hid)
    data.setdefault("slotMinutes", 60)
    data.setdefault("days", {})
    if first is not None:
        data["feeRupees"] = int(first)
    if extra is not None:
        data["extraHourRupees"] = int(extra)
    await conn.execute(text("""INSERT INTO af_ops_records (kind, record_id, data, updated_by)
        VALUES ('PROVIDER_PROFILE', :i, CAST(:d AS jsonb), :u)
        ON CONFLICT (kind, record_id) DO UPDATE SET data = EXCLUDED.data, updated_by = EXCLUDED.updated_by,
            updated_at = now()"""), {"i": _key(hid), "d": json.dumps(data), "u": user_id})
    return data
