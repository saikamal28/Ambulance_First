"""Works out the pickup -> destination distance for bookings saved before migration 003, or whose typed
address could not be found at the time. Looks up missing coordinates first.

    python -m scripts.backfill_routes            # every open booking without a distance
    python -m scripts.backfill_routes --all      # also completed and cancelled ones

Reads AF_* settings (database, AF_GEO_PROVIDER) from the environment or backend/.env, like the API.
The public OpenStreetMap servers allow about one lookup a second, so this pauses between bookings.
"""
import argparse
import asyncio
import sys
from pathlib import Path

from sqlalchemy import text

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from app.db import dispose_engine, engine  # noqa: E402
from app.services import bookings as svc  # noqa: E402


async def main(include_closed: bool) -> None:
    where = "route_distance_km IS NULL AND destination_address IS NOT NULL"
    if not include_closed:
        where += " AND workflow_status NOT IN ('COMPLETED', 'CANCELLED', 'CARE_COMPLETED')"
    async with engine().connect() as conn:
        ids = [r[0] for r in (await conn.execute(text(f"SELECT id FROM af_service_requests WHERE {where}"))).all()]
        print(f"{len(ids)} booking(s) without a distance")
        for rid in ids:
            loaded = await svc.load_one(conn, rid)
            if loaded is None:
                continue
            b = loaded[0]
            await svc.refresh_route(conn, rid, b)
            await conn.execute(text("UPDATE af_service_requests SET revision = revision + 1, updated_at = now() "
                                    "WHERE id = :r"), {"r": rid})
            await svc.notify_booking(conn, rid)
            await conn.commit()
            after = await svc.load_one(conn, rid)
            route = (after[0].get("route") if after else None) or {}
            print(f"  {b['reference']}: {route.get('distanceKm', 'not found')} km ({route.get('source', '-')})")
            await asyncio.sleep(1.1)
    await dispose_engine()


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--all", action="store_true", help="include completed and cancelled bookings")
    asyncio.run(main(ap.parse_args().all))
