import asyncio
import time
from collections.abc import AsyncIterator
from uuid import uuid4

from sqlalchemy import event, exc
from sqlalchemy.ext.asyncio import AsyncConnection, AsyncEngine, create_async_engine

from .config import get_settings
from .dburl import connect_args

_engine: AsyncEngine | None = None

# A connection used within this many seconds is taken to be alive. Testing it before every request cost two extra
# round trips each time, which is most of the wait when the database is on another machine.
IDLE_CHECK_SECONDS = 20


def _check_idle_connections(e: AsyncEngine) -> None:
    """Tests a connection only after it has been idle, so a database restart is still noticed."""
    @event.listens_for(e.sync_engine, "checkin")
    def checkin(_dbapi_conn, record):
        record.info["used_at"] = time.monotonic()

    @event.listens_for(e.sync_engine, "checkout")
    def checkout(dbapi_conn, record, _proxy):
        used = record.info.get("used_at")
        if used is None or time.monotonic() - used < IDLE_CHECK_SECONDS:
            return
        try:
            e.sync_engine.dialect.do_ping(dbapi_conn)
        except Exception as err:
            raise exc.DisconnectionError() from err  # the pool opens a new one


async def warm_up(connections: int = 4) -> None:
    """Opens a few connections at start-up, so the first person to sign in does not wait for them."""
    async def one(ready: asyncio.Barrier) -> None:
        async with engine().connect():
            await ready.wait()  # hold it until all are open, otherwise they would share one

    n = min(connections, get_settings().db_pool_size)
    ready = asyncio.Barrier(n)
    async with asyncio.timeout(15):
        await asyncio.gather(*(one(ready) for _ in range(n)))


def engine() -> AsyncEngine:
    global _engine
    if _engine is None:
        s = get_settings()
        args = connect_args(s.db_ssl_mode)
        # A runaway query is stopped by the database instead of holding a connection and CPU forever.
        args["server_settings"] = {"statement_timeout": str(s.db_statement_timeout_ms),
                                   "idle_in_transaction_session_timeout": "60000", "application_name": "af-api",
                                   "jit": "off"}  # JIT compiling costs more than it saves on short queries
        if s.db_pgbouncer:
            # PgBouncer does not pass these on: set them on the role instead (deploy/README.md):
            # ALTER ROLE af_backend SET statement_timeout = '15s'; ... SET jit = off;
            args.pop("server_settings")
            # PgBouncer in transaction mode cannot keep prepared statements between transactions.
            args["statement_cache_size"] = 0
            args["prepared_statement_cache_size"] = 0
            args["prepared_statement_name_func"] = lambda: f"__af_{uuid4().hex}__"
        _engine = create_async_engine(s.engine_url, pool_size=s.db_pool_size, max_overflow=s.db_max_overflow,
                                      pool_timeout=30, pool_recycle=1800, pool_use_lifo=True, connect_args=args)
        _check_idle_connections(_engine)
    return _engine


async def dispose_engine() -> None:
    global _engine
    if _engine is not None:
        await _engine.dispose()
        _engine = None


async def get_conn() -> AsyncIterator[AsyncConnection]:
    """One connection per request. Anything left open is rolled back on error and committed on success.
    Always use it as Depends(get_conn, scope="function"): the commit then happens BEFORE the response is sent. With
    the default scope FastAPI commits after the answer has gone out, so a client that acts on the answer at once
    (for example signs in right after changing the password) could still read the old data."""
    async with engine().connect() as conn:
        try:
            yield conn
        except BaseException:
            if conn.in_transaction():
                await conn.rollback()
            raise
        else:
            if conn.in_transaction():
                await conn.commit()
