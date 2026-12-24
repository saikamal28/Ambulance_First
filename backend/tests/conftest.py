"""Integration tests against a real PostgreSQL.

Each run creates a throwaway database, loads the DB team's schema dump, applies
migrations/001_backend_support.sql and seeds the test-only fixtures (tests/fixtures).

    AF_TEST_PG=postgresql://postgres@localhost:5432/postgres \
    AF_TEST_SCHEMA=/path/to/Ambulance_First_Schema.sql \
    AF_TEST_FIXTURES=/path/to/tests/fixtures \
    AF_TEST_APP_USER=af_backend:<password> \
    AF_TEST_REDIS=redis://localhost:6379/15 \
    pytest

AF_TEST_REDIS is optional: with it, driver GPS goes through Redis (the database is flushed first).

AF_TEST_APP_USER is optional: an existing login role. The API under test then connects as that role, with only the
rights migration section 10 grants, instead of as the database owner.
"""
import asyncio
import os
import re
import secrets
import subprocess
import tempfile
from pathlib import Path
from urllib.parse import urlsplit, urlunsplit

import pytest

ROOT = Path(__file__).resolve().parent.parent
ADMIN_URL = os.environ.get("AF_TEST_PG", "postgresql://postgres@localhost:5432/postgres")
SCHEMA = Path(os.environ.get("AF_TEST_SCHEMA", ROOT / "tests" / "Ambulance_First_Schema.sql"))
FIXTURES = Path(os.environ.get("AF_TEST_FIXTURES", ROOT / "tests" / "fixtures"))
APP_USER = os.environ.get("AF_TEST_APP_USER", "")


def _with_db(url: str, db: str) -> str:
    parts = urlsplit(url)
    return urlunsplit(parts._replace(path="/" + db))


def _psql(url: str, sql: str) -> None:
    subprocess.run(["psql", url, "-q", "-v", "ON_ERROR_STOP=1"], input=sql, text=True, check=True,
                   stdout=subprocess.DEVNULL)


def _portable_dump(sql: str) -> str:
    """The dump comes from pg_dump 18. Drop the bits older psql/servers reject; they change no tables."""
    sql = re.sub(r"^\\(un)?restrict .*$", "", sql, flags=re.M)
    sql = re.sub(r"^SET transaction_timeout = 0;$", "", sql, flags=re.M)
    sql = sql.replace("CREATE SCHEMA public;", "").replace("COMMENT ON SCHEMA public IS 'standard public schema';", "")
    return sql


@pytest.fixture(scope="session")
def database_url():
    name = "af_test_" + secrets.token_hex(4)
    _psql(ADMIN_URL, f"CREATE DATABASE {name};")
    url = _with_db(ADMIN_URL, name)
    try:
        _psql(url, _portable_dump(SCHEMA.read_text()))
        for migration in sorted((ROOT / "migrations").glob("0*.sql")):
            _psql(url, migration.read_text())
        from tests.seed_test_data import seed
        asyncio.run(seed(url.replace("postgresql://", "postgresql+asyncpg://", 1), FIXTURES))
        yield url
    finally:
        _psql(ADMIN_URL, f"DROP DATABASE IF EXISTS {name} WITH (FORCE);")


@pytest.fixture(scope="session")
def client(database_url):
    app_url = database_url
    if APP_USER:
        parts = urlsplit(database_url)
        app_url = urlunsplit(parts._replace(netloc=f"{APP_USER}@{parts.hostname}:{parts.port or 5432}"))
    os.environ["AF_DATABASE_URL"] = app_url
    os.environ["AF_JWT_SECRET"] = secrets.token_urlsafe(48)
    os.environ["AF_LOGIN_MAX_FAILURES"] = "5"
    os.environ["AF_PUBLIC_CACHE_SECONDS"] = "0"
    os.environ["AF_EMAIL_BACKEND"] = "memory"
    os.environ["AF_PASSWORD_RESET_URL"] = "https://dash.test/reset-password"
    os.environ["AF_STORAGE_DIR"] = tempfile.mkdtemp(prefix="af_storage_")
    os.environ["AF_RAZORPAY_WEBHOOK_SECRET"] = "whsec_test_only"
    os.environ["AF_GEO_PROVIDER"] = "off"  # no map lookups from tests; test_route_distance fakes the provider
    os.environ.pop("AF_RAZORPAY_KEY_ID", None)
    os.environ.pop("AF_FCM_PROJECT_ID", None)
    # Live GPS: AF_TEST_REDIS=redis://localhost:6379/15 runs the suite with Redis; unset = PostgreSQL only.
    if os.environ.get("AF_TEST_REDIS"):
        os.environ["AF_REDIS_URL"] = os.environ["AF_TEST_REDIS"]
        import redis
        redis.Redis.from_url(os.environ["AF_TEST_REDIS"]).flushdb()
    else:
        os.environ.pop("AF_REDIS_URL", None)
    from app.config import get_settings
    get_settings.cache_clear()
    from fastapi.testclient import TestClient

    from app.main import create_app
    with TestClient(create_app()) as c:
        yield c


@pytest.fixture(scope="session")
def db(database_url):
    """Synchronous helper to inspect tables from a test."""
    def query(sql: str) -> list[str]:
        out = subprocess.run(["psql", database_url, "-At", "-F", "|", "-c", sql], text=True, check=True,
                             capture_output=True).stdout
        return [line for line in out.splitlines() if line]
    return query




def login(client, email: str, password: str, surface: str) -> dict:
    r = client.post("/api/v1/auth/login", json={"email": email, "password": password, "surface": surface})
    assert r.status_code == 200, r.text
    return r.json()


@pytest.fixture(scope="session")
def tokens(client):
    accounts = {
        "customer": ("customer@ambulancefirst.com", "User@123", "mobile"),
        "driver": ("driver@ambulancefirst.com", "Driver@123", "mobile"),
        "driver2": ("maya.driver@ambulancefirst.com", "Driver@123", "mobile"),
        "driver3": ("arjun.driver@ambulancefirst.com", "Driver@123", "mobile"),
        "nurse": ("nurse@ambulancefirst.com", "Provider@123", "mobile"),
        "doctor": ("provider@ambulancefirst.com", "Provider@123", "mobile"),
        "ops": ("ops@ambulancefirst.com", "Ops@123", "dashboard"),
        "supervisor": ("supervisor@ambulancefirst.com", "Ops@123", "dashboard"),
        "admin": ("admin@ambulancefirst.com", "Admin@123", "dashboard"),
    }
    return {k: login(client, *v) for k, v in accounts.items()}


@pytest.fixture
def as_(client, tokens):
    def headers(who: str) -> dict:
        return {"Authorization": f"Bearer {tokens[who]['accessToken']}"}
    return headers
