import asyncio
import hashlib
import secrets
from datetime import UTC, datetime, timedelta

import bcrypt
import jwt

from .config import get_settings

# bcrypt only reads the first 72 bytes; refuse longer passwords instead of silently truncating.
MAX_PASSWORD_BYTES = 72
_DUMMY: dict[int, bytes] = {}


def _dummy_hash() -> bytes:
    """A hash at the configured cost, so a sign-in for an unknown e-mail takes as long as a real one."""
    rounds = _rounds()
    if rounds not in _DUMMY:
        _DUMMY[rounds] = bcrypt.hashpw(b"timing-equaliser", bcrypt.gensalt(rounds=rounds))
    return _DUMMY[rounds]


DEFAULT_ROUNDS = 10


def _rounds() -> int:
    try:
        return get_settings().bcrypt_rounds
    except Exception:  # noqa: BLE001 - scripts and test seeding hash before the API settings exist
        return DEFAULT_ROUNDS


def hash_password(password: str) -> str:
    raw = password.encode()
    if len(raw) > MAX_PASSWORD_BYTES:
        raise ValueError("Password is too long")
    return bcrypt.hashpw(raw, bcrypt.gensalt(rounds=_rounds())).decode()


def needs_rehash(hashed: str | None) -> bool:
    """True when a stored hash uses a different cost than AF_BCRYPT_ROUNDS (it is re-hashed at the next sign-in)."""
    try:
        return bool(hashed) and int(hashed.split("$")[2]) != _rounds()
    except (IndexError, ValueError):
        return False


# bcrypt is deliberately slow CPU work. Run it off the event loop so one worker keeps serving other requests while
# people sign in, and cap how many run at once per worker so a sign-in storm cannot starve everything else.
_HASH_SLOTS: asyncio.Semaphore | None = None


def _slots() -> asyncio.Semaphore:
    global _HASH_SLOTS
    if _HASH_SLOTS is None:
        _HASH_SLOTS = asyncio.Semaphore(max(1, get_settings().hash_concurrency))
    return _HASH_SLOTS


async def ahash_password(password: str) -> str:
    async with _slots():
        return await asyncio.to_thread(hash_password, password)


async def averify_password(password: str, hashed: str | None) -> bool:
    async with _slots():
        return await asyncio.to_thread(verify_password, password, hashed)


def verify_password(password: str, hashed: str | None) -> bool:
    raw = password.encode()[:MAX_PASSWORD_BYTES]
    if not hashed:
        bcrypt.checkpw(raw, _dummy_hash())  # same cost whether or not the account exists
        return False
    try:
        return bcrypt.checkpw(raw, hashed.encode())
    except ValueError:
        return False


def create_access_token(*, user_id: str, role: str, surface: str) -> tuple[str, int]:
    s = get_settings()
    now = datetime.now(UTC)
    ttl = s.access_token_minutes * 60
    claims = {
        "sub": user_id,
        "role": role,
        "surface": surface,
        "iss": s.jwt_issuer,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(seconds=ttl)).timestamp()),
        "typ": "access",
    }
    return jwt.encode(claims, s.jwt_secret, algorithm="HS256"), ttl


def decode_access_token(token: str) -> dict:
    s = get_settings()
    claims = jwt.decode(token, s.jwt_secret, algorithms=["HS256"], issuer=s.jwt_issuer,
                        options={"require": ["exp", "sub", "role"]})
    if claims.get("typ") != "access":
        raise jwt.InvalidTokenError("not an access token")
    return claims


def new_refresh_token() -> tuple[str, str]:
    """Returns (token for the client, sha256 hex stored in af_refresh_tokens)."""
    token = secrets.token_urlsafe(48)
    return token, sha256(token)


def sha256(value: str) -> str:
    return hashlib.sha256(value.encode()).hexdigest()
