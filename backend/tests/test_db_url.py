"""AF_DATABASE_URL may carry ?ssl= or ?sslmode= (or neither); engine and LISTEN connection must both accept it."""
import asyncio
import os

import asyncpg
import pytest
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine

from app.config import Settings
from app.dburl import connect_args, normalise_ssl, split_ssl

SECRET = "x" * 40


@pytest.mark.parametrize("raw,mode", [
    ("disable", "disable"), ("false", "disable"), ("0", "disable"), ("off", "disable"),
    ("true", "require"), ("require", "require"), ("prefer", "prefer"), ("verify_full", "verify-full"), ("", None),
])
def test_normalise_ssl(raw, mode):
    assert normalise_ssl(raw) == mode


def test_unknown_ssl_value_is_refused():
    with pytest.raises(ValueError):
        normalise_ssl("maybe")


@pytest.mark.parametrize("query", ["?ssl=disable", "?sslmode=disable", "?sslmode=disable&application_name=af",
                                   "?SSL=false"])
def test_both_spellings_give_clean_urls(query):
    s = Settings(database_url="postgresql://u:p@localhost:5432/db" + query, jwt_secret=SECRET)
    assert s.db_ssl_mode == "disable"
    assert "ssl" not in s.engine_url.lower() and "ssl" not in s.listen_dsn.lower()
    assert s.engine_url.startswith("postgresql+asyncpg://u:p@localhost:5432/db")
    assert s.listen_dsn.startswith("postgresql://u:p@localhost:5432/db")
    if "application_name" in query:
        assert s.listen_dsn.endswith("?application_name=af")


def test_af_db_ssl_overrides_url():
    s = Settings(database_url="postgresql://u:p@h/db?sslmode=require", db_ssl="off", jwt_secret=SECRET)
    assert s.db_ssl_mode == "disable"
    s = Settings(database_url="postgresql://u:p@h/db", jwt_secret=SECRET)
    assert s.db_ssl_mode is None and connect_args(s.db_ssl_mode) == {}


def test_split_ssl_keeps_other_params():
    url, mode = split_ssl("postgresql+asyncpg://u:p@h/db?sslmode=verify-ca&command_timeout=5")
    assert mode == "verify-ca" and url == "postgresql+asyncpg://u:p@h/db?command_timeout=5"


@pytest.mark.skipif(not os.environ.get("AF_TEST_PG"), reason="needs AF_TEST_PG")
@pytest.mark.parametrize("query", ["?ssl=disable", "?sslmode=disable", "?sslmode=prefer", "?ssl=true", ""])
def test_engine_and_listener_connect(query):
    asyncio.run(_connect_both(query))


async def _connect_both(query):
    s = Settings(database_url=os.environ["AF_TEST_PG"] + query, jwt_secret=SECRET)
    eng = create_async_engine(s.engine_url, connect_args=connect_args(s.db_ssl_mode))
    try:
        async with eng.connect() as c:
            assert (await c.execute(text("SELECT 1"))).scalar_one() == 1
    finally:
        await eng.dispose()
    conn = await asyncpg.connect(s.listen_dsn, **connect_args(s.db_ssl_mode))
    try:
        await conn.add_listener("af_events", lambda *a: None)
        assert await conn.fetchval("SELECT 1") == 1
    finally:
        await conn.close()
