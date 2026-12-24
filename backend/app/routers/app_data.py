"""Data the mobile apps show besides bookings: the customer's saved addresses, support tickets and
payments; the published home-care and rehabilitation catalogue; the driver's and provider's own
profile; and public app settings (Operations phone number, rate card) that work before sign-in."""
import secrets
from datetime import UTC, date, datetime
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncConnection

from ..config import get_settings
from ..db import get_conn
from ..services import microcache, user_store
from ..services import notifications as notes
from ..deps import current_principal, require_roles
from ..principal import Principal
from ..roles import STAFF_ROLES, Role
from ..services.bookings import as_uuid, iso, num

router = APIRouter(prefix="/api/v1", tags=["app data"])
customers = require_roles(Role.CUSTOMER)
drivers = require_roles(Role.DRIVER)
providers = require_roles(Role.PROVIDER)
requesters = require_roles(Role.CUSTOMER, Role.DRIVER, Role.PROVIDER)
staff = require_roles(*STAFF_ROLES)

PUBLIC_SETTING_KEYS = ("contact.operations", "pricing.ambulance")


# ------------------------------------------------------------------ public settings
@router.get("/public/config")
async def public_config():
    """No sign-in needed: the guest booking screens show the Operations phone and fare estimate. Cached for 5 s."""
    return await microcache.cached("public-config", 5, _public_config)


async def _public_config(conn: AsyncConnection):
    rows = (await conn.execute(text("SELECT setting_key, setting_value FROM af_system_settings WHERE setting_key = ANY(:k)"),
                               {"k": list(PUBLIC_SETTING_KEYS)})).mappings()
    values = {r["setting_key"]: r["setting_value"] for r in rows}
    contact = values.get("contact.operations") or {}
    base = get_settings().dashboard_base
    return {"operationsPhone": contact.get("phone") if isinstance(contact, dict) else None,
            "operationsEmail": contact.get("email") if isinstance(contact, dict) else None,
            "operationsHours": contact.get("hours") if isinstance(contact, dict) else None,
            "pricing": values.get("pricing.ambulance"),
            # Public pages served by the dashboard (store listings and the apps link to them).
            "privacyUrl": f"{base}/privacy", "termsUrl": f"{base}/terms", "deleteAccountUrl": f"{base}/delete-account"}


# ------------------------------------------------------------------ customer addresses
class AddressIn(BaseModel):
    label: str | None = Field(default=None, max_length=50)
    line1: str = Field(min_length=3)
    line2: str | None = None
    landmark: str | None = Field(default=None, max_length=255)
    city: str = Field(min_length=2, max_length=100)
    state: str | None = Field(default=None, max_length=100)
    postalCode: str | None = Field(default=None, max_length=15)
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    isDefault: bool = False


def _addr(r) -> dict:
    return {"id": str(r["id"]), "label": r["address_label"], "line1": r["address_line1"], "line2": r["address_line2"],
            "landmark": r["landmark"], "city": r["city"], "state": r["state"], "postalCode": r["postal_code"],
            "latitude": num(r["latitude"]), "longitude": num(r["longitude"]), "isDefault": r["is_default"],
            "createdAt": iso(r["created_at"])}


async def _ensure_profile(conn, user_id) -> None:
    await conn.execute(text("""INSERT INTO af_customer_profiles (user_id) SELECT :u
        WHERE NOT EXISTS (SELECT 1 FROM af_customer_profiles WHERE user_id = :u)"""), {"u": user_id})


@router.get("/me/addresses")
async def my_addresses(p: Principal = Depends(customers), conn: AsyncConnection = Depends(get_conn, scope="function")):
    rows = (await conn.execute(text("""SELECT * FROM af_customer_addresses WHERE customer_id = :u
        ORDER BY is_default DESC, created_at DESC"""), {"u": p.user_id})).mappings()
    return {"addresses": [_addr(r) for r in rows]}


