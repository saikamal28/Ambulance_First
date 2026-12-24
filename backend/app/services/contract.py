"""af.booking/v1 rules shared by the booking service: status mapping, who may change what, privacy views.

Source of truth for the contract: shared/contracts/booking.schema.json in the frontend repo.
"""
from copy import deepcopy

from ..roles import ADMIN_ROLES, OPS_ROLES, Role

TERMINAL = {"COMPLETED", "CANCELLED", "CARE_COMPLETED"}

# workflow_status -> (af_service_requests.request_status, af_bookings.booking_status or None)
# None for request_status means "leave unchanged" (ESCALATED is a flag-like state).
STATUS_MAP: dict[str, tuple[str | None, str | None]] = {
    "NEW": ("submitted", None),
    "CUSTOMER_CARE_CONTACT_PENDING": ("submitted", None),
    "CUSTOMER_CARE_CONTACTED": ("submitted", None),
    "VERIFICATION_PENDING": ("reviewing", None),
    "READY_FOR_QUOTE": ("reviewing", None),
    "QUOTE_DRAFT": ("reviewing", None),
    "QUOTE_SENT": ("quoted", None),
    "CUSTOMER_ACCEPTED": ("confirmed", "confirmed"),
    "CUSTOMER_REJECTED": ("reviewing", None),
    "EXPIRED": ("reviewing", None),
    "ALLOCATION_PENDING": ("confirmed", "awaiting_assignment"),
    "ALLOCATED": ("assigned", "assigned"),
    "DRIVER_ASSIGNED": ("assigned", "assigned"),
    "EN_ROUTE_PICKUP": ("in_progress", "in_progress"),
    "PATIENT_ON_BOARD": ("in_progress", "in_progress"),
    "ARRIVED_DESTINATION": ("in_progress", "in_progress"),
    "COMPLETED": ("completed", "completed"),
    "CANCELLED": ("cancelled", "cancelled"),
    "ESCALATED": (None, None),
    "CARE_COORDINATION_PENDING": ("submitted", None),
    "CARE_OFFERED": ("submitted", None),
    "CARE_SCHEDULED": ("assigned", "assigned"),
    "CARE_VISIT_IN_PROGRESS": ("in_progress", "in_progress"),
    "CARE_COMPLETED": ("completed", "completed"),
    "CARE_EXCEPTION": ("reviewing", None),
}
ALL_STATUSES = set(STATUS_MAP)
# An af_bookings row exists from these statuses on.
BOOKED = {s for s, (_, b) in STATUS_MAP.items() if b is not None}

TRIP_STAGE_TO_DB = {
    "DISPATCHED": "assigned",
    "EN_ROUTE_PICKUP": "driver_en_route",
    "AT_PICKUP": "arrived_at_pickup",
    "PATIENT_ON_BOARD": "patient_onboard",
    "IN_TRANSIT": "in_progress",
    "ARRIVED_DESTINATION": "arrived_at_destination",
    "HANDOVER_COMPLETE": "completed",
}
TRIP_DB_TO_STAGE = {v: k for k, v in TRIP_STAGE_TO_DB.items()} | {"cancelled": "HANDOVER_COMPLETE"}
# af_trips timestamp column written when a stage is reached
TRIP_STAGE_TIME = {
    "driver_en_route": "started_at",
    "arrived_at_pickup": "arrived_at_pickup_at",
    "patient_onboard": "patient_onboard_at",
    "arrived_at_destination": "arrived_at_destination_at",
    "completed": "completed_at",
    "cancelled": "cancelled_at",
}

QUOTE_TO_DB = {"DRAFT": "pending", "SENT": "submitted", "ACCEPTED": "accepted", "REJECTED": "rejected",
               "EXPIRED": "expired", "WITHDRAWN": "withdrawn", "SUPERSEDED": "superseded"}
QUOTE_FROM_DB = {v: k for k, v in QUOTE_TO_DB.items()}

TRANSPORT_TYPES = {"ROAD", "AIR", "TRAIN", "PEDIATRIC", "MORTUARY"}

