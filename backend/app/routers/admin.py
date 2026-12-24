import json
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncConnection

from ..db import get_conn
from ..deps import require_roles
from ..principal import Principal
from ..roles import Role
from ..services import accounts

router = APIRouter(prefix="/api/v1/admin", tags=["admin"])
admin_only = require_roles(Role.ADMIN)


class UserIn(BaseModel):
    fullName: str = Field(min_length=2, max_length=150)
    email: EmailStr
    phone: str | None = Field(default=None, max_length=20)
    role: Role
    temporaryPassword: str | None = Field(default=None, min_length=8, max_length=72,
                                          description="leave out and the server makes one")
    driverId: str | None = Field(default=None, description="af_drivers id or driver_code to link (role DRIVER)")
    providerId: str | None = Field(default=None, description="af_providers id or provider_code to link (role PROVIDER)")


class StatusIn(BaseModel):
    accountStatus: Literal["active", "suspended", "disabled"]
    reason: str | None = Field(default=None, max_length=1000)


class ContactIn(BaseModel):
    phone: str | None = Field(default=None, max_length=20)


class PasswordIn(BaseModel):
    temporaryPassword: str | None = Field(default=None, min_length=8, max_length=72)


staff_admins = require_roles(Role.ADMIN, Role.REGISTRAR)
# A registrar onboards the field: they may reset drivers and providers, never staff or admins.
REGISTRAR_MAY_RESET = {"driver", "provider"}


@router.get("/users")
async def list_users(_: Principal = Depends(admin_only), conn: AsyncConnection = Depends(get_conn, scope="function")):
    """Every account that holds a role other than customer (staff, drivers, providers). Customer-only accounts are
    left out: there can be lakhs of them, and the Admin dashboard only lists and counts staff."""
    staff_roles = [int(r.id) for r in await conn.execute(text("SELECT id FROM af_roles WHERE role_code <> 'customer'"))]
    if not staff_roles:
        return {"users": []}
    # Role ids as plain numbers: the database then knows these roles are rare and reads only their rows.
    rows = (await conn.execute(text(f"""
        SELECT u.id, u.full_name, u.email, u.phone, u.account_status, c.last_login_at,
               (SELECT array_agg(r.role_code) FROM af_user_roles ur2 JOIN af_roles r ON r.id = ur2.role_id
                WHERE ur2.user_id = u.id) AS roles
        FROM af_users u LEFT JOIN af_user_credentials c ON c.user_id = u.id
        WHERE u.id IN (SELECT ur.user_id FROM af_user_roles ur WHERE ur.role_id IN ({", ".join(map(str, staff_roles))}))
        ORDER BY u.created_at DESC LIMIT 5000"""))).mappings()
    return {"users": [{"id": str(r["id"]), "name": r["full_name"], "email": r["email"], "phone": r["phone"],
                       "accountStatus": r["account_status"], "roles": [x.upper() for x in (r["roles"] or []) if x],
                       "lastLoginAt": r["last_login_at"]} for r in rows]}


@router.post("/users", status_code=201)
async def create_user(body: UserIn, _: Principal = Depends(admin_only), conn: AsyncConnection = Depends(get_conn, scope="function")):
    """Create an account with a one-time password. The response carries the password once, in `credentials`;
    it is also e-mailed when e-mail is set up. The person must change it at first sign-in."""
    uid, password = await accounts.create_login(conn, name=body.fullName, email=body.email, phone=body.phone,
                                                role_code=body.role.code, password=body.temporaryPassword)
    if body.role is Role.CUSTOMER:
        await conn.execute(text("INSERT INTO af_customer_profiles (user_id) VALUES (:u)"), {"u": uid})
    elif body.role is Role.DRIVER:
        if not body.driverId:
            raise HTTPException(422, "driverId is required for a driver account")
        n = (await conn.execute(text("""UPDATE af_drivers SET user_id = :u, updated_at = now()
            WHERE (driver_code = :d OR id::text = :d) AND user_id IS NULL"""), {"u": uid, "d": body.driverId})).rowcount
        if n != 1:
            raise HTTPException(422, "Driver not found or already linked to an account")
    elif body.role is Role.PROVIDER:
        pid = (await conn.execute(text("SELECT id FROM af_providers WHERE provider_code = :p OR id::text = :p"),
                                  {"p": body.providerId or ""})).scalar()
        if pid is None:
            raise HTTPException(422, "providerId is required and must exist for a provider account")
        await conn.execute(text("INSERT INTO af_provider_members (provider_id, user_id) VALUES (:p, :u)"),
                           {"p": pid, "u": uid})
    await conn.commit()
    emailed = await accounts.send_credentials(name=body.fullName, email=body.email, password=password,
                                              role_code=body.role.code)
    return {"id": str(uid), "credentials": accounts.credentials_out(body.email.lower(), password, body.role.code, emailed)}


