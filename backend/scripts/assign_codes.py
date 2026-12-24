"""Gives every driver, ambulance and provider that has no readable code one (AF-DRV-001, AF-AMB-001,
AF-PRV-001), so the apps and dashboards show codes instead of database UUIDs. New registrations get a code
automatically; run this once for records created before that.

    python -m scripts.assign_codes            # show what would change
    python -m scripts.assign_codes --apply    # write the codes

After --apply, drivers who are signed in should sign out of the Driver app and sign in again, because the
app identifies them by this code. Bookings, trips and allocations are linked by the database id, so nothing
else changes. Safe to run again: records that already have a code are left alone.
"""
import argparse
import asyncio
import sys
from pathlib import Path

from sqlalchemy import text

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from app.db import dispose_engine, engine  # noqa: E402

TABLES = [("af_drivers", "driver_code", "AF-DRV-", "full_name"),
          ("af_ambulances", "vehicle_code", "AF-AMB-", "registration_number"),
          ("af_providers", "provider_code", "AF-PRV-", "provider_name")]


async def main(apply: bool) -> None:
    async with engine().connect() as conn:
        for table, column, prefix, label in TABLES:
            n = (await conn.execute(text(f"""SELECT COALESCE(max(CAST(substring({column} FROM '([0-9]+)$') AS int)), 0)
                FROM {table} WHERE {column} LIKE :p"""), {"p": prefix + "%"})).scalar_one()
            rows = (await conn.execute(text(f"SELECT id, {label} FROM {table} WHERE {column} IS NULL OR {column} = '' "
                                            "ORDER BY created_at"))).all()
            for rid, name in rows:
                n += 1
                code = f"{prefix}{n:03d}"
                print(f"{table}: {name} -> {code}")
                if apply:
                    await conn.execute(text(f"UPDATE {table} SET {column} = :c, updated_at = now() WHERE id = :i"),
                                       {"c": code, "i": rid})
            if not rows:
                print(f"{table}: every record already has a code")
        if apply:
            await conn.commit()
            print("Codes saved. Drivers who are signed in should sign out and sign in again.")
        else:
            print("Nothing written. Run again with --apply to save these codes.")
    await dispose_engine()


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--apply", action="store_true", help="write the codes (default: only show them)")
    asyncio.run(main(ap.parse_args().apply))