# ---- who may set which status -------------------------------------------------------------
INTAKE = {"NEW", "CUSTOMER_CARE_CONTACT_PENDING", "CUSTOMER_CARE_CONTACTED", "VERIFICATION_PENDING",
          "READY_FOR_QUOTE", "QUOTE_DRAFT", "CARE_OFFERED", "CARE_COORDINATION_PENDING", "CUSTOMER_REJECTED"}
OPS_TARGETS = {"NEW", "CUSTOMER_CARE_CONTACT_PENDING", "CUSTOMER_CARE_CONTACTED", "VERIFICATION_PENDING",
               "READY_FOR_QUOTE", "QUOTE_DRAFT", "QUOTE_SENT", "EXPIRED", "ALLOCATION_PENDING", "CANCELLED",
               "ESCALATED",
               # recorded from a phone call (permission RECORD_PHONE_DECISION in the Ops app)
               "CUSTOMER_ACCEPTED", "CUSTOMER_REJECTED"}
SUPERVISOR_ONLY_TARGETS: set[str] = set()  # Harsha, 15 Dec 2026: operators allocate too
OPS_TARGETS = OPS_TARGETS | {"ALLOCATED"}
CUSTOMER_TARGETS = {"CUSTOMER_ACCEPTED", "CUSTOMER_REJECTED"}
DRIVER_TARGETS = {"DRIVER_ASSIGNED", "EN_ROUTE_PICKUP", "PATIENT_ON_BOARD", "ARRIVED_DESTINATION", "COMPLETED",
                  "ALLOCATION_PENDING"}  # ALLOCATION_PENDING = the driver declined
DRIVER_ACTIVE = {"ALLOCATED", "DRIVER_ASSIGNED", "EN_ROUTE_PICKUP", "PATIENT_ON_BOARD", "ARRIVED_DESTINATION"}
TRIP_ORDER = ["ALLOCATED", "DRIVER_ASSIGNED", "EN_ROUTE_PICKUP", "PATIENT_ON_BOARD", "ARRIVED_DESTINATION", "COMPLETED"]
# The booking status that goes with each trip stage, and the first stage of each status.
STATUS_FOR_STAGE = {
    "DISPATCHED": "DRIVER_ASSIGNED", "EN_ROUTE_PICKUP": "EN_ROUTE_PICKUP", "AT_PICKUP": "EN_ROUTE_PICKUP",
    "PATIENT_ON_BOARD": "PATIENT_ON_BOARD", "IN_TRANSIT": "PATIENT_ON_BOARD",
    "ARRIVED_DESTINATION": "ARRIVED_DESTINATION", "HANDOVER_COMPLETE": "COMPLETED",
}
STAGE_FOR_STATUS = {
    "DRIVER_ASSIGNED": "DISPATCHED", "EN_ROUTE_PICKUP": "EN_ROUTE_PICKUP", "PATIENT_ON_BOARD": "PATIENT_ON_BOARD",
    "ARRIVED_DESTINATION": "ARRIVED_DESTINATION", "COMPLETED": "HANDOVER_COMPLETE",
}
PROVIDER_TARGETS = {"CARE_SCHEDULED", "CARE_VISIT_IN_PROGRESS", "CARE_COMPLETED", "CARE_EXCEPTION"}


# Once the customer has accepted, Operations can move a transport booking on or stop it, but not back into intake:
# that would leave a driver on a trip that no longer exists. Sending the quote again has its own refusal (_check_quote).
AGREED = {"CUSTOMER_ACCEPTED", "ALLOCATION_PENDING"} | DRIVER_ACTIVE
AFTER_AGREED = {"ALLOCATION_PENDING", "ALLOCATED", "CANCELLED", "ESCALATED", "QUOTE_DRAFT", "QUOTE_SENT"}


