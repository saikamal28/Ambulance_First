"""First-time setup of a real Ambulance First database. Adds no sample data.

Run once, after the schema and migrations/001_backend_support.sql are applied:

    python -m scripts.bootstrap --admin-email you@company.com --admin-name "Your Name"

It creates, only if missing:
  * the house provider row "Ambulance First Fleet" (Ops quotes and the company's own ambulances belong to it)
    and the setting house_provider_id that points at it;
  * the first Admin account, with a one-time password printed once (change it after signing in);
  * optionally the Operations desk phone, e-mail and hours (setting contact.operations), shown in the apps.

Everything else (drivers, ambulances, clinical staff, centres, the rate card) is entered in the Admin dashboard.
Safe to re-run: existing rows are left as they are. Reads AF_DATABASE_URL from the environment or backend/.env.
"""
import argparse
import asyncio
import json
import os
import secrets
import sys
from pathlib import Path

from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from app.dburl import as_async_url, connect_args, split_ssl  # noqa: E402
from app.security import hash_password  # noqa: E402

HOUSE_CODE = "ambulance-first-fleet"


def _database_url(arg: str | None) -> str:
    url = arg or os.environ.get("AF_DATABASE_URL")
    env = Path(__file__).resolve().parent.parent / ".env"
    if not url and env.exists():
        for line in env.read_text().splitlines():
            if line.strip().startswith("AF_DATABASE_URL="):
                url = line.split("=", 1)[1].strip().strip('"').strip("'")
    if not url:
        sys.exit("Set AF_DATABASE_URL (or put it in backend/.env), or pass --database-url")
    return url.replace("postgresql://", "postgresql+asyncpg://", 1)


async def bootstrap(url: str, admin_email: str, admin_name: str, city: str, ops_phone: str | None,
                    ops_email: str | None, ops_hours: str | None) -> None:
    clean, mode = split_ssl(as_async_url(url))
    eng = create_async_engine(clean, connect_args=connect_args(mode))
    try:
        async with eng.begin() as c:
            house = (await c.execute(text("""
                INSERT INTO af_providers (provider_name, provider_type, provider_group, provider_code, city, verification_status)
                VALUES ('Ambulance First Fleet', 'AMBULANCE_OPERATOR', 'ambulance_fleet', :code, :city, 'verified')
                ON CONFLICT (provider_code) WHERE provider_code IS NOT NULL DO UPDATE SET provider_code = EXCLUDED.provider_code
                RETURNING id"""), {"code": HOUSE_CODE, "city": city})).scalar_one()
            await c.execute(text("""
                INSERT INTO af_system_settings (setting_key, setting_value, description)
                VALUES ('house_provider_id', to_jsonb(CAST(:v AS text)), 'af_providers id of Ambulance First''s own fleet')
                ON CONFLICT (setting_key) DO NOTHING"""), {"v": str(house)})
            print(f"House provider: {house}")

            if ops_phone or ops_email or ops_hours:
                value = {k: v for k, v in {"phone": ops_phone, "email": ops_email, "hours": ops_hours}.items() if v}
                await c.execute(text("""
                    INSERT INTO af_system_settings (setting_key, setting_value, description)
                    VALUES ('contact.operations', CAST(:v AS jsonb), 'Operations desk contact shown in the apps')
                    ON CONFLICT (setting_key) DO UPDATE SET setting_value = EXCLUDED.setting_value"""),
                    {"v": json.dumps(value)})
                print("Operations contact saved.")

            email = admin_email.strip().lower()
            if (await c.execute(text("SELECT 1 FROM af_users WHERE lower(email) = :e"), {"e": email})).first():
                print(f"{email} already exists; no account created.")
                return
            password = secrets.token_urlsafe(12)
            uid = (await c.execute(text("""
                INSERT INTO af_users (full_name, email, account_status) VALUES (:n, :e, 'active') RETURNING id"""),
                {"n": admin_name.strip(), "e": email})).scalar_one()
            await c.execute(text("INSERT INTO af_user_roles (user_id, role_id) SELECT :u, id FROM af_roles WHERE role_code = 'admin'"),
                            {"u": uid})
            await c.execute(text("""INSERT INTO af_user_credentials (user_id, password_hash, must_change_password)
                VALUES (:u, :h, true)"""),
                            {"u": uid, "h": hash_password(password)})
            print(f"Admin account created: {email}")
            print(f"One-time password (shown once, change it after signing in): {password}")
    finally:
        await eng.dispose()


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--admin-email", required=True)
    ap.add_argument("--admin-name", required=True)
    ap.add_argument("--city", default="Hyderabad")
    ap.add_argument("--ops-phone", help="Operations desk phone shown in the apps, e.g. +91 40 1234 5678")
    ap.add_argument("--ops-email")
    ap.add_argument("--ops-hours", help="e.g. 24x7")
    ap.add_argument("--database-url")
    a = ap.parse_args()
    asyncio.run(bootstrap(_database_url(a.database_url), a.admin_email, a.admin_name, a.city, a.ops_phone, a.ops_email,
                          a.ops_hours))
