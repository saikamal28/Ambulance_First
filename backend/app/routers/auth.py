import ipaddress
from datetime import UTC, datetime, timedelta
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request, status
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncConnection

from ..config import get_settings
from ..db import engine, get_conn
from ..deps import principal_allowing_password_change
from ..principal import Principal, known_roles, load_principal, user_roles
from ..roles import MOBILE_ROLES, ROLE_PRECEDENCE, Role
from ..security import (ahash_password, averify_password, create_access_token, needs_rehash, new_refresh_token,
                        sha256)
from ..services.email import password_reset_email, send_email
from ..services import throttle, user_store

router = APIRouter(prefix="/api/v1/auth", tags=["auth"])

# One message for unknown e-mail, wrong password, locked or inactive account: never reveal which e-mails exist.
BAD_LOGIN = "Email or password is incorrect"


class LoginIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=200)
    surface: Literal["mobile", "dashboard"]


class RefreshIn(BaseModel):
    refreshToken: str


class RegisterIn(BaseModel):
    fullName: str = Field(min_length=2, max_length=150)
    email: EmailStr
    phone: str = Field(min_length=6, max_length=20)
    password: str = Field(min_length=8, max_length=72)


class ForgotIn(BaseModel):
    email: EmailStr


class ResetIn(BaseModel):
    token: str = Field(min_length=20, max_length=200)
    newPassword: str = Field(min_length=8, max_length=72)


class PushTokenIn(BaseModel):
    refreshToken: str = Field(description="This phone's session, so the token goes to the right device")
    pushToken: str | None = Field(default=None, max_length=4096, description="FCM registration token; null stops pushes")
    platform: Literal["android", "ios", "web"] = "android"


class ChangePasswordIn(BaseModel):
    currentPassword: str
    newPassword: str = Field(min_length=8, max_length=72)


def client_ip(request: Request | None) -> str | None:
    """The peer address if it is a real IP (it is not behind some test clients or unix sockets)."""
    host = request.client.host if request and request.client else None
    try:
        return str(ipaddress.ip_address(host)) if host else None
    except ValueError:
        return None


async def _issue(conn: AsyncConnection, p: Principal, request: Request | None, replaces: UUID | None = None) -> dict:
    s = get_settings()
    access, ttl = create_access_token(user_id=str(p.user_id), role=p.role.value, surface=p.role.surface)
    refresh, refresh_hash = new_refresh_token()
    new_id = (await conn.execute(text(
        """INSERT INTO af_refresh_tokens (user_id, token_hash, surface, expires_at, user_agent, ip_address)
           VALUES (:u, :h, :s, now() + make_interval(days => :d), :ua, CAST(:ip AS inet)) RETURNING id"""),
        {"u": p.user_id, "h": refresh_hash, "s": p.role.surface, "d": s.refresh_token_days,
         "ua": request.headers.get("user-agent") if request else None,
         "ip": client_ip(request)})).scalar_one()
    if replaces:
        await conn.execute(text("UPDATE af_refresh_tokens SET revoked_at = now(), replaced_by = :n WHERE id = :o"),
                           {"n": new_id, "o": replaces})
        # the phone keeps its push token across session rotation
        await conn.execute(text("""UPDATE af_refresh_tokens n SET push_token = o.push_token, push_platform = o.push_platform,
            push_updated_at = o.push_updated_at FROM af_refresh_tokens o WHERE n.id = :n AND o.id = :o"""),
            {"n": new_id, "o": replaces})
    return {"accessToken": access, "refreshToken": refresh, "tokenType": "Bearer", "expiresIn": ttl, "user": p.public()}


def _pick_role(roles: list[Role], surface: str) -> Role | None:
    for r in ROLE_PRECEDENCE:
        if r in roles and r.surface == surface:
            return r
    return None


@router.post("/login")
async def login(body: LoginIn, request: Request):
    s = get_settings()
    ip = request.client.host if request.client else ""
    wait = await throttle.blocked(ip)
    if wait:
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, {"code": "TOO_MANY_ATTEMPTS",
                            "message": "Too many failed sign-ins from this network. Please try again in a few minutes."},
                            headers={"Retry-After": str(wait)})
    # The password check is slow on purpose (bcrypt). Hold no database connection while it runs, so many people
    # signing in at once cannot use up the connection pool that everyone else needs.
    async with engine().connect() as c:
        row = (await c.execute(text(
            """SELECT u.id, u.account_status, c.password_hash, c.failed_login_count, c.locked_until,
                 ARRAY(SELECT r.role_code::text FROM af_user_roles ur JOIN af_roles r ON r.id = ur.role_id
                       WHERE ur.user_id = u.id) AS roles
               FROM af_users u LEFT JOIN af_user_credentials c ON c.user_id = u.id
               WHERE lower(u.email) = lower(:e)"""), {"e": body.email})).first()
    ok = await averify_password(body.password, row.password_hash if row else None)
    if not ok:
        await throttle.failed(ip)
    async with engine().connect() as conn:
        return await _finish_login(conn, s, body, request, row, ok)