def status_change_error(role: Role, current: str, target: str) -> str | None:
    """None if `role` may move a booking from `current` to `target`, else the reason."""
    if target not in ALL_STATUSES:
        return f"Unknown status {target}"
    if current in TERMINAL:
        return f"Booking is already {current}"
    if role in OPS_ROLES:
        if current in AGREED and target in OPS_TARGETS and target not in AFTER_AGREED:
            return f"A booking that is {current} cannot go back to {target}. Reassign the ambulance or cancel the booking."
        if target in OPS_TARGETS or (target in SUPERVISOR_ONLY_TARGETS and role is Role.SUPERVISOR):
            return None
        if target in SUPERVISOR_ONLY_TARGETS:
            return "Only a supervisor can allocate an ambulance"
        return f"Operations cannot set {target}; it belongs to another app"
    if role is Role.CUSTOMER:
        if target in CUSTOMER_TARGETS and current == "QUOTE_SENT":
            return None
        return f"Customer cannot move a booking from {current} to {target}"
    if role is Role.DRIVER:
        # An escalated booking stays with its driver, who must still be able to finish the trip.
        if target in DRIVER_TARGETS and (current in DRIVER_ACTIVE or current == "ESCALATED"):
            if current in TRIP_ORDER and target in TRIP_ORDER and TRIP_ORDER.index(target) < TRIP_ORDER.index(current):
                return f"The trip is already {current}"
            if target == "ALLOCATION_PENDING" and current != "ALLOCATED":
                return "A trip that has started cannot be declined"
            return None
        return f"Driver cannot move a booking from {current} to {target}"
    if role is Role.PROVIDER:
        if target in PROVIDER_TARGETS and current.startswith("CARE_"):
            return None
        return f"Provider cannot move a booking from {current} to {target}"
    return "Your role cannot change bookings"


# ---- who may change which fields ----------------------------------------------------------
# Paths are "section" or "section.field". "*" matches every field of a section.
SERVER_OWNED = {"id", "reference", "revision", "createdAt", "updatedAt", "events", "serviceLine", "customer",
                "trip.lastLocation", "trip.milestones", "allocation.id", "allocation.allocatedAt",
                "allocation.allocatedBy", "quote.id", "status", "review", "route"}
INTAKE_FIELDS = {"patient.*", "pickup.*", "destination.*", "support.*", "scheduledAt", "caller.*", "isUrgent",
                 "priority", "requestedTier", "serviceType", "care.*"}
QUOTE_DECISION = {"quote.decision", "quote.decisionAt", "quote.rejectionReason", "quote.status"}
DRIVER_RESPONSE = {"allocation.driverResponse", "allocation.driverResponseAt"}
PROVIDER_RESPONSE = {"care.providerResponse", "care.providerResponseAt", "care.providerDeclineReason",
                     "care.providerId", "care.providerName", "care.visitDate", "care.visitSlot",
                     "care.customerVisibleSummary", "care.fee"}


def allowed_paths(role: Role, status: str) -> set[str]:
    if role in OPS_ROLES:
        paths = INTAKE_FIELDS | {"quote.*", "confirmedTier", "intakeSource", "cancellationReason", "trip.etaMinutes",
                                 "care.consent"}
        paths |= {"allocation.*"}  # operators and supervisors both allocate
        return paths - {"care.*"} | {"care.visitDate", "care.visitSlot", "care.consent"}
    if role is Role.CUSTOMER:
        paths = QUOTE_DECISION | {"cancellationReason", "care.consent"}
        if status not in TERMINAL:
            paths |= {"pickup.landmark"}  # a gate or landmark note for the crew, also during the trip
        if status in INTAKE:
            paths |= INTAKE_FIELDS
        return paths
    if role is Role.DRIVER:
        return DRIVER_RESPONSE | {"trip.*"}
    if role is Role.PROVIDER:
        return set(PROVIDER_RESPONSE)
    return set()


def _matches(path: str, allowed: set[str]) -> bool:
    if path in allowed:
        return True
    section = path.split(".", 1)[0]
    return f"{section}.*" in allowed or section in allowed