@router.post("/me/addresses", status_code=201)
async def add_address(body: AddressIn, p: Principal = Depends(customers), conn: AsyncConnection = Depends(get_conn, scope="function")):
    await _ensure_profile(conn, p.user_id)
    if body.isDefault:
        await conn.execute(text("UPDATE af_customer_addresses SET is_default = false WHERE customer_id = :u"), {"u": p.user_id})
    row = (await conn.execute(text("""INSERT INTO af_customer_addresses (customer_id, address_label, address_line1,
            address_line2, landmark, city, state, postal_code, latitude, longitude, is_default)
        VALUES (:u, :l, :a1, :a2, :lm, :c, :s, :pc, :lat, :lng, :d) RETURNING *"""),
        {"u": p.user_id, "l": body.label, "a1": body.line1, "a2": body.line2, "lm": body.landmark, "c": body.city,
         "s": body.state, "pc": body.postalCode, "lat": body.latitude, "lng": body.longitude,
         "d": body.isDefault})).mappings().one()
    await conn.commit()
    return _addr(row)


@router.delete("/me/addresses/{address_id}", status_code=204)
async def delete_address(address_id: str, p: Principal = Depends(customers), conn: AsyncConnection = Depends(get_conn, scope="function")):
    aid = as_uuid(address_id)
    n = (await conn.execute(text("DELETE FROM af_customer_addresses WHERE id = :a AND customer_id = :u"),
                            {"a": aid, "u": p.user_id})).rowcount if aid else 0
    if not n:
        raise HTTPException(404, "Not found")
    await conn.commit()


# ------------------------------------------------------------------ saved patients
class SavedPatientIn(BaseModel):
    id: str = Field(min_length=1, max_length=60)
    name: str = Field(min_length=1, max_length=150)
    age: str = Field(default="", max_length=10)
    gender: str = Field(default="", max_length=30)
    relationship: str = Field(default="", max_length=60)
    notes: str = Field(default="", max_length=1000)


class SavedPatientsIn(BaseModel):
    patients: list[SavedPatientIn] = Field(max_length=50)
    hidden: list[str] = Field(default_factory=list, max_length=200,
                              description="Names from earlier bookings the customer removed from the list")


@router.get("/me/patients")
async def my_patients(p: Principal = Depends(customers), conn: AsyncConnection = Depends(get_conn, scope="function")):
    """People the customer saved to book for. `saved` is false until the list has been stored once."""
    v = await user_store.read(conn, p.user_id, user_store.PATIENTS)
    return {"patients": v.get("patients", []), "hidden": v.get("hidden", []), "saved": bool(v)}


@router.put("/me/patients")
async def save_patients(body: SavedPatientsIn, p: Principal = Depends(customers), conn: AsyncConnection = Depends(get_conn, scope="function")):
    v = body.model_dump()
    await user_store.write(conn, p.user_id, user_store.PATIENTS, v)
    await conn.commit()
    return {**v, "saved": True}


# ------------------------------------------------------------------ support tickets
class TicketIn(BaseModel):
    subject: str = Field(min_length=3, max_length=250)
    description: str = Field(min_length=3)
    category: str = Field(default="general", max_length=60)
    priority: Literal["low", "medium", "high", "critical"] = "medium"
    bookingReference: str | None = None


class MessageIn(BaseModel):
    message: str = Field(min_length=1, max_length=5000)


TicketStatus = Literal["open", "in_progress", "escalated", "waiting_for_customer", "resolved", "closed", "reopened"]
# What a filter word means in GET /support-tickets?status=...
_STATUS_FILTER = {"active": ("open", "in_progress", "escalated", "waiting_for_customer", "reopened"),
                  "done": ("resolved", "closed")}


class TicketUpdateIn(BaseModel):
    status: TicketStatus | None = None
    assignToMe: bool | None = None
    note: str | None = Field(default=None, max_length=1000)