async def _finish_login(conn: AsyncConnection, s, body: "LoginIn", request: Request, row, ok: bool) -> dict:
    now = datetime.now(UTC)
    if row is None or row.password_hash is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, BAD_LOGIN)
    if row.locked_until and row.locked_until > now:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, BAD_LOGIN)
    if not ok:
        fails = row.failed_login_count + 1
        lock = now + timedelta(minutes=s.login_lock_minutes) if fails >= s.login_max_failures else None
        await conn.execute(text(
            "UPDATE af_user_credentials SET failed_login_count = :f, locked_until = :l, updated_at = now() WHERE user_id = :u"),
            {"f": 0 if lock else fails, "l": lock, "u": row.id})
        await conn.commit()  # keep the counter even though we raise
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, BAD_LOGIN)
    if row.account_status != "active":
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, BAD_LOGIN)

    roles = known_roles(row.roles)
    role = _pick_role(roles, body.surface)
    if role is None:
        other = "the mobile app" if any(r in MOBILE_ROLES for r in roles) else "the staff dashboard"
        raise HTTPException(status.HTTP_403_FORBIDDEN, {"code": "WRONG_SURFACE", "message": f"Please sign in on {other}."})
    p = await load_principal(conn, row.id, role)
    if p is None:
        raise HTTPException(status.HTTP_403_FORBIDDEN, {"code": "PROFILE_INCOMPLETE",
                            "message": "This account is not linked to a driver or provider record yet."})
    if needs_rehash(row.password_hash):  # stored at another bcrypt cost: upgrade it now that we know the password
        await conn.execute(text("UPDATE af_user_credentials SET password_hash = :h WHERE user_id = :u"),
                           {"h": await ahash_password(body.password), "u": row.id})
    await conn.execute(text(
        """WITH signed_in AS (UPDATE af_user_credentials SET failed_login_count = 0, locked_until = NULL,
               last_login_at = now() WHERE user_id = :u)
           INSERT INTO af_user_activity_logs (user_id, activity_type, module_name, ip_address, user_agent)
           VALUES (:u, 'LOGIN', :m, CAST(:ip AS inet), :ua)"""),
        {"u": row.id, "m": body.surface, "ip": client_ip(request),
         "ua": request.headers.get("user-agent")})
    out = await _issue(conn, p, request)
    await conn.commit()
    return out


@router.post("/refresh")
async def refresh(body: RefreshIn, request: Request, conn: AsyncConnection = Depends(get_conn, scope="function")):
    row = (await conn.execute(text(
        """SELECT t.id, t.user_id, t.surface, t.expires_at, t.revoked_at FROM af_refresh_tokens t
           WHERE t.token_hash = :h AND t.token_type = 'refresh' FOR UPDATE"""), {"h": sha256(body.refreshToken)})).first()
    if row is None or row.expires_at <= datetime.now(UTC):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Session expired, please sign in again")
    if row.revoked_at is not None:
        # A rotated token was reused: treat as theft and end every session of this user.
        await conn.execute(text("UPDATE af_refresh_tokens SET revoked_at = now() WHERE user_id = :u AND revoked_at IS NULL"),
                           {"u": row.user_id})
        await conn.commit()
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Session expired, please sign in again")
    role = _pick_role(await user_roles(conn, row.user_id), row.surface)
    p = await load_principal(conn, row.user_id, role) if role else None
    if p is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Session expired, please sign in again")
    out = await _issue(conn, p, request, replaces=row.id)
    await conn.commit()
    return out


@router.post("/logout", status_code=204)
async def logout(body: RefreshIn, conn: AsyncConnection = Depends(get_conn, scope="function")):
    await conn.execute(text("""UPDATE af_refresh_tokens SET revoked_at = now()
        WHERE token_hash = :h AND token_type = 'refresh' AND revoked_at IS NULL"""),
                       {"h": sha256(body.refreshToken)})


