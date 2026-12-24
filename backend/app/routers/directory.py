from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncConnection

from ..db import get_conn
from ..deps import current_principal
from ..principal import Principal
from ..roles import STAFF_ROLES

router = APIRouter(prefix="/api/v1", tags=["directory"])


@router.get("/directory")
async def directory(p: Principal = Depends(current_principal), conn: AsyncConnection = Depends(get_conn, scope="function")):
    """Same shape as tests/fixtures/directory.json. Drivers and vehicles are for staff only;
    every signed-in user sees verified providers (customers pick one for home care)."""
    out: dict = {"providers": []}
    for r in (await conn.execute(text("""
            SELECT id, provider_code, provider_name, provider_group, provider_type, address, city, contact_phone
            FROM af_providers WHERE verification_status = 'verified'
              AND COALESCE(provider_group, '') NOT IN ('ambulance_fleet', 'operations')
            ORDER BY provider_name"""))).mappings():
        out["providers"].append({"id": r["provider_code"] or str(r["id"]), "name": r["provider_name"],
                                 "group": r["provider_group"], "category": r["provider_type"],
                                 "area": r["address"] or r["city"], "city": r["city"], "phone": r["contact_phone"]})
    if p.role in STAFF_ROLES:
        out["drivers"] = [{
            "id": r["driver_code"] or str(r["id"]), "name": r["full_name"], "phone": r["phone"],
            "vehicleId": r["vehicle_code"], "availability": r["availability_status"],
            "verification": r["verification_status"], "hasLogin": r["has_login"]} for r in (await conn.execute(text("""
            SELECT d.id, d.driver_code, d.full_name, d.phone, d.availability_status, d.verification_status,
                   COALESCE(a.vehicle_code, a.id::text) AS vehicle_code, (d.user_id IS NOT NULL) AS has_login
            FROM af_drivers d
            LEFT JOIN af_driver_ambulance_assignments da ON da.driver_id = d.id AND da.unassigned_at IS NULL
            LEFT JOIN af_ambulances a ON a.id = da.ambulance_id ORDER BY d.full_name"""))).mappings()]
        vehicles = []
        for r in (await conn.execute(text("""
                SELECT id, vehicle_code, registration_number, display_name, ambulance_type, base_location, base_city,
                       equipment_details, availability_status, verification_status FROM af_ambulances
                ORDER BY vehicle_code NULLS LAST, registration_number"""))).mappings():
            eq = r["equipment_details"] or {}
            vehicles.append({"id": r["vehicle_code"] or str(r["id"]), "vehicleNumber": r["registration_number"],
                             "name": r["display_name"], "tier": r["ambulance_type"],
                             "baseLocation": r["base_location"], "baseCity": r["base_city"],
                             "hasOxygen": bool(eq.get("oxygen")), "hasVentilator": bool(eq.get("ventilator")),
                             "hasCardiacMonitor": bool(eq.get("cardiac_monitor")),
                             "availability": r["availability_status"], "verification": r["verification_status"]})
        out["vehicles"] = vehicles
    return out