def changed_paths(old: dict, new: dict) -> list[str]:
    """Top-level keys, or section.field for object-valued sections, whose value differs."""
    out = []
    for key in sorted(set(old) | set(new)):
        a, b = old.get(key), new.get(key)
        if a == b:
            continue
        if isinstance(a, dict) or isinstance(b, dict):
            a, b = a or {}, b or {}
            for sub in sorted(set(a) | set(b)):
                if a.get(sub) != b.get(sub):
                    out.append(f"{key}.{sub}")
        else:
            out.append(key)
    return out


# Fields a role may never change even inside a section it otherwise owns.
DENIED = {
    Role.CUSTOMER: {"care.providerResponse", "care.providerResponseAt", "care.providerDeclineReason", "care.fee",
                    "care.customerVisibleSummary"},
    Role.OPERATOR: {"care.providerResponse", "care.providerResponseAt", "care.providerDeclineReason"} | DRIVER_RESPONSE,
    Role.SUPERVISOR: {"care.providerResponse", "care.providerResponseAt", "care.providerDeclineReason"} | DRIVER_RESPONSE,
}


def forbidden_changes(role: Role, status: str, old: dict, new: dict) -> list[str]:
    allowed = allowed_paths(role, status)
    denied = DENIED.get(role, set())
    return [p for p in changed_paths(old, new)
            if p not in SERVER_OWNED and p.split(".", 1)[0] not in SERVER_OWNED
            and (p in denied or not _matches(p, allowed))]


def merge(base: dict, patch: dict) -> dict:
    """Shallow-per-section merge: object sections merge field by field, a null value removes a field."""
    out = deepcopy(base)
    for k, v in patch.items():
        if isinstance(v, dict) and isinstance(out.get(k), dict):
            for sk, sv in v.items():
                if sv is None:
                    out[k].pop(sk, None)
                else:
                    out[k][sk] = sv
        elif v is None:
            out.pop(k, None)
        else:
            out[k] = deepcopy(v)
    return out


# ---- privacy views ------------------------------------------------------------------------
HIDDEN = "(hidden)"


def project_for(role: Role, booking: dict, *, provider_accepted: bool = False) -> dict:
    """What each role may see (FIELD_MAPPING.md, section 3)."""
    if role in OPS_ROLES or role is Role.CUSTOMER:
        return booking
    b = deepcopy(booking)
    pat = b.get("patient") or {}
    if role is Role.DRIVER:
        if (b.get("review") or {}).get("hidden"):
            b.pop("review")
        # The crew needs the clinical picture, not who the patient is.
        clinical = ("mobility", "conditionSummary", "consciousState", "breathingDifficulty")
        b["patient"] = {"name": HIDDEN, "age": pat.get("age", 0), "gender": pat.get("gender", "Other"),
                        **{k: pat[k] for k in clinical if k in pat}}
        b["customer"] = {"name": (b.get("customer") or {}).get("name", HIDDEN), "phone": ""}
        b.pop("quote", None)
        return b
    if role is Role.PROVIDER:
        b.pop("review", None)
        b.pop("quote", None)
        b.pop("allocation", None)
        b.pop("trip", None)
        if not provider_accepted:
            b["patient"] = {"name": HIDDEN, "age": pat.get("age", 0), "gender": pat.get("gender", "Other")}
            b["customer"] = {"name": HIDDEN, "phone": ""}
            b.pop("caller", None)
            for side in ("pickup", "destination"):
                if side in b:
                    loc = b[side]
                    b[side] = {"address": loc.get("landmark") or loc.get("city", ""), "city": loc.get("city", "")}
        return b
    if role in ADMIN_ROLES:
        b["patient"] = {"name": HIDDEN, "age": pat.get("age", 0), "gender": pat.get("gender", "Other")}
        b["customer"] = {"name": HIDDEN, "phone": ""}
        b.pop("caller", None)
        for side in ("pickup", "destination"):
            if side in b:
                b[side] = {"address": "", "city": b[side].get("city", "")}
        if "allocation" in b:
            b["allocation"].pop("driverPhone", None)
        return b
    return {}
