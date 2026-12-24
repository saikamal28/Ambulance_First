"""In-app notifications (af_notifications), written in the same transaction as the booking event.

One row per recipient. Operations notices go to every active operator and supervisor. The person
who caused the event is never notified about their own action. A pg_notify tells open apps to refresh.
"""
import json
from uuid import UUID

from sqlalchemy import text

NOTIFY_CHANNEL = "af_events"

# (to_status or event type) -> list of (audience, type, title, message). {ref} is the booking reference.
_RULES: dict[str, list[tuple[str, str, str, str]]] = {
    "BOOKING_CREATED": [("ops", "NEW_REQUEST", "New request {ref}", "A new request is waiting for the first call.")],
    "QUOTE_SENT": [("customer", "QUOTE_READY", "Your quote is ready", "Open {ref} to accept or decline the quote.")],
    "QUOTE_REMINDER": [("customer", "QUOTE_REMINDER", "Your quote is waiting", "Open {ref} to accept or decline the quote before it expires.")],
    "PICKUP_NOTE": [("driver", "PICKUP_NOTE", "Pickup note for {ref}", "The customer added a gate or landmark note. Open the trip to read it."),
                    ("ops", "PICKUP_NOTE", "Pickup note on {ref}", "The customer added a gate or landmark note.")],
    "CUSTOMER_ACCEPTED": [("ops", "QUOTE_ACCEPTED", "Quote accepted on {ref}", "Allocate an ambulance.")],
    "CUSTOMER_REJECTED": [("ops", "QUOTE_REJECTED", "Quote declined on {ref}", "Call the customer about the quote.")],
    "ALLOCATED": [("driver", "TRIP_ASSIGNED", "New trip {ref}", "Accept or decline the assignment.")],
    "DRIVER_ASSIGNED": [("customer", "DRIVER_ASSIGNED", "Driver assigned", "Your ambulance for {ref} is confirmed.")],
    "EN_ROUTE_PICKUP": [("customer", "AMBULANCE_EN_ROUTE", "Ambulance on the way", "Track {ref} live in the app.")],
    "COMPLETED": [("customer", "TRIP_COMPLETED", "Trip completed", "Please rate your driver for {ref}."),
                  ("ops", "TRIP_COMPLETED", "Trip {ref} completed", "The trip has been closed by the driver.")],
    "CANCELLED": [("customer", "BOOKING_CANCELLED", "Booking cancelled", "{ref} has been cancelled."),
                  ("driver", "BOOKING_CANCELLED", "Trip cancelled", "{ref} has been cancelled.")],
    "ESCALATED": [("ops", "ESCALATED", "{ref} escalated", "A supervisor should review this booking.")],
    "CARE_OFFERED": [("provider", "CARE_OFFERED", "New care request {ref}", "Accept or decline the request.")],
    "CARE_SCHEDULED": [("customer", "CARE_SCHEDULED", "Visit scheduled", "Your care visit for {ref} is confirmed."),
                       ("ops", "CARE_SCHEDULED", "Care accepted on {ref}", "The provider accepted the request.")],
    "CARE_EXCEPTION": [("ops", "CARE_EXCEPTION", "Care issue on {ref}", "The provider could not take the request.")],
    "CANCELLATION_REQUESTED": [("ops", "CANCELLATION_REQUESTED", "Cancellation asked on {ref}",
                                "The customer asked to cancel. Call them and confirm.")],
    "DRIVER_DECLINED": [("ops", "DRIVER_DECLINED", "Driver declined {ref}", "Allocate another ambulance.")],
    "TRIP_REVIEWED": [("driver", "NEW_RATING", "New rating", "A customer rated a trip you drove.")],
    "CARE_RESCHEDULED": [("provider", "CARE_RESCHEDULED", "New visit time confirmed", "The customer accepted the new time for {ref}."),
                         ("ops", "CARE_RESCHEDULED", "Visit moved on {ref}", "The customer accepted a new visit time.")],
    "PROVIDER_CANCELLED": [("customer", "CARE_PROVIDER_CANCELLED", "Your provider cancelled",
                            "Operations is finding another provider for {ref}."),
                           ("ops", "PROVIDER_CANCELLED", "Provider cancelled {ref}", "Offer the visit to another provider.")],
    "CARE_RESCHEDULE_PROPOSED": [("customer", "CARE_RESCHEDULE_PROPOSED", "New visit time proposed",
                                  "Your provider asked to move the visit for {ref}. Open it to accept or decline.")],
    "CARE_RESCHEDULE_DECLINED": [("provider", "CARE_RESCHEDULE_DECLINED", "New time declined on {ref}",
                                  "The customer kept the original visit time.")],
    "PAYMENT_CONFIRMED": [("customer", "PAYMENT_RECEIVED", "Payment received", "Thank you. Your receipt for {ref} is ready."),
                          ("ops", "PAYMENT_RECEIVED", "Payment received on {ref}", "The customer has paid.")],
    "REHAB_CENTRE_ACCEPTED": [("ops", "REHAB_CENTRE_ACCEPTED", "Centre accepted {ref}",
                               "The rehabilitation centre accepted the transfer.")],
    "REHAB_CENTRE_DECLINED": [("ops", "REHAB_CENTRE_DECLINED", "Centre declined {ref}", "Find another rehabilitation centre.")],
    "REHAB_CUSTOMER_DECLINED": [("ops", "REHAB_CUSTOMER_DECLINED", "Customer declined rehab on {ref}", "Call the customer.")],
}