@router.put("/push-token", status_code=204)
async def set_push_token(body: PushTokenIn, p: Principal = Depends(principal_allowing_password_change),
                         conn: AsyncConnection = Depends(get_conn, scope="function")):
    """The phone's Firebase token, kept on its own sign-in session. Signing out stops pushes to it."""
    if body.pushToken:  # one phone, one session: the token leaves any older session that still had it
        await conn.execute(text("UPDATE af_refresh_tokens SET push_token = NULL WHERE push_token = :t AND token_hash <> :h"),
                           {"t": body.pushToken, "h": sha256(body.refreshToken)})
    n = (await conn.execute(text("""UPDATE af_refresh_tokens SET push_token = :t, push_platform = :pl, push_updated_at = now()
        WHERE token_hash = :h AND user_id = :u AND token_type = 'refresh' AND revoked_at IS NULL RETURNING id"""),
        {"t": body.pushToken, "pl": body.platform if body.pushToken else None, "h": sha256(body.refreshToken),
         "u": p.user_id})).scalar()
    if n is None:
        raise HTTPException(404, "Session not found; sign in again")
    await conn.commit()


@router.post("/logout-all", status_code=204)
async def logout_all(p: Principal = Depends(principal_allowing_password_change), conn: AsyncConnection = Depends(get_conn, scope="function")):
    await conn.execute(text("UPDATE af_refresh_tokens SET revoked_at = now() WHERE user_id = :u AND revoked_at IS NULL"),
                       {"u": p.user_id})


@router.get("/me")
async def me(p: Principal = Depends(principal_allowing_password_change), conn: AsyncConnection = Depends(get_conn, scope="function")):
    """The signed-in account, with what the Profile pages show (status, member since, last active)."""
    out = p.public()
    row = (await conn.execute(text("""SELECT u.account_status, u.created_at,
            (SELECT s.setting_value FROM af_system_settings s WHERE s.setting_key = :prefs) AS preferences,
            (SELECT max(t.issued_at) FROM af_refresh_tokens t WHERE t.user_id = u.id AND t.token_type = 'refresh') AS last_sign_in
        FROM af_users u WHERE u.id = :u"""),
        {"u": p.user_id, "prefs": user_store.key(p.user_id, user_store.PREFERENCES)})).first()
    if row:
        out |= {"accountStatus": row.account_status,
                "preferences": row.preferences or {},
                "memberSince": row.created_at.isoformat() if row.created_at else None,
                "lastActiveAt": row.last_sign_in.isoformat() if row.last_sign_in else None}
    return out


@router.post("/register", status_code=201)
async def register_customer(body: RegisterIn, request: Request, conn: AsyncConnection = Depends(get_conn, scope="function")):
    """Customer self sign-up from the mobile app. Staff, drivers and providers are created by an admin."""
    exists = (await conn.execute(text(
        """SELECT u.account_status, c.user_id IS NOT NULL AS has_password FROM af_users u
           LEFT JOIN af_user_credentials c ON c.user_id = u.id WHERE lower(u.email) = lower(:e)"""),
        {"e": body.email})).first()
    if exists and not exists.has_password:
        # e.g. Operations booked for this person by phone. Proving the e-mail through a reset link claims it.
        raise HTTPException(status.HTTP_409_CONFLICT, {"code": "ACCOUNT_NEEDS_PASSWORD",
                            "message": "We already have an account for this email. Use 'Forgot password' to set a password."})
    if exists:
        raise HTTPException(status.HTTP_409_CONFLICT, {"code": "ACCOUNT_EXISTS",
                            "message": "An account with this email already exists. Sign in instead."})
    uid = (await conn.execute(text(
        """INSERT INTO af_users (full_name, email, phone, account_status) VALUES (:n, lower(:e), :p, 'active') RETURNING id"""),
        {"n": body.fullName.strip(), "e": body.email, "p": body.phone.strip()})).scalar_one()
    await conn.execute(text("INSERT INTO af_customer_profiles (user_id) VALUES (:u)"), {"u": uid})
    await conn.execute(text(
        "INSERT INTO af_user_roles (user_id, role_id) SELECT :u, id FROM af_roles WHERE role_code = 'customer'"), {"u": uid})
    await conn.execute(text("INSERT INTO af_user_credentials (user_id, password_hash) VALUES (:u, :h)"),
                       {"u": uid, "h": await ahash_password(body.password)})
    p = await load_principal(conn, uid, Role.CUSTOMER)
    assert p is not None
    out = await _issue(conn, p, request)
    await conn.commit()
    return out


@router.post("/change-password", status_code=204)
async def change_password(body: ChangePasswordIn, p: Principal = Depends(principal_allowing_password_change),
                          conn: AsyncConnection = Depends(get_conn, scope="function")):
    """Also how a one-time password is replaced. Every session ends, so the app signs in again with the new one."""
    h = (await conn.execute(text("SELECT password_hash FROM af_user_credentials WHERE user_id = :u"),
                            {"u": p.user_id})).scalar()
    if not await averify_password(body.currentPassword, h):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Current password is incorrect")
    if body.newPassword == body.currentPassword:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Choose a password different from the current one")
    await conn.execute(text(
        """UPDATE af_user_credentials SET password_hash = :h, password_updated_at = now(), must_change_password = false,
           updated_at = now() WHERE user_id = :u"""), {"h": await ahash_password(body.newPassword), "u": p.user_id})
    await conn.execute(text("UPDATE af_refresh_tokens SET revoked_at = now() WHERE user_id = :u AND revoked_at IS NULL"),
                       {"u": p.user_id})


