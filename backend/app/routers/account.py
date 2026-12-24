"""Account deletion and data export from the mobile apps (Play Store and App Store require both to be real).

Customers: deletion happens at once. Their name, e-mail, phone, saved addresses, profile details and sign-in are erased
and every session ends. Bookings, payments and invoices stay, without the person's details, because tax law needs them.
A customer with a trip still open is asked to finish or cancel it first.
Drivers and providers (and anyone who also holds a staff role): deletion is a request. It goes to the Operations
exceptions queue, because their records belong to the fleet and are closed by an admin.
"""
import json
from datetime import UTC, datetime
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncConnection

from ..db import get_conn
from ..deps import current_principal
from ..principal import Principal, user_roles
from ..roles import Role
from ..security import averify_password
from ..services import user_store

router = APIRouter(prefix="/api/v1/me", tags=["account"])
OPEN_STATUSES = ("submitted", "reviewing", "quoted", "confirmed", "assigned", "in_progress")


class DeleteIn(BaseModel):
    password: str = Field(min_length=1, max_length=200)
    confirm: Literal["DELETE"]
    reason: str | None = Field(default=None, max_length=500)


def _iso(v):
    return v.isoformat() if v else None


@router.post("/delete-account")
async def delete_account(body: DeleteIn, p: Principal = Depends(current_principal), conn: AsyncConnection = Depends(get_conn, scope="function")):
    if p.role not in (Role.CUSTOMER, Role.DRIVER, Role.PROVIDER):
        raise HTTPException(403, "Staff accounts are closed by an admin")
    h = (await conn.execute(text("SELECT password_hash FROM af_user_credentials WHERE user_id = :u"), {"u": p.user_id})).scalar()
    if not await averify_password(body.password, h):
        raise HTTPException(401, {"code": "WRONG_PASSWORD", "message": "That password is not right."})
    roles = set(await user_roles(conn, p.user_id))
    now = datetime.now(UTC)
    if p.role is not Role.CUSTOMER or roles != {Role.CUSTOMER}:
        rec_id = f"ACCOUNT-DELETE-{p.user_id}"
        exc = {"id": rec_id, "category": "ACCOUNT_DELETION", "severity": "MEDIUM", "status": "OPEN",
               "reason": body.reason or "Asked in the app to delete their account", "owner": "Unassigned",
               "nextAllowedAction": f"Close the {p.role.value.lower()} account of {p.name} and confirm with them",
               "evidenceSummary": f"{p.name} asked to delete their account in the app", "createdAt": now.isoformat()}
        await conn.execute(text("""INSERT INTO af_ops_records (kind, record_id, data, created_by, updated_by)
            VALUES ('EXCEPTION', :i, CAST(:d AS jsonb), :u, :u)
            ON CONFLICT (kind, record_id) DO UPDATE SET data = EXCLUDED.data, updated_by = EXCLUDED.updated_by, updated_at = now()
            WHERE af_ops_records.data->>'status' = 'RESOLVED'"""), {"i": rec_id, "d": json.dumps(exc), "u": p.user_id})
        await conn.execute(text("""INSERT INTO af_audit_logs (actor_user_id, action_type, entity_type, entity_id, new_data)
            VALUES (:a, 'ACCOUNT_DELETION_REQUESTED', 'user', :e, CAST(:d AS jsonb))"""),
            {"a": p.user_id, "e": str(p.user_id), "d": json.dumps({"role": p.role.value})})
        await conn.commit()
        return {"status": "REQUESTED", "message": "Your request has been sent. Our team will close your account and "
                                                  "confirm with you within 7 days."}
    open_n = (await conn.execute(text("""SELECT count(*) FROM af_service_requests
        WHERE customer_id = :u AND request_status = ANY(:s)"""), {"u": p.user_id, "s": list(OPEN_STATUSES)})).scalar()
    if open_n:
        raise HTTPException(409, {"code": "ACTIVE_BOOKING",
                                  "message": "You have a booking that is still open. Please finish or cancel it first."})
    await conn.execute(text("DELETE FROM af_customer_addresses WHERE customer_id = :u"), {"u": p.user_id})
    await user_store.erase(conn, p.user_id)
    await conn.execute(text("""UPDATE af_customer_profiles SET date_of_birth = NULL, gender = NULL, emergency_contact_name = NULL,
        emergency_contact_phone = NULL, updated_at = now() WHERE user_id = :u"""), {"u": p.user_id})
    await conn.execute(text("""UPDATE af_users SET full_name = 'Deleted user', email = NULL, phone = NULL,
        account_status = 'disabled', updated_at = now() WHERE id = :u"""), {"u": p.user_id})
    # No password can match this value; the API's database role may update credentials but not delete them.
    await conn.execute(text("""UPDATE af_user_credentials SET password_hash = '!deleted', failed_login_count = 0,
        locked_until = NULL, password_updated_at = now(), updated_at = now() WHERE user_id = :u"""), {"u": p.user_id})
    await conn.execute(text("UPDATE af_refresh_tokens SET revoked_at = now(), push_token = NULL WHERE user_id = :u AND revoked_at IS NULL"),
                       {"u": p.user_id})
    await conn.execute(text("""INSERT INTO af_audit_logs (actor_user_id, action_type, entity_type, entity_id, new_data)
        VALUES (:a, 'ACCOUNT_DELETED', 'user', :e, CAST(:d AS jsonb))"""),
        {"a": p.user_id, "e": str(p.user_id), "d": json.dumps({"by": "self", "keptForLaw": ["bookings", "payments", "invoices"]})})
    await conn.commit()
    return {"status": "DELETED", "message": "Your account has been deleted. Booking and invoice records are kept "
                                            "without your details, as tax law requires."}