async def _tickets(conn, where: str, params: dict, *, staff_view: bool = False, limit: int = 200) -> list[dict]:
    rows = (await conn.execute(text(f"""SELECT t.*, sr.request_number, u.full_name AS customer_name,
            u.phone AS customer_phone, u.email AS customer_email, a.full_name AS assigned_name
        FROM af_support_tickets t
        LEFT JOIN af_service_requests sr ON sr.id = t.request_id JOIN af_users u ON u.id = t.customer_id
        LEFT JOIN af_users a ON a.id = t.assigned_to
        WHERE {where} ORDER BY t.updated_at DESC, t.created_at DESC LIMIT :lim"""), {**params, "lim": limit})).mappings().all()
    ids = [r["id"] for r in rows]
    msgs: dict = {}
    if ids:
        for m in (await conn.execute(text("""SELECT m.*, u.full_name FROM af_support_ticket_messages m
                JOIN af_users u ON u.id = m.sender_id WHERE m.ticket_id = ANY(:ids) AND NOT m.is_internal_note
                ORDER BY m.created_at"""), {"ids": ids})).mappings():
            msgs.setdefault(m["ticket_id"], []).append({
                "id": str(m["id"]), "sender": m["full_name"], "fromCustomer": None, "message": m["message"],
                "at": iso(m["created_at"]), "senderId": str(m["sender_id"])})
    out = []
    for r in rows:
        thread = msgs.get(r["id"], [])
        for m in thread:
            m["fromCustomer"] = m.pop("senderId") == str(r["customer_id"])
        item = {"id": str(r["id"]), "number": r["ticket_number"], "subject": r["subject"],
                "description": r["description"], "category": r["category"], "priority": r["priority"],
                "status": r["ticket_status"], "bookingReference": r["request_number"],
                "customerName": r["customer_name"], "createdAt": iso(r["created_at"]),
                "updatedAt": iso(r["updated_at"]), "resolvedAt": iso(r["resolved_at"]), "messages": thread}
        if staff_view:  # contact details and assignment are for Operations only
            item |= {"customerPhone": r["customer_phone"], "customerEmail": r["customer_email"],
                     "assignedTo": r["assigned_name"], "closedAt": iso(r["closed_at"])}
        out.append(item)
    return out


async def _ticket_history(conn, tid, user_id, action: str, old: str | None, new: str | None, notes_: str | None = None):
    await conn.execute(text("""INSERT INTO af_support_ticket_history (ticket_id, changed_by, action_type, old_value,
        new_value, notes) VALUES (:t, :u, :a, :o, :n, :x)"""), {"t": tid, "u": user_id, "a": action, "o": old, "n": new,
                                                                  "x": notes_})


def _ops_changed(by: str) -> str:
    return '{"t":"ops","kinds":["SUPPORT"],"by":"' + by + '"}'


@router.get("/me/support-tickets")
async def my_tickets(p: Principal = Depends(requesters), conn: AsyncConnection = Depends(get_conn, scope="function")):
    return {"tickets": await _tickets(conn, "t.customer_id = :u", {"u": p.user_id})}


