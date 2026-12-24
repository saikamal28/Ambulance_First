"""Errors from the apps and the dashboard, sent here instead of being shown in the browser console.

Release builds of the Flutter apps and the dashboard keep the console quiet: an unexpected error is replaced by a
friendly message for the user and reported to this endpoint, which writes it to the server log (logger af.client)
where the team can see it. No sign-in needed (a crash can happen before it); size and rate are limited per address.
"""
import logging
import time
from collections import deque

from fastapi import APIRouter, Request, Response
from pydantic import BaseModel, Field

from .auth import client_ip

router = APIRouter(prefix="/api/v1/public", tags=["public"])
log = logging.getLogger("af.client")

_PER_MINUTE = 20
_seen: dict[str, deque] = {}


class ClientError(BaseModel):
    app: str = Field(max_length=40)           # dashboard, customer, driver, provider, mobile
    message: str = Field(max_length=1000)
    stack: str | None = Field(default=None, max_length=4000)
    url: str | None = Field(default=None, max_length=500)
    version: str | None = Field(default=None, max_length=40)
    platform: str | None = Field(default=None, max_length=40)


def _allowed(ip: str) -> bool:
    now = time.monotonic()
    q = _seen.setdefault(ip, deque())
    while q and now - q[0] > 60:
        q.popleft()
    if len(q) >= _PER_MINUTE:
        return False
    q.append(now)
    if len(_seen) > 10000:  # keep memory bounded
        for k in [k for k, v in _seen.items() if not v][:5000]:
            _seen.pop(k, None)
    return True


@router.post("/client-errors", status_code=204)
async def report_client_error(body: ClientError, request: Request) -> Response:
    ip = client_ip(request) or "unknown"
    if _allowed(ip):
        log.warning("client error app=%s platform=%s version=%s url=%s ip=%s: %s\n%s", body.app, body.platform,
                    body.version, body.url, ip, body.message, body.stack or "")
    return Response(status_code=204)