RESET_SENT = "If an account exists for this email, we have sent a link to reset the password."
RESET_INVALID = "This reset link has expired or was already used. Ask for a new one."


@router.post("/forgot-password", status_code=202)
async def forgot_password(body: ForgotIn, request: Request, background: BackgroundTasks,
                          conn: AsyncConnection = Depends(get_conn, scope="function")):
    """Always answers 202 with the same message, so it cannot be used to find out which e-mails exist."""
    s = get_settings()
    user = (await conn.execute(text(
        "SELECT id, full_name, email, account_status FROM af_users WHERE lower(email) = lower(:e)"),
        {"e": body.email})).first()
    if user is None or user.account_status not in ("active", "pending"):
        return {"message": RESET_SENT}
    recent = (await conn.execute(text(
        """SELECT count(*) FROM af_refresh_tokens WHERE user_id = :u AND token_type = 'reset'
           AND issued_at > now() - interval '1 hour'"""),
        {"u": user.id})).scalar_one()
    if recent >= s.reset_requests_per_hour:
        return {"message": RESET_SENT}
    token, token_hash = new_refresh_token()
    await conn.execute(text(
        """INSERT INTO af_refresh_tokens (user_id, token_type, token_hash, expires_at, ip_address, user_agent)
           VALUES (:u, 'reset', :h, now() + make_interval(mins => :m), CAST(:ip AS inet), :ua)"""),
        {"u": user.id, "h": token_hash, "m": s.reset_token_minutes, "ip": client_ip(request),
         "ua": request.headers.get("user-agent")})
    await conn.commit()
    sep = "&" if "?" in s.reset_link_base else "?"
    subject, text_body, html_body = password_reset_email(user.full_name, f"{s.reset_link_base}{sep}token={token}",
                                                         s.reset_token_minutes)
    background.add_task(send_email, user.email, subject, text_body, html_body)
    return {"message": RESET_SENT}


async def _valid_reset(conn: AsyncConnection, token: str, *, lock: bool = False):
    return (await conn.execute(text(
        """SELECT t.id, t.user_id, u.email, u.account_status FROM af_refresh_tokens t
           JOIN af_users u ON u.id = t.user_id
           WHERE t.token_hash = :h AND t.token_type = 'reset' AND t.revoked_at IS NULL AND t.expires_at > now()
             AND u.account_status IN ('active', 'pending')""" + (" FOR UPDATE OF t" if lock else "")),
        {"h": sha256(token)})).first()


@router.get("/reset-password/check")
async def check_reset_token(token: str, conn: AsyncConnection = Depends(get_conn, scope="function")):
    """Lets the reset page say "link expired" before the person types a new password."""
    row = await _valid_reset(conn, token)
    if row is None:
        return {"valid": False}
    name, _, domain = (row.email or "").partition("@")
    return {"valid": True, "email": f"{name[:2]}***@{domain}" if domain else None}


@router.post("/reset-password", status_code=204)
async def reset_password(body: ResetIn, conn: AsyncConnection = Depends(get_conn, scope="function")):
    row = await _valid_reset(conn, body.token, lock=True)
    if row is None:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, {"code": "RESET_LINK_INVALID", "message": RESET_INVALID})
    await conn.execute(text(
        """INSERT INTO af_user_credentials (user_id, password_hash) VALUES (:u, :h)
           ON CONFLICT (user_id) DO UPDATE SET password_hash = EXCLUDED.password_hash, password_updated_at = now(),
             failed_login_count = 0, locked_until = NULL, must_change_password = false, updated_at = now()"""),
        {"u": row.user_id, "h": await ahash_password(body.newPassword)})
    # this link, every other open link and every session of the user stop working
    await conn.execute(text("UPDATE af_refresh_tokens SET revoked_at = now() WHERE user_id = :u AND revoked_at IS NULL"),
                       {"u": row.user_id})
    if row.account_status == "pending":  # the e-mail is now proven: activate (e.g. booked earlier by phone)
        await conn.execute(text("UPDATE af_users SET account_status = 'active', updated_at = now() WHERE id = :u"),
                           {"u": row.user_id})
    await conn.execute(text(
        """INSERT INTO af_audit_logs (actor_user_id, action_type, entity_type, entity_id)
           VALUES (:u, 'PASSWORD_RESET', 'user', :e)"""), {"u": row.user_id, "e": str(row.user_id)})
    await conn.commit()