@router.get("/export")
async def export_my_data(p: Principal = Depends(current_principal), conn: AsyncConnection = Depends(get_conn, scope="function")):
    """Everything stored about the signed-in person, as JSON (DPDP Act right of access)."""
    u = (await conn.execute(text("SELECT full_name, email, phone, account_status, created_at FROM af_users WHERE id = :u"),
                            {"u": p.user_id})).first()
    out: dict = {"exportedAt": datetime.now(UTC).isoformat(), "role": p.role.value,
                 "account": {"fullName": u.full_name, "email": u.email, "phone": u.phone, "status": u.account_status,
                             "createdAt": _iso(u.created_at)}}
    prof = (await conn.execute(text("""SELECT date_of_birth, gender, emergency_contact_name, emergency_contact_phone
        FROM af_customer_profiles WHERE user_id = :u"""), {"u": p.user_id})).first()
    if prof:
        out["profile"] = {"dateOfBirth": _iso(prof.date_of_birth), "gender": prof.gender,
                          "emergencyContactName": prof.emergency_contact_name,
                          "emergencyContactPhone": prof.emergency_contact_phone}
    out["savedPatients"] = (await user_store.read(conn, p.user_id, user_store.PATIENTS)).get("patients", [])
    out["addresses"] = [{"label": r.address_label, "line1": r.address_line1, "line2": r.address_line2, "city": r.city,
                         "postalCode": r.postal_code} for r in (await conn.execute(text(
                             "SELECT * FROM af_customer_addresses WHERE customer_id = :u ORDER BY created_at"), {"u": p.user_id}))]
    out["bookings"] = [{"reference": r.request_number, "status": r.request_status, "pickup": r.pickup_address,
                        "destination": r.destination_address, "createdAt": _iso(r.created_at)}
                       for r in (await conn.execute(text("""SELECT request_number, request_status, pickup_address,
                           destination_address, created_at FROM af_service_requests WHERE customer_id = :u
                           ORDER BY created_at"""), {"u": p.user_id}))]
    out["payments"] = [{"reference": r.payment_reference, "amount": float(r.amount), "status": r.payment_status,
                        "method": r.payment_method, "paidAt": _iso(r.paid_at)}
                       for r in (await conn.execute(text("""SELECT pa.payment_reference, pa.amount, pa.payment_status,
                           pa.payment_method, pa.paid_at FROM af_payments pa JOIN af_bookings b ON b.id = pa.booking_id
                           JOIN af_service_requests s ON s.id = b.request_id WHERE s.customer_id = :u
                           ORDER BY pa.created_at"""), {"u": p.user_id}))]
    return out
