"""Sign-in accounts that an admin creates for staff, drivers and providers.

The server makes a one-time password, stores only its hash with must_change_password = true, returns it once to
the admin who created the account, and e-mails it when e-mail is set up. Until the person changes it, the API
answers every call except sign-in, /auth/me, change-password and sign-out with 403 PASSWORD_CHANGE_REQUIRED.
"""
import secrets
from urllib.parse import urlsplit, urlunsplit
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy import text

from ..config import get_settings
from ..security import ahash_password
from .email import _esc, send_email

_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789"   # no 0/O, 1/l/I


def one_time_password() -> str:
    """Easy to read aloud, hard to guess: 'Af-' + 12 random characters + '9!' (meets every password rule)."""
    return "Af-" + "".join(secrets.choice(_ALPHABET) for _ in range(12)) + "9!"


def sign_in_place(role_code: str) -> str:
    """Where this person signs in, for the e-mail and the admin's screen."""
    if role_code in ("driver", "provider", "customer"):
        return "the Ambulance First mobile app"
    parts = urlsplit(get_settings().reset_link_base)
    return urlunsplit(parts._replace(path="/staff/sign-in", query="", fragment=""))


async def create_login(conn, *, name: str, email: str, phone: str | None, role_code: str,
                       password: str | None = None) -> tuple[UUID, str]:
    """New af_users row with one role and a one-time password. Returns (user id, password)."""
    if (await conn.execute(text("SELECT 1 FROM af_users WHERE lower(email) = lower(:e)"), {"e": email})).first():
        raise HTTPException(409, "An account with this email already exists")
    uid = (await conn.execute(text("""INSERT INTO af_users (full_name, email, phone, account_status)
        VALUES (:n, lower(:e), :p, 'active') RETURNING id"""), {"n": name, "e": email, "p": phone})).scalar_one()
    n = (await conn.execute(text("INSERT INTO af_user_roles (user_id, role_id) SELECT :u, id FROM af_roles WHERE role_code = :c"),
                            {"u": uid, "c": role_code})).rowcount
    if n != 1:
        raise HTTPException(500, f"Role {role_code} is missing from af_roles")
    password = await set_one_time_password(conn, uid, password)
    return uid, password


async def set_one_time_password(conn, user_id: UUID, password: str | None = None) -> str:
    """Give an account a new one-time password, unlock it and end its sessions. Returns the password."""
    password = password or one_time_password()
    await conn.execute(text("""INSERT INTO af_user_credentials (user_id, password_hash, must_change_password)
        VALUES (:u, :h, true) ON CONFLICT (user_id) DO UPDATE SET password_hash = EXCLUDED.password_hash,
        must_change_password = true, failed_login_count = 0, locked_until = NULL, password_updated_at = now(),
        updated_at = now()"""), {"u": user_id, "h": await ahash_password(password)})
    await conn.execute(text("UPDATE af_refresh_tokens SET revoked_at = now() WHERE user_id = :u AND revoked_at IS NULL"),
                       {"u": user_id})
    return password


def emails_enabled() -> bool:
    return get_settings().email_backend != "disabled"


async def send_credentials(*, name: str, email: str, password: str, role_code: str, reset: bool = False) -> bool:
    """E-mail the sign-in details (call after commit). Returns True when e-mail is switched on."""
    if not emails_enabled():
        return False
    where = sign_in_place(role_code)
    what = "Your Ambulance First password was reset" if reset else "Your Ambulance First account"
    text_body = (
        f"Hello {name},\n\n"
        + ("An administrator reset your Ambulance First password.\n" if reset
           else "An Ambulance First account has been created for you.\n")
        + f"\nSign in on {where} with:\n  Email: {email}\n  One-time password: {password}\n\n"
        "You will be asked to choose your own password the first time you sign in. "
        "This one-time password stops working after that.\n\n"
        "If you were not expecting this, contact your Ambulance First administrator.\n\nAmbulance First"
    )
    html_body = (
        f"<p>Hello {_esc(name)},</p>"
        + ("<p>An administrator reset your Ambulance First password.</p>" if reset
           else "<p>An Ambulance First account has been created for you.</p>")
        + f"<p>Sign in on <strong>{_esc(where)}</strong> with:</p>"
        f"<p>Email: <strong>{_esc(email)}</strong><br>One-time password: "
        f"<strong style=\"font-family:monospace;font-size:16px\">{_esc(password)}</strong></p>"
        "<p>You will be asked to choose your own password the first time you sign in. "
        "This one-time password stops working after that.</p>"
        "<p>If you were not expecting this, contact your Ambulance First administrator.</p><p>Ambulance First</p>"
    )
    await send_email(email, what, text_body, html_body)
    return True


def credentials_out(email: str, password: str, role_code: str, emailed: bool) -> dict:
    """What the admin's screen shows once."""
    return {"email": email, "temporaryPassword": password, "emailed": emailed, "signInAt": sign_in_place(role_code),
            "mustChangePassword": True}
