"""Per-address limit on failed sign-ins (password guessing across many accounts from one place).

Only failures count, so many people behind one mobile-network address who type their password correctly are never
slowed down. Counts live in Redis when AF_REDIS_URL is set (shared by every worker and server), otherwise in this
worker's memory. The per-account lockout in auth.py stays as it is.
"""
import logging
import time

from ..config import get_settings
from . import live_location

log = logging.getLogger("af.throttle")
_local: dict[str, tuple[int, float]] = {}


def _key(ip: str) -> str:
    return f"af:loginfail:{ip}"


async def blocked(ip: str) -> int:
    """Seconds until this address may try again, or 0."""
    s = get_settings()
    if s.login_ip_max_failures <= 0 or not ip:
        return 0
    if live_location.configured():
        try:
            r = live_location.client()
            n = await r.get(_key(ip))
            if n is not None and int(n) >= s.login_ip_max_failures:
                return max(1, await r.ttl(_key(ip)))
            return 0
        except Exception:  # noqa: BLE001 - never block sign-in because Redis is down
            log.exception("redis throttle read failed")
            return 0
    n, until = _local.get(ip, (0, 0.0))
    if until <= time.time():
        return 0
    return max(1, int(until - time.time())) if n >= s.login_ip_max_failures else 0


async def failed(ip: str) -> None:
    s = get_settings()
    if s.login_ip_max_failures <= 0 or not ip:
        return
    window = s.login_ip_window_minutes * 60
    if live_location.configured():
        try:
            r = live_location.client()
            n = await r.incr(_key(ip))
            if n == 1:
                await r.expire(_key(ip), window)
            return
        except Exception:  # noqa: BLE001
            log.exception("redis throttle write failed")
            return
    now = time.time()
    n, until = _local.get(ip, (0, 0.0))
    _local[ip] = (1, now + window) if until <= now else (n + 1, until)
    if len(_local) > 50_000:  # forget expired entries so memory stays small
        for k in [k for k, (_, u) in _local.items() if u <= now]:
            _local.pop(k, None)
