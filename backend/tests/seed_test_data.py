"""TEST DATA ONLY: loads tests/fixtures (test accounts, drivers, vehicles, providers) into a throw-away
database for the automated tests and the live API tests. The passwords (User@123, Driver@123, ...) are
public in the repo. Never run it against a real database: the apps show only real data.

    python -m tests.seed_test_data --fixtures tests/fixtures --database-url postgresql://...

Safe to re-run: existing rows (matched by code or e-mail) are left as they are.
"""
import argparse
import asyncio
import json
import os
import sys
from pathlib import Path

from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from app.dburl import as_async_url, connect_args, split_ssl  # noqa: E402
from app.security import hash_password  # noqa: E402

HOUSE_CODE = "ambulance-first-fleet"
ROLE_FOR = {"CUSTOMER": "customer", "DRIVER": "driver", "PROVIDER": "provider", "OPERATOR": "operator",
            "SUPERVISOR": "supervisor", "ADMIN": "admin"}


async def seed(url: str, fixtures: Path) -> None:
    directory = json.loads((fixtures / "directory.json").read_text())
    accounts = json.loads((fixtures / "accounts.json").read_text())["accounts"]
    city = directory.get("city", "Hyderabad")
    clean, mode = split_ssl(as_async_url(url))
    eng = create_async_engine(clean, connect_args=connect_args(mode))
    async with eng.begin() as c:
        x = lambda sql, **kw: c.execute(text(sql), kw)  # noqa: E731

        house = (await x("""INSERT INTO af_providers (provider_name, provider_type, provider_group, provider_code, city,
                 verification_status) VALUES ('Ambulance First Fleet', 'AMBULANCE_OPERATOR', 'ambulance_fleet', :c, :city, 'verified')
                 ON CONFLICT (provider_code) WHERE provider_code IS NOT NULL DO UPDATE SET provider_name = EXCLUDED.provider_name
                 RETURNING id""", c=HOUSE_CODE, city=city)).scalar_one()
        await x("""INSERT INTO af_system_settings (setting_key, setting_value, description)
                   VALUES ('house_provider_id', to_jsonb(CAST(:v AS text)), 'af_providers id of Ambulance First''s own fleet')
                   ON CONFLICT (setting_key) DO UPDATE SET setting_value = EXCLUDED.setting_value""", v=str(house))

        prov_ids = {}
        for pr in directory["providers"]:
            prov_ids[pr["id"]] = (await x("""INSERT INTO af_providers (provider_name, provider_type, provider_group, provider_code,
                address, city, contact_phone, verification_status) VALUES (:n, :t, :g, :c, :a, :city, :ph, 'verified')
                ON CONFLICT (provider_code) WHERE provider_code IS NOT NULL DO UPDATE SET provider_name = EXCLUDED.provider_name
                RETURNING id""", n=pr["name"], t=pr["category"], g=pr["group"], c=pr["id"], a=pr.get("area"),
                city=city, ph=pr.get("phone"))).scalar_one()
            if pr["group"] == "rehabilitation":
                await x("""INSERT INTO af_rehabilitation_centers (provider_id, center_name, address, city, contact_phone,
                    verification_status, is_published)
                    SELECT :p, :n, :a, :city, :ph, 'verified', true
                    WHERE NOT EXISTS (SELECT 1 FROM af_rehabilitation_centers WHERE provider_id = :p)""",
                        p=prov_ids[pr["id"]], n=pr["name"], a=pr.get("area") or city, city=city, ph=pr.get("phone"))

        veh_ids = {}
        for v in directory["vehicles"]:
            eq = json.dumps({"oxygen": v.get("hasOxygen", False), "ventilator": v.get("hasVentilator", False),
                             "cardiac_monitor": v.get("hasCardiacMonitor", False)})
            veh_ids[v["id"]] = (await x("""INSERT INTO af_ambulances (provider_id, registration_number, ambulance_type,
                vehicle_code, display_name, base_location, base_city, equipment_details, availability_status,
                verification_status) VALUES (:p, :reg, :t, :c, :n, :bl, :bc, CAST(:eq AS jsonb), 'available', 'verified')
                ON CONFLICT (registration_number) DO UPDATE SET vehicle_code = EXCLUDED.vehicle_code RETURNING id""",
                p=house, reg=v["vehicleNumber"], t=v["tier"], c=v["id"], n=v.get("name"), bl=v.get("baseLocation"),
                bc=v.get("baseCity", city), eq=eq)).scalar_one()

        drv_ids = {}
        for d in directory["drivers"]:
            did = (await x("SELECT id FROM af_drivers WHERE driver_code = :c", c=d["id"])).scalar()
            if did is None:
                did = (await x("""INSERT INTO af_drivers (provider_id, full_name, phone, driver_code, availability_status,
                    verification_status) VALUES (:p, :n, :ph, :c, 'available', 'verified') RETURNING id""",
                    p=house, n=d["name"], ph=d.get("phone", ""), c=d["id"])).scalar_one()
            drv_ids[d["id"]] = did
            if d.get("vehicleId") in veh_ids:
                await x("""INSERT INTO af_driver_ambulance_assignments (driver_id, ambulance_id)
                    SELECT :d, :a WHERE NOT EXISTS (SELECT 1 FROM af_driver_ambulance_assignments
                    WHERE (driver_id = :d OR ambulance_id = :a) AND unassigned_at IS NULL)""", d=did, a=veh_ids[d["vehicleId"]])

        hashes: dict[str, str] = {}
        for a in accounts:
            if (await x("SELECT 1 FROM af_users WHERE lower(email) = lower(:e)", e=a["email"])).first():
                continue
            role = "registrar" if a.get("adminRole") == "Registrar" else ROLE_FOR[a["role"]]
            uid = (await x("""INSERT INTO af_users (full_name, email, phone, account_status) VALUES (:n, lower(:e), :p, 'active')
                RETURNING id""", n=a["name"], e=a["email"], p=a.get("phone"))).scalar_one()
            await x("INSERT INTO af_user_roles (user_id, role_id) SELECT :u, id FROM af_roles WHERE role_code = :r", u=uid, r=role)
            hashes.setdefault(a["password"], hash_password(a["password"]))
            await x("INSERT INTO af_user_credentials (user_id, password_hash) VALUES (:u, :h)", u=uid, h=hashes[a["password"]])
            if role == "customer":
                await x("INSERT INTO af_customer_profiles (user_id, customer_code) VALUES (:u, :c)", u=uid, c=a.get("subjectId"))
            elif role == "driver" and a["subjectId"] in drv_ids:
                await x("UPDATE af_drivers SET user_id = :u WHERE id = :d AND user_id IS NULL", u=uid, d=drv_ids[a["subjectId"]])
            elif role == "provider" and a["subjectId"] in prov_ids:
                await x("INSERT INTO af_provider_members (provider_id, user_id, member_role) VALUES (:p, :u, :r)",
                        p=prov_ids[a["subjectId"]], u=uid,
                        r="staff" if a.get("providerRole") == "orgStaff" else "practitioner")
    await eng.dispose()
    print(f"Seeded {len(directory['providers'])} providers, {len(directory['vehicles'])} vehicles, "
          f"{len(directory['drivers'])} drivers and {len(accounts)} accounts (existing rows kept).")


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--fixtures", type=Path, required=True, help="path to tests/fixtures")
    ap.add_argument("--database-url", default=os.environ.get("AF_DATABASE_URL"))
    args = ap.parse_args()
    if not args.database_url:
        sys.exit("Set AF_DATABASE_URL or pass --database-url")
    url = args.database_url.replace("postgresql://", "postgresql+asyncpg://", 1)
    asyncio.run(seed(url, args.fixtures))