@router.post("/me/support-tickets", status_code=201)
async def open_ticket(body: TicketIn, p: Principal = Depends(requesters), conn: AsyncConnection = Depends(get_conn, scope="function")):
    """Customers, drivers and providers open tickets. Only a customer links one to their own booking;
    for drivers and providers the booking reference is kept in the description."""
    request_id = None
    if body.bookingReference and p.role is not Role.CUSTOMER:
        body.description = f"{body.description}\n\nBooking: {body.bookingReference}"
    elif body.bookingReference:
        request_id = (await conn.execute(text("""SELECT id FROM af_service_requests
            WHERE (request_number = :r OR id::text = :r) AND customer_id = :u"""),
            {"r": body.bookingReference, "u": p.user_id})).scalar()
        if request_id is None:
            raise HTTPException(404, "Booking not found")
    number = f"TKT-{datetime.now(UTC):%Y%m%d}-{secrets.token_hex(3).upper()}"
    tid = (await conn.execute(text("""INSERT INTO af_support_tickets (ticket_number, customer_id, request_id, subject,
            description, category, priority) VALUES (:n, :u, :r, :s, :d, :c, :p) RETURNING id"""),
        {"n": number, "u": p.user_id, "r": request_id, "s": body.subject, "d": body.description, "c": body.category,
         "p": body.priority})).scalar_one()
    await _ticket_history(conn, tid, p.user_id, "created", None, "open")
    await notes.notify_users(conn, await notes.staff_user_ids(conn), "SUPPORT_TICKET", f"New support ticket {number}",
                             body.subject, entity_type="support_ticket", entity_id=tid, skip=p.user_id)
    await conn.execute(text("SELECT pg_notify('af_events', :m)"), {"m": _ops_changed(p.role.value.lower())})
    await conn.commit()
    return (await _tickets(conn, "t.id = :t", {"t": tid}))[0]


@router.post("/me/support-tickets/{ticket_id}/messages", status_code=201)
async def reply_ticket(ticket_id: str, body: MessageIn, p: Principal = Depends(current_principal),
                       conn: AsyncConnection = Depends(get_conn, scope="function")):
    """The ticket's owner or any staff member adds a message. A staff reply waits for the customer and notifies
    them; a customer reply re-opens a resolved or closed ticket and notifies Operations."""
    tid = as_uuid(ticket_id)
    row = (await conn.execute(text("""SELECT customer_id, ticket_number, ticket_status, assigned_to
        FROM af_support_tickets WHERE id = :t FOR UPDATE"""), {"t": tid})).first() if tid else None
    is_staff = p.role in STAFF_ROLES
    if row is None or (row.customer_id != p.user_id and not is_staff):
        raise HTTPException(404, "Not found")
    await conn.execute(text("INSERT INTO af_support_ticket_messages (ticket_id, sender_id, message) VALUES (:t, :u, :m)"),
                       {"t": tid, "u": p.user_id, "m": body.message})
    if is_staff:
        status = "waiting_for_customer"
    else:
        status = "reopened" if row.ticket_status in ("resolved", "closed") else "open"
    await conn.execute(text("""UPDATE af_support_tickets SET ticket_status = CAST(:s AS varchar), updated_at = now(),
            resolved_at = CASE WHEN CAST(:s AS varchar) IN ('resolved', 'closed') THEN resolved_at END,
            closed_at = CASE WHEN CAST(:s AS varchar) = 'closed' THEN closed_at END WHERE id = :t"""), {"s": status, "t": tid})
    if status != row.ticket_status:
        await _ticket_history(conn, tid, p.user_id, "status_changed", row.ticket_status, status, "reply")
    if is_staff:
        await notes.notify_users(conn, [row.customer_id], "SUPPORT_REPLY", f"Reply on {row.ticket_number}",
                                 body.message[:200], entity_type="support_ticket", entity_id=tid, skip=p.user_id)
    else:
        to = [row.assigned_to] if row.assigned_to else await notes.staff_user_ids(conn)
        await notes.notify_users(conn, to, "SUPPORT_REPLY", f"Customer replied on {row.ticket_number}",
                                 body.message[:200], entity_type="support_ticket", entity_id=tid, skip=p.user_id)
    await conn.execute(text("SELECT pg_notify('af_events', :m)"), {"m": _ops_changed(p.role.value.lower())})
    await conn.commit()
    return (await _tickets(conn, "t.id = :t", {"t": tid}, staff_view=is_staff))[0]