@router.put("/users/{user_id}/status")
async def set_status(user_id: UUID, body: StatusIn, p: Principal = Depends(admin_only),
                     conn: AsyncConnection = Depends(get_conn, scope="function")):
    if user_id == p.user_id and body.accountStatus != "active":
        raise HTTPException(409, "You cannot switch off your own account. Ask another admin.")
    n = (await conn.execute(text("UPDATE af_users SET account_status = :s, updated_at = now() WHERE id = :u"),
                            {"s": body.accountStatus, "u": user_id})).rowcount
    if not n:
        raise HTTPException(404, "User not found")
    if body.accountStatus != "active":
        await conn.execute(text("UPDATE af_refresh_tokens SET revoked_at = now() WHERE user_id = :u AND revoked_at IS NULL"),
                           {"u": user_id})
    await conn.execute(text("""INSERT INTO af_audit_logs (actor_user_id, action_type, entity_type, entity_id, new_data)
        VALUES (:a, 'ACCOUNT_STATUS_CHANGED', 'user', :e, CAST(:d AS jsonb))"""),
        {"a": p.user_id, "e": str(user_id),
         "d": json.dumps({"accountStatus": body.accountStatus, "reason": (body.reason or "").strip() or None})})
    await conn.commit()
    return {"accountStatus": body.accountStatus}


@router.put("/users/{user_id}/contact")
async def set_contact(user_id: UUID, body: ContactIn, p: Principal = Depends(admin_only),
                      conn: AsyncConnection = Depends(get_conn, scope="function")):
    """Admin > Staff > Edit: the contact phone of a staff account."""
    n = (await conn.execute(text("UPDATE af_users SET phone = :ph, updated_at = now() WHERE id = :u"),
                            {"ph": (body.phone or "").strip() or None, "u": user_id})).rowcount
    if not n:
        raise HTTPException(404, "User not found")
    await conn.execute(text("""INSERT INTO af_audit_logs (actor_user_id, action_type, entity_type, entity_id, new_data)
        VALUES (:a, 'CONTACT_UPDATED', 'user', :e, CAST(:d AS jsonb))"""),
        {"a": p.user_id, "e": str(user_id), "d": '{"field": "phone"}'})
    await conn.commit()
    return {"phone": (body.phone or "").strip() or None}


async def _reset(conn, p: Principal, user_id: UUID, password: str | None) -> dict:
    u = (await conn.execute(text("""SELECT u.full_name, u.email, array_agg(r.role_code) AS roles FROM af_users u
        LEFT JOIN af_user_roles ur ON ur.user_id = u.id LEFT JOIN af_roles r ON r.id = ur.role_id
        WHERE u.id = :u GROUP BY u.id"""), {"u": user_id})).first()
    if u is None:
        raise HTTPException(404, "User not found")
    roles = [r for r in u.roles if r]
    if p.role is Role.REGISTRAR and not set(roles) <= REGISTRAR_MAY_RESET:
        raise HTTPException(403, "Only an admin can reset a staff account")
    if user_id == p.user_id:
        raise HTTPException(409, "Use Change password for your own account")
    if not u.email:
        raise HTTPException(422, "This account has no email to sign in with")
    password = await accounts.set_one_time_password(conn, user_id, password)
    await conn.execute(text("""INSERT INTO af_audit_logs (actor_user_id, action_type, entity_type, entity_id, new_data)
        VALUES (:a, 'CREDENTIALS_RESET', 'user', :e, CAST(:d AS jsonb))"""),
        {"a": p.user_id, "e": str(user_id), "d": '{"mustChangePassword": true}'})
    await conn.commit()
    role = "driver" if "driver" in roles else "provider" if "provider" in roles else (roles[0] if roles else "operator")
    emailed = await accounts.send_credentials(name=u.full_name, email=u.email, password=password, role_code=role,
                                              reset=True)
    return {"credentials": accounts.credentials_out(u.email, password, role, emailed)}


@router.post("/users/{user_id}/reset-credentials")
async def reset_credentials(user_id: UUID, p: Principal = Depends(staff_admins), conn: AsyncConnection = Depends(get_conn, scope="function")):
    """Reset password / resend credentials: a new one-time password (shown once, e-mailed when e-mail is set up),
    every session of that person ends, any lockout is cleared and they must choose a new password at sign-in."""
    return await _reset(conn, p, user_id, None)


@router.put("/users/{user_id}/password")
async def reset_password(user_id: UUID, body: PasswordIn, p: Principal = Depends(admin_only),
                         conn: AsyncConnection = Depends(get_conn, scope="function")):
    """Older form of reset-credentials that lets the admin choose the one-time password."""
    return await _reset(conn, p, user_id, body.temporaryPassword)


class EmailTestIn(BaseModel):
    to: EmailStr


@router.post("/email/test")
async def email_test(body: EmailTestIn, _: Principal = Depends(admin_only)):
    """Sends one e-mail now and says exactly what went wrong, to check the AF_EMAIL_* / AF_SMTP_* settings."""
    from ..config import get_settings
    from ..services import email as mail
    s = get_settings()
    info = {"backend": s.email_backend, "smtpHost": s.smtp_host, "smtpPort": s.smtp_port,
            "resetLink": s.reset_link_base, "uploadLink": s.verification_link_base}
    if s.email_backend in ("", "disabled"):
        return info | {"sent": False, "problem": "AF_EMAIL_BACKEND is disabled: set it to smtp."}
    try:
        await mail.send_email(str(body.to), "Ambulance First test e-mail",
                              "This is a test from your Ambulance First server. E-mail works.", raise_errors=True)
    except Exception as e:  # noqa: BLE001
        return info | {"sent": False, "problem": f"{type(e).__name__}: {e}"}
    return info | {"sent": True}
