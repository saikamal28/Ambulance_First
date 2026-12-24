from collections.abc import Callable
from uuid import UUID

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.ext.asyncio import AsyncConnection

from .db import get_conn
from .principal import Principal, load_principal
from .roles import Role
from .security import decode_access_token

_bearer = HTTPBearer(auto_error=False)


def unauthorized(detail: str = "Not signed in") -> HTTPException:
    return HTTPException(status.HTTP_401_UNAUTHORIZED, detail=detail, headers={"WWW-Authenticate": "Bearer"})


async def principal_from_token(conn: AsyncConnection, token: str) -> Principal:
    try:
        claims = decode_access_token(token)
        role = Role(claims["role"])
        user_id = UUID(claims["sub"])
    except (jwt.PyJWTError, ValueError, KeyError):
        raise unauthorized("Session expired or invalid") from None
    p = await load_principal(conn, user_id, role)
    if p is None:
        raise unauthorized("Account is not active for this role")
    return p


def password_change_required() -> HTTPException:
    return HTTPException(status.HTTP_403_FORBIDDEN, detail={
        "code": "PASSWORD_CHANGE_REQUIRED",
        "message": "Choose a new password to replace your one-time password before you continue."})


async def principal_allowing_password_change(
    creds: HTTPAuthorizationCredentials | None = Depends(_bearer),
    conn: AsyncConnection = Depends(get_conn, scope="function"),
) -> Principal:
    """The signed-in user even while they still have a one-time password (for /auth/me, change-password, sign-out)."""
    if creds is None or creds.scheme.lower() != "bearer":
        raise unauthorized()
    return await principal_from_token(conn, creds.credentials)


async def current_principal(p: Principal = Depends(principal_allowing_password_change)) -> Principal:
    if p.must_change_password:
        raise password_change_required()
    return p


def require_roles(*roles: Role) -> Callable[..., Principal]:
    allowed = set(roles)

    async def dep(p: Principal = Depends(current_principal)) -> Principal:
        if p.role not in allowed:
            raise HTTPException(status.HTTP_403_FORBIDDEN, detail="Your role cannot do this")
        return p

    return dep