@router.get("/support-tickets")
async def all_tickets(p: Principal = Depends(staff), conn: AsyncConnection = Depends(get_conn, scope="function"),
                      status: str | None = Query(default=None, description="a ticket status, 'active' or 'done'"),
                      mine: bool = False, limit: int = Query(default=200, ge=1, le=500)):
    """Operations and Admin: every ticket, newest activity first, with the customer's contact details."""
    where, params = ["true"], {}
    if status:
        wanted = _STATUS_FILTER.get(status, (status,))
        where.append("t.ticket_status = ANY(:st)")
        params["st"] = list(wanted)
    if mine:
        where.append("t.assigned_to = :me")
        params["me"] = p.user_id
    return {"tickets": await _tickets(conn, " AND ".join(where), params, staff_view=True, limit=limit)}


@router.patch("/support-tickets/{ticket_id}")
async def update_ticket(ticket_id: str, body: TicketUpdateIn, p: Principal = Depends(staff),
                        conn: AsyncConnection = Depends(get_conn, scope="function")):
    """Operations moves a ticket along (in progress, escalated, resolved, closed) and can take it on.
    The customer is notified when their ticket is resolved or closed."""
    tid = as_uuid(ticket_id)
    row = (await conn.execute(text("""SELECT customer_id, ticket_number, ticket_status, assigned_to
        FROM af_support_tickets WHERE id = :t FOR UPDATE"""), {"t": tid})).first() if tid else None
    if row is None:
        raise HTTPException(404, "Not found")
    if body.status is None and not body.assignToMe:
        raise HTTPException(422, "Nothing to change")
    status = body.status or row.ticket_status
    assignee = p.user_id if body.assignToMe else row.assigned_to
    await conn.execute(text("""UPDATE af_support_tickets SET ticket_status = CAST(:s AS varchar), assigned_to = :a, updated_at = now(),
            resolved_at = CASE WHEN CAST(:s AS varchar) IN ('resolved', 'closed') THEN COALESCE(resolved_at, now()) END,
            closed_at = CASE WHEN CAST(:s AS varchar) = 'closed' THEN COALESCE(closed_at, now()) END
        WHERE id = :t"""), {"s": status, "a": assignee, "t": tid})
    if status != row.ticket_status:
        await _ticket_history(conn, tid, p.user_id, "status_changed", row.ticket_status, status, body.note)
        if status in ("resolved", "closed"):
            msg = body.note or "Operations marked your ticket as " + status + ". Reply in the app if you still need help."
            await notes.notify_users(conn, [row.customer_id], "SUPPORT_RESOLVED", f"{row.ticket_number} {status}",
                                     msg, entity_type="support_ticket", entity_id=tid, skip=p.user_id)
    if assignee != row.assigned_to:
        await _ticket_history(conn, tid, p.user_id, "assigned", str(row.assigned_to) if row.assigned_to else None,
                              str(assignee), body.note)
    await conn.execute(text("SELECT pg_notify('af_events', :m)"), {"m": _ops_changed(p.role.value.lower())})
    await conn.commit()
    return (await _tickets(conn, "t.id = :t", {"t": tid}, staff_view=True))[0]


# ------------------------------------------------------------------ customer payments
@router.get("/me/payments")
async def my_payments(p: Principal = Depends(customers), conn: AsyncConnection = Depends(get_conn, scope="function")):
    rows = (await conn.execute(text("""SELECT pay.*, sr.request_number FROM af_payments pay
        JOIN af_bookings b ON b.id = pay.booking_id JOIN af_service_requests sr ON sr.id = b.request_id
        WHERE sr.customer_id = :u ORDER BY pay.created_at DESC"""), {"u": p.user_id})).mappings()
    return {"payments": [{"id": str(r["id"]), "reference": r["payment_reference"], "bookingReference": r["request_number"],
                          "amount": num(r["amount"]), "currency": r["currency_code"], "method": r["payment_method"],
                          "status": r["payment_status"], "paidAt": iso(r["paid_at"]),
                          "createdAt": iso(r["created_at"])} for r in rows]}


