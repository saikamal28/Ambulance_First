"""A few seconds of in-memory caching for public answers that are the same for every user (Operations contact and
fares, the Home Care provider list). At thousands of users these are asked for constantly; serving them from memory
for 5 s saves a database round trip per request and changes nothing anyone can notice: a change shows up within 5 s.
Each worker has its own copy; nothing personal is ever cached here."""
import asyncio
import time
from collections.abc import Awaitable, Callable

from ..config import get_settings
from ..db import engine

_store: dict[str, tuple[float, object]] = {}
_locks: dict[str, asyncio.Lock] = {}


async def cached(key: str, ttl: float, build: Callable[..., Awaitable[object]]):
    ttl = min(ttl, get_settings().public_cache_seconds)
    if ttl <= 0:
        async with engine().connect() as conn:
            return await build(conn)
    hit = _store.get(key)
    if hit and hit[0] > time.monotonic():
        return hit[1]
    lock = _locks.setdefault(key, asyncio.Lock())
    async with lock:  # one rebuild at a time, the others wait for it instead of all hitting the database
        hit = _store.get(key)
        if hit and hit[0] > time.monotonic():
            return hit[1]
        async with engine().connect() as conn:
            value = await build(conn)
        _store[key] = (time.monotonic() + ttl, value)
        return value


def forget(prefix: str = "") -> None:
    for k in [k for k in _store if k.startswith(prefix)]:
        _store.pop(k, None)