_ROLE_IDS: dict[str, int] = {}


async def _users_with_roles(conn, roles) -> list[UUID]:
    """Active users holding any of these roles. The role ids go into the SQL as plain numbers so the database can
    see that staff roles are rare and use the role index; joined by role code it read every customer's role row
    (lakhs of rows) on every new booking."""
    if not all(r in _ROLE_IDS for r in roles):
        _ROLE_IDS.update({r.role_code: int(r.id) for r in await conn.execute(text("SELECT id, role_code FROM af_roles"))})
    ids = sorted({_ROLE_IDS[r] for r in roles if r in _ROLE_IDS})
    if not ids:
        return []
    rows = await conn.execute(text(f"""SELECT DISTINCT u.id FROM af_user_roles ur JOIN af_users u ON u.id = ur.user_id
        WHERE ur.role_id IN ({", ".join(str(i) for i in ids)}) AND u.account_status = 'active'"""))
    return [r[0] for r in rows]


async def _recipients(conn, audience: str, rid: UUID) -> list[UUID]:
    if audience == "ops":
        return await _users_with_roles(conn, ("operator", "supervisor"))
    elif audience == "customer":
        q = "SELECT customer_id FROM af_service_requests WHERE id = :r"
    elif audience == "driver":
        q = """SELECT DISTINCT d.user_id FROM af_bookings b JOIN af_trip_assignments ta ON ta.booking_id = b.id
               JOIN af_drivers d ON d.id = ta.driver_id
               WHERE b.request_id = :r AND d.user_id IS NOT NULL
                 AND ta.assigned_at = (SELECT max(assigned_at) FROM af_trip_assignments WHERE booking_id = b.id)"""
    elif audience == "provider":
        q = """SELECT DISTINCT pm.user_id FROM af_care_requests cr JOIN af_provider_members pm
                 ON pm.provider_id = cr.selected_provider_id
               WHERE cr.request_id = :r AND pm.is_active"""
    else:
        return []
    return [row[0] for row in (await conn.execute(text(q), {"r": rid})).all() if row[0]]


async def staff_user_ids(conn, roles: tuple[str, ...] = ("operator", "supervisor")) -> list[UUID]:
    return await _users_with_roles(conn, roles)


async def notify_users(conn, user_ids, type_: str, title: str, message: str, *, entity_type: str | None = None,
                       entity_id: UUID | None = None, skip: UUID | None = None) -> list[UUID]:
    """One in-app notification per person (pushed to their phones after commit). Returns who was notified."""
    sent: list[UUID] = []
    ids: list[str] = []
    for uid in dict.fromkeys(user_ids):
        if not uid or uid == skip:
            continue
        nid = (await conn.execute(text("""INSERT INTO af_notifications (user_id, notification_type, title, message,
            related_entity_type, related_entity_id, delivery_channel, delivery_status, sent_at)
            VALUES (:u, :t, :ti, :m, :et, :e, 'in_app', 'sent', now()) RETURNING id"""),
            {"u": uid, "t": type_[:60], "ti": title[:200], "m": message, "et": entity_type, "e": entity_id})).scalar_one()
        sent.append(uid)
        ids.append(str(nid))
    if sent:
        # Delivered only after commit: the WebSocket tells open apps to refresh, and the push worker sends.
        await conn.execute(text("SELECT pg_notify(:c, :p)"), {"c": NOTIFY_CHANNEL, "p": json.dumps(
            {"t": "notification", "users": [str(u) for u in sent], "ids": ids})})
    return sent


async def notify_event(conn, rid: UUID, key: str | None, actor_user_id: UUID | None) -> None:
    rules = _RULES.get(key or "")
    if not rules:
        return
    ref = (await conn.execute(text("SELECT request_number FROM af_service_requests WHERE id = :r"),
                              {"r": rid})).scalar() or ""
    done: set[UUID] = set()
    for audience, type_, title, message in rules:
        targets = [u for u in await _recipients(conn, audience, rid) if u not in done]
        done.update(await notify_users(conn, targets, type_, title.format(ref=ref), message.format(ref=ref),
                                       entity_type="service_request", entity_id=rid, skip=actor_user_id))