@router.get("/me/invoices")
async def my_invoices(p: Principal = Depends(customers), conn: AsyncConnection = Depends(get_conn, scope="function")):
    rows = (await conn.execute(text("""SELECT i.*, sr.request_number, sr.id AS request_id FROM af_invoices i
        JOIN af_bookings b ON b.id = i.booking_id JOIN af_service_requests sr ON sr.id = b.request_id
        WHERE sr.customer_id = :u AND i.invoice_status <> 'draft' ORDER BY i.issued_at DESC"""), {"u": p.user_id})).mappings()
    return {"invoices": [{"id": str(r["id"]), "number": r["invoice_number"], "bookingId": str(r["request_id"]),
                          "bookingReference": r["request_number"], "subtotal": num(r["subtotal"]),
                          "tax": num(r["tax_amount"]), "discount": num(r["discount_amount"]),
                          "total": num(r["total_amount"]), "currency": r["currency_code"], "status": r["invoice_status"],
                          "issuedAt": iso(r["issued_at"]), "dueAt": iso(r["due_at"])} for r in rows]}


# ------------------------------------------------------------------ customer profile
class CustomerProfileIn(BaseModel):
    dateOfBirth: str | None = Field(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$")
    gender: str | None = Field(default=None, max_length=30)
    emergencyContactName: str | None = Field(default=None, max_length=150)
    emergencyContactPhone: str | None = Field(default=None, max_length=20)


def _profile(r) -> dict:
    return {"dateOfBirth": iso(r["date_of_birth"]) if r else None, "gender": r["gender"] if r else None,
            "emergencyContactName": r["emergency_contact_name"] if r else None,
            "emergencyContactPhone": r["emergency_contact_phone"] if r else None}


@router.get("/me/customer-profile")
async def my_profile(p: Principal = Depends(customers), conn: AsyncConnection = Depends(get_conn, scope="function")):
    r = (await conn.execute(text("SELECT * FROM af_customer_profiles WHERE user_id = :u"), {"u": p.user_id})).mappings().first()
    since = (await conn.execute(text("SELECT created_at FROM af_users WHERE id = :u"), {"u": p.user_id})).scalar()
    return {"name": p.name, "email": p.email, "phone": p.phone, "memberSince": iso(since), **_profile(r),
            "preferences": await user_store.read(conn, p.user_id, user_store.PREFERENCES)}


@router.put("/me/customer-profile")
async def save_profile(body: CustomerProfileIn, p: Principal = Depends(customers), conn: AsyncConnection = Depends(get_conn, scope="function")):
    await _ensure_profile(conn, p.user_id)
    fields = body.model_dump(exclude_unset=True)
    if fields.get("dateOfBirth"):
        try:
            born = date.fromisoformat(fields["dateOfBirth"])
        except ValueError:
            raise HTTPException(422, "Enter a real date of birth") from None
        if not date(1890, 1, 1) <= born <= datetime.now(UTC).date():
            raise HTTPException(422, "The date of birth cannot be in the future or before 1890")
    cols = {"dateOfBirth": "date_of_birth", "gender": "gender", "emergencyContactName": "emergency_contact_name",
            "emergencyContactPhone": "emergency_contact_phone"}
    if fields:
        sets = ", ".join(f"{cols[k]} = :{k}" for k in fields)
        args = {k: (datetime.strptime(v, "%Y-%m-%d").date() if k == "dateOfBirth" and v else (v or None))
                for k, v in fields.items()}
        await conn.execute(text(f"UPDATE af_customer_profiles SET {sets}, updated_at = now() WHERE user_id = :u"),
                           {**args, "u": p.user_id})
        await conn.commit()
    return await my_profile(p, conn)


# ------------------------------------------------------------------ catalogue
@router.get("/catalog/home-care-services")
async def home_care_services(_: Principal = Depends(current_principal), conn: AsyncConnection = Depends(get_conn, scope="function")):
    rows = (await conn.execute(text("""SELECT s.*, p.provider_name, p.provider_code, p.provider_group, p.city
        FROM af_home_care_services s JOIN af_providers p ON p.id = s.provider_id
        WHERE s.is_active AND p.verification_status = 'verified' ORDER BY s.service_category, s.service_name"""))).mappings()
    return {"services": [{"id": str(r["id"]), "name": r["service_name"], "description": r["service_description"],
                          "category": r["service_category"], "durationMinutes": r["duration_minutes"],
                          "basePrice": num(r["base_price"]), "currency": r["currency_code"],
                          "providerId": r["provider_code"] or str(r["provider_id"]), "providerName": r["provider_name"],
                          "providerGroup": r["provider_group"], "city": r["city"]} for r in rows]}


@router.get("/catalog/rehab-centres")
async def rehab_centres(_: Principal = Depends(current_principal), conn: AsyncConnection = Depends(get_conn, scope="function")):
    centres = (await conn.execute(text("""SELECT c.*, p.provider_code FROM af_rehabilitation_centers c
        LEFT JOIN af_providers p ON p.id = c.provider_id
        WHERE c.is_published AND c.verification_status = 'verified' ORDER BY c.center_name"""))).mappings().all()
    services: dict = {}
    if centres:
        for s in (await conn.execute(text("""SELECT * FROM af_rehabilitation_services WHERE is_active
                AND center_id = ANY(:ids) ORDER BY service_name"""), {"ids": [c["id"] for c in centres]})).mappings():
            services.setdefault(s["center_id"], []).append({"id": str(s["id"]), "name": s["service_name"],
                                                             "description": s["description"],
                                                             "category": s["service_category"]})
    return {"centres": [{"id": str(c["id"]), "name": c["center_name"], "providerId": c["provider_code"]
                         or (str(c["provider_id"]) if c["provider_id"] else None), "contactPerson": c["contact_person"],
                         "phone": c["contact_phone"], "email": c["contact_email"], "address": c["address"],
                         "city": c["city"], "state": c["state"], "postalCode": c["postal_code"],
                         "latitude": num(c["latitude"]), "longitude": num(c["longitude"]),
                         "services": services.get(c["id"], [])} for c in centres]}


# ------------------------------------------------------------------ driver and provider profiles
@router.get("/drivers/me")
async def driver_me(p: Principal = Depends(drivers), conn: AsyncConnection = Depends(get_conn, scope="function")):
    if p.driver_id is None:
        raise HTTPException(404, "This account is not linked to a driver record")
    r = (await conn.execute(text("""SELECT d.*, pr.provider_name, a.vehicle_code, a.registration_number, a.ambulance_type,
            a.display_name, a.vehicle_make, a.vehicle_model, a.base_location, a.base_city, a.equipment_details,
            a.availability_status AS vehicle_availability,
            (SELECT round(avg(tr.review_rating)::numeric, 2) FROM af_trips tr JOIN af_trip_assignments tra ON tra.id = tr.assignment_id
             WHERE tra.driver_id = d.id AND tr.review_rating IS NOT NULL AND NOT tr.review_hidden) AS rating,
            (SELECT count(*) FROM af_trips tr JOIN af_trip_assignments tra ON tra.id = tr.assignment_id
             WHERE tra.driver_id = d.id AND tr.review_rating IS NOT NULL AND NOT tr.review_hidden) AS rating_count,
            (SELECT count(DISTINCT b.request_id) FROM af_trip_assignments ta JOIN af_bookings b ON b.id = ta.booking_id
              JOIN af_service_requests sr ON sr.id = b.request_id
              LEFT JOIN af_trips t ON t.assignment_id = ta.id
              WHERE ta.driver_id = d.id AND (t.trip_status = 'completed'
                    OR (ta.assignment_status = 'accepted' AND sr.workflow_status = 'COMPLETED'))) AS completed_trips,
            (SELECT count(*) FROM af_trip_assignments ta WHERE ta.driver_id = d.id) AS total_assignments,
            (SELECT count(*) FROM af_trip_assignments ta WHERE ta.driver_id = d.id AND ta.driver_response_at IS NOT NULL
               AND ta.assignment_status <> 'rejected') AS accepted_assignments,
            (SELECT count(*) FROM af_trip_assignments ta WHERE ta.driver_id = d.id
               AND ta.assignment_status = 'rejected') AS declined_assignments
        FROM af_drivers d LEFT JOIN af_providers pr ON pr.id = d.provider_id
        LEFT JOIN af_driver_ambulance_assignments da ON da.driver_id = d.id AND da.unassigned_at IS NULL
        LEFT JOIN af_ambulances a ON a.id = da.ambulance_id WHERE d.id = :d"""), {"d": p.driver_id})).mappings().one()
    eq = r["equipment_details"] or {}
    vehicle = None if r["registration_number"] is None else {
        "id": r["vehicle_code"], "registrationNumber": r["registration_number"], "tier": r["ambulance_type"],
        "name": r["display_name"], "make": r["vehicle_make"], "model": r["vehicle_model"],
        "baseLocation": r["base_location"], "baseCity": r["base_city"], "hasOxygen": bool(eq.get("oxygen")),
        "hasVentilator": bool(eq.get("ventilator")), "hasCardiacMonitor": bool(eq.get("cardiac_monitor")),
        "availability": r["vehicle_availability"]}
    return {"id": r["driver_code"] or str(r["id"]), "name": r["full_name"], "phone": r["phone"], "email": p.email,
            "licenceNumber": r["licence_number"], "licenceExpiry": iso(r["licence_expiry"]),
            "availability": r["availability_status"], "verification": r["verification_status"],
            "providerName": r["provider_name"], "vehicle": vehicle, "averageRating": num(r["rating"]) or 0,
            "ratingCount": r["rating_count"], "completedTrips": r["completed_trips"],
            "totalAssignments": r["total_assignments"],
            # share of offers the driver accepted (null until they have answered one)
            "acceptanceRate": (round(100 * r["accepted_assignments"]
                                     / (r["accepted_assignments"] + r["declined_assignments"]))
                               if r["accepted_assignments"] + r["declined_assignments"] else None),
            "joinedAt": iso(r["created_at"])}


@router.get("/providers/me")
async def provider_me(p: Principal = Depends(providers), conn: AsyncConnection = Depends(get_conn, scope="function")):
    if p.provider_id is None:
        raise HTTPException(404, "This account is not linked to a provider")
    r = (await conn.execute(text("SELECT * FROM af_providers WHERE id = :p"), {"p": p.provider_id})).mappings().one()
    prof = (await conn.execute(text("""SELECT * FROM af_healthcare_professionals WHERE user_id = :u"""),
                               {"u": p.user_id})).mappings().first()
    stats = (await conn.execute(text("""SELECT count(*) AS total,
            count(*) FILTER (WHERE cr.provider_response = 'ACCEPTED') AS accepted,
            count(*) FILTER (WHERE sr.workflow_status IN ('COMPLETED', 'CARE_COMPLETED')) AS completed
        FROM af_care_requests cr JOIN af_service_requests sr ON sr.id = cr.request_id WHERE cr.selected_provider_id = :p"""), {"p": p.provider_id})).mappings().one()
    return {"providerId": r["provider_code"] or str(r["id"]), "providerName": r["provider_name"],
            "providerType": r["provider_type"], "group": r["provider_group"], "city": r["city"],
            "address": r["address"], "contactPhone": r["contact_phone"], "contactEmail": r["contact_email"],
            "verification": r["verification_status"], "name": p.name, "email": p.email, "phone": p.phone,
            "professional": None if prof is None else {
                "type": prof["professional_type"], "qualification": prof["qualification"],
                "specialization": prof["specialization"], "registrationNumber": prof["registration_number"],
                "yearsOfExperience": prof["years_of_experience"], "verification": prof["verification_status"],
                "availability": prof["availability_status"]},
            "requests": stats["total"], "accepted": stats["accepted"], "completed": stats["completed"]}
