import logging
from contextlib import asynccontextmanager

from uuid import uuid4

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from asyncpg.exceptions import DataError
from sqlalchemy import text
from sqlalchemy.exc import DBAPIError
from sqlalchemy.exc import TimeoutError as PoolTimeout

from .config import get_settings, production_problems
from .db import dispose_engine, engine, warm_up
from .routers import (account, client_errors, admin, app_data, auth, bookings, directory, documents, field_ops, fleet, geo, money, ops, payments,
                      provider_ops, realtime, registry, reviews, visit_hours)
from .schema_check import SchemaNotReady, check_schema
from .services import microcache
from .services.realtime import hub

log = logging.getLogger("af")


@asynccontextmanager
async def lifespan(_: FastAPI):
    errors, warnings = production_problems(get_settings())
    for w in warnings:
        log.warning("production setting: %s", w)
    if errors:
        for e in errors:
            log.error("production setting: %s", e)
        raise RuntimeError("AF_ENVIRONMENT=production but the settings above are unsafe; fix them and restart.")
    async with engine().connect() as conn:
        try:
            await check_schema(conn)
        except SchemaNotReady as e:
            log.error("%s", e)
            await dispose_engine()
            raise
    try:
        await warm_up()
    except Exception:
        log.warning("could not open spare database connections at start-up; they open on demand")
    await hub.start()
    yield
    await hub.stop()
    await dispose_engine()


_SECURITY_HEADERS = [(b"x-content-type-options", b"nosniff"), (b"x-frame-options", b"DENY"),
                     (b"referrer-policy", b"no-referrer"), (b"permissions-policy", b"camera=(), microphone=(), geolocation=()")]


class SecurityHeaders:
    """Adds standard security headers to every HTTP answer (plain ASGI, so WebSockets and speed are unaffected).
    Strict-Transport-Security is added when the request came over HTTPS (directly or via the proxy's X-Forwarded-Proto)."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        https = scope.get("scheme") == "https" or (b"x-forwarded-proto", b"https") in scope.get("headers", [])
        writes = scope.get("method") not in ("GET", "HEAD", "OPTIONS")

        async def wrapped(msg):
            if msg["type"] == "http.response.start":
                if writes and msg.get("status", 500) < 400:
                    # A saved change (fare, visit hours, contact, staff) may alter a cached public answer: drop this
                    # worker's copies at once. Other workers and servers refresh within public_cache_seconds.
                    microcache.forget()
                names = {k.lower() for k, _ in msg.get("headers", [])}
                extra = [(k, v) for k, v in _SECURITY_HEADERS if k not in names]
                if https:
                    extra.append((b"strict-transport-security", b"max-age=31536000; includeSubDomains"))
                msg["headers"] = [*msg.get("headers", []), *extra]
            await send(msg)
        await self.app(scope, receive, wrapped)


_JSON_BODY_MAX = 2 * 1024 * 1024  # the largest real request (a full page of Operations records) is far below this


class BodyLimit:
    """Refuses a request body that is too large before it fills the server's memory. nginx does this on the production
    server; this covers a server that is reached directly or through a tunnel."""

    def __init__(self, app, upload_max: int):
        self.app = app
        self.upload_max = upload_max

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or scope["method"] in ("GET", "HEAD", "OPTIONS"):
            return await self.app(scope, receive, send)
        headers = dict(scope["headers"])
        upload = headers.get(b"content-type", b"").lower().startswith(b"multipart/form-data")
        limit = self.upload_max if upload else _JSON_BODY_MAX
        too_large = {"code": "TOO_LARGE", "message": "This is too large to send. Shorten the text or choose a smaller file."}
        length = headers.get(b"content-length", b"")
        if length.isdigit() and int(length) > limit:
            return await JSONResponse(status_code=413, content={"detail": too_large})(scope, receive, send)
        got = 0

        async def counted():  # a body sent in pieces has no length up front
            nonlocal got
            msg = await receive()
            got += len(msg.get("body", b""))
            if got > limit:
                raise HTTPException(413, too_large)
            return msg
        await self.app(scope, counted, send)


def busy() -> JSONResponse:
    return JSONResponse(status_code=503, headers={"Retry-After": "5"}, content={"detail": {
        "code": "BUSY", "message": "Ambulance First is very busy right now. Please try again in a few seconds."}})


def create_app() -> FastAPI:
    s = get_settings()
    docs = s.api_docs
    app = FastAPI(title="Ambulance First API", version="0.1.0", lifespan=lifespan, debug=False,
                  docs_url="/docs" if docs else None, redoc_url="/redoc" if docs else None,
                  openapi_url="/openapi.json" if docs else None,
                  description="Backend for the Customer, Driver and Provider apps and the Operations and Admin "
                              "dashboards. Bookings follow the af.booking/v1 contract.")
    app.add_middleware(BodyLimit, upload_max=(s.upload_max_mb + 2) * 1024 * 1024)
    if s.cors_origins or s.cors_allow_localhost:
        app.add_middleware(CORSMiddleware, allow_origins=s.cors_origins, allow_credentials=False,
                           allow_origin_regex=r"^http://(localhost|127\.0\.0\.1)(:\d+)?$" if s.cors_allow_localhost else None,
                           allow_methods=["GET", "POST", "PATCH", "PUT", "DELETE"],
                           allow_headers=["Authorization", "Content-Type"],
                           max_age=7200)  # browsers ask permission once, not before every call
    # Lists are JSON text and shrink to about a tenth: this matters on phones and through a tunnel.
    app.add_middleware(GZipMiddleware, minimum_size=1000, compresslevel=5)
    app.add_middleware(SecurityHeaders)
    for r in (auth.router, bookings.router, fleet.router, directory.router, admin.router, reviews.router, ops.router, registry.router,
              app_data.router, geo.router, field_ops.router, documents.router, payments.router, provider_ops.router, realtime.router,
              visit_hours.router, money.router, account.router, client_errors.router):
        app.include_router(r)

    @app.exception_handler(Exception)
    async def unexpected_error(request: Request, exc: Exception):
        """Never send a stack trace or internal detail to a user: log it here with a reference they can quote."""
        ref = uuid4().hex[:10].upper()
        log.exception("unexpected error ref=%s %s %s", ref, request.method, request.url.path)
        return JSONResponse(status_code=500, content={"detail": {
            "code": "SERVER_ERROR", "reference": ref,
            "message": f"Something went wrong on our side. Please try again. If it keeps happening, quote {ref}."}})

    @app.exception_handler(DBAPIError)
    async def refused_by_database(request: Request, exc: DBAPIError):
        """A value the database refused is the sender's mistake (4xx), not a server fault. Everything else stays a 500."""
        if exc.connection_invalidated:  # the database was restarted a moment ago; the next try gets a new connection
            log.error("the database connection was lost during %s %s", request.method, request.url.path)
            return busy()
        state = str(getattr(exc.orig, "sqlstate", None) or getattr(exc.orig, "pgcode", None) or "")
        if state == "23505":
            answer = (409, "ALREADY_EXISTS", "This is already in use by another record. Check the code, email or number and try again.")
        elif state == "23503":
            answer = (409, "LINKED_RECORD", "This refers to a record that does not exist, or that other records still use.")
        elif state in ("40001", "40P01", "55P03"):
            answer = (409, "BUSY", "Someone else was changing this at the same moment. Please try again.")
        elif state in ("23502", "23514") or state.startswith("22") or isinstance(exc.orig, DataError):
            answer = (422, "INVALID_VALUE", "One of the values is missing, too long or not allowed. Check what you entered and try again.")
        else:
            return await unexpected_error(request, exc)
        log.warning("database refused %s %s (%s)", request.method, request.url.path, state or type(exc.orig).__name__)
        return JSONResponse(status_code=answer[0], content={"detail": {"code": answer[1], "message": answer[2]}})

    @app.exception_handler(RequestValidationError)
    async def invalid_request(_: Request, exc: RequestValidationError):
        """FastAPI's normal answer without a copy of what was sent, which can be a password or very large."""
        return JSONResponse(status_code=422, content={"detail": [
            {k: e[k] for k in ("type", "loc", "msg")} for e in exc.errors()]})

    @app.exception_handler(PoolTimeout)
    async def too_busy(request: Request, _exc: PoolTimeout):
        """Every database connection stayed in use for the whole wait: say so instead of "something went wrong"."""
        log.error("no free database connection for %s %s", request.method, request.url.path)
        return busy()

    @app.get("/health", tags=["health"])
    async def health():
        async with engine().connect() as conn:
            await conn.execute(text("SELECT 1"))
        return {"status": "ok"}

    return app


app = create_app()
