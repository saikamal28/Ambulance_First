"""Admin registry: ambulances, drivers and providers (real af_* rows that Operations and the apps use),
plus the audit log and payments for the Admin dashboard."""
import json
from datetime import date
from typing import Any, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncConnection

from ..db import get_conn
from ..deps import require_roles
from ..services import accounts, fares
from ..principal import Principal
from ..roles import Role
from ..services.bookings import as_uuid, house_provider_id, iso, num

router = APIRouter(prefix="/api/v1/admin", tags=["admin registry"])
registry = require_roles(Role.ADMIN, Role.REGISTRAR)
readers = require_roles(Role.ADMIN, Role.REGISTRAR, Role.SUPERVISOR, Role.OPERATOR)

Tier = Literal["BASIC", "BLS", "ALS", "ICU", "VENTILATOR", "NEONATAL", "MORTUARY", "AIR", "TRAIN"]
Verification = Literal["pending", "under_review", "verified", "rejected", "suspended"]


async def _audit(conn, p: Principal, action: str, entity: str, entity_id: str, old: Any, new: Any) -> None:
    await conn.execute(text("""INSERT INTO af_audit_logs (actor_user_id, action_type, entity_type, entity_id, old_data, new_data)
        VALUES (:u, :a, :t, :i, CAST(:o AS jsonb), CAST(:n AS jsonb))"""),
        {"u": p.user_id, "a": action, "t": entity, "i": entity_id,
         "o": json.dumps(old, default=str) if old is not None else None, "n": json.dumps(new, default=str)})


async def _find(conn, table: str, code_col: str, ref: str) -> UUID:
    u = as_uuid(ref)
    row = (await conn.execute(text(f"SELECT id FROM {table} WHERE {code_col} = :r OR (CAST(:u AS uuid) IS NOT NULL AND id = CAST(:u AS uuid))"),
                              {"r": ref, "u": str(u) if u else None})).scalar()
    if row is None:
        raise HTTPException(404, "Not found")
    return row


# ------------------------------------------------------------------ ambulances
class AmbulanceIn(BaseModel):
    vehicleCode: str | None = Field(default=None, max_length=30)
    registrationNumber: str | None = Field(default=None, min_length=4, max_length=30)
    tier: Tier | None = None
    displayName: str | None = Field(default=None, max_length=120)
    make: str | None = Field(default=None, max_length=100)
    model: str | None = Field(default=None, max_length=100)
    year: int | None = Field(default=None, ge=1980, le=2100)
    baseLocation: str | None = Field(default=None, max_length=150)
    baseCity: str | None = Field(default=None, max_length=100)
    hasOxygen: bool | None = None
    hasVentilator: bool | None = None
    hasCardiacMonitor: bool | None = None
    providerId: str | None = None
    availability: Literal["available", "unavailable", "on_trip", "maintenance"] | None = None
    verification: Verification | None = None
    reason: str | None = Field(default=None, max_length=1000, description="why the status changes; kept in the audit log")


_AMB_SQL = """
    SELECT a.id, a.vehicle_code, a.registration_number, a.ambulance_type, a.display_name, a.vehicle_make, a.vehicle_model,
           a.manufacturing_year, a.base_location, a.base_city, a.equipment_details, a.availability_status,
           a.verification_status, a.created_at, a.updated_at, p.provider_name, p.provider_code,
           d.id AS driver_uuid, d.driver_code, d.full_name AS driver_name, d.phone AS driver_phone,
           (SELECT count(*) FROM af_trip_assignments ta JOIN af_trips t ON t.assignment_id = ta.id
             WHERE ta.ambulance_id = a.id AND t.trip_status = 'completed') AS completed_trips
    FROM af_ambulances a LEFT JOIN af_providers p ON p.id = a.provider_id
    LEFT JOIN af_driver_ambulance_assignments da ON da.ambulance_id = a.id AND da.unassigned_at IS NULL
    LEFT JOIN af_drivers d ON d.id = da.driver_id"""


def _amb(r) -> dict:
    eq = r["equipment_details"] or {}
    return {"id": r["vehicle_code"] or str(r["id"]), "uuid": str(r["id"]), "vehicleCode": r["vehicle_code"],
            "registrationNumber": r["registration_number"], "tier": r["ambulance_type"], "displayName": r["display_name"],
            "make": r["vehicle_make"], "model": r["vehicle_model"], "year": r["manufacturing_year"],
            "baseLocation": r["base_location"], "baseCity": r["base_city"], "hasOxygen": bool(eq.get("oxygen")),
            "hasVentilator": bool(eq.get("ventilator")), "hasCardiacMonitor": bool(eq.get("cardiac_monitor")),
            "availability": r["availability_status"], "verification": r["verification_status"],
            "providerName": r["provider_name"], "providerId": r["provider_code"],
            "driverId": r["driver_code"] or (str(r["driver_uuid"]) if r["driver_uuid"] else None),
            "driverName": r["driver_name"], "driverPhone": r["driver_phone"],
            "completedTrips": r["completed_trips"], "createdAt": iso(r["created_at"]), "updatedAt": iso(r["updated_at"])}


async def _next_code(conn: AsyncConnection, table: str, column: str, prefix: str) -> str:
    """Next readable code (AF-DRV-001, AF-AMB-001, AF-PRV-001) so screens never have to show a UUID."""
    n = (await conn.execute(text(f"""SELECT COALESCE(max(CAST(substring({column} FROM '([0-9]+)$') AS int)), 0)
        FROM {table} WHERE {column} LIKE :p"""), {"p": prefix + "%"})).scalar_one()
    return f"{prefix}{n + 1:03d}"


@router.get("/ambulances")
async def list_ambulances(_: Principal = Depends(readers), conn: AsyncConnection = Depends(get_conn, scope="function")):
    rows = (await conn.execute(text(_AMB_SQL + " ORDER BY a.created_at DESC"))).mappings()
    return {"ambulances": [_amb(r) for r in rows]}


async def _one_ambulance(conn, aid: UUID) -> dict:
    return _amb((await conn.execute(text(_AMB_SQL + " WHERE a.id = :a"), {"a": aid})).mappings().one())


@router.post("/ambulances", status_code=201)
async def create_ambulance(body: AmbulanceIn, p: Principal = Depends(registry), conn: AsyncConnection = Depends(get_conn, scope="function")):
    if not body.registrationNumber or not body.tier:
        raise HTTPException(422, "registrationNumber and tier are required")
    if (await conn.execute(text("SELECT 1 FROM af_ambulances WHERE upper(registration_number) = upper(:r)"),
                           {"r": body.registrationNumber})).first():
        raise HTTPException(409, "An ambulance with this registration number already exists")
    provider = await _find(conn, "af_providers", "provider_code", body.providerId) if body.providerId \
        else await house_provider_id(conn)
    eq = {"oxygen": bool(body.hasOxygen), "ventilator": bool(body.hasVentilator), "cardiac_monitor": bool(body.hasCardiacMonitor)}
    aid = (await conn.execute(text("""INSERT INTO af_ambulances (provider_id, registration_number, ambulance_type, vehicle_make,
            vehicle_model, manufacturing_year, equipment_details, availability_status, verification_status, vehicle_code,
            display_name, base_location, base_city)
        VALUES (:p, upper(:r), :t, :mk, :md, :y, CAST(:eq AS jsonb), :av, :v, :c, :dn, :bl, :bc) RETURNING id"""),
        {"p": provider, "r": body.registrationNumber, "t": body.tier, "mk": body.make, "md": body.model, "y": body.year,
         "eq": json.dumps(eq), "av": body.availability or "unavailable", "v": body.verification or "pending",
         "c": body.vehicleCode or await _next_code(conn, "af_ambulances", "vehicle_code", "AF-AMB-"),
         "dn": body.displayName or f"{body.tier} ambulance {body.registrationNumber.upper()}",
         "bl": body.baseLocation, "bc": body.baseCity})).scalar_one()
    out = await _one_ambulance(conn, aid)
    await _audit(conn, p, "AMBULANCE_REGISTERED", "ambulance", str(aid), None, out)
    await conn.commit()
    return out


@router.put("/ambulances/{ref}")
async def update_ambulance(ref: str, body: AmbulanceIn, p: Principal = Depends(registry),
                           conn: AsyncConnection = Depends(get_conn, scope="function")):
    aid = await _find(conn, "af_ambulances", "vehicle_code", ref)
    before = await _one_ambulance(conn, aid)
    cols = {"registration_number": body.registrationNumber, "ambulance_type": body.tier, "display_name": body.displayName,
            "vehicle_make": body.make, "vehicle_model": body.model, "manufacturing_year": body.year,
            "base_location": body.baseLocation, "base_city": body.baseCity, "availability_status": body.availability,
            "verification_status": body.verification, "vehicle_code": body.vehicleCode}
    sets = {k: v for k, v in cols.items() if v is not None}
    eq = {k: v for k, v in {"oxygen": body.hasOxygen, "ventilator": body.hasVentilator,
                             "cardiac_monitor": body.hasCardiacMonitor}.items() if v is not None}
    parts = [f"{k} = :{k}" for k in sets]
    if eq:
        parts.append("equipment_details = equipment_details || CAST(:eq AS jsonb)")
    if parts:
        await conn.execute(text(f"UPDATE af_ambulances SET {', '.join(parts)}, updated_at = now() WHERE id = :id"),
                           sets | {"id": aid, "eq": json.dumps(eq)})
    after = await _one_ambulance(conn, aid)
    await _audit(conn, p, "AMBULANCE_UPDATED", "ambulance", str(aid), before,
                 after | ({"reason": body.reason.strip()} if body.reason and body.reason.strip() else {}))
    await conn.commit()
    return after


# ------------------------------------------------------------------ drivers
class DriverIn(BaseModel):
    driverCode: str | None = Field(default=None, max_length=30)
    fullName: str | None = Field(default=None, min_length=2, max_length=150)
    phone: str | None = Field(default=None, min_length=6, max_length=20)
    licenceNumber: str | None = Field(default=None, max_length=100)
    licenceExpiry: date | None = None
    providerId: str | None = None
    verification: Verification | None = None
    ambulanceId: str | None = Field(default=None, description="vehicle code or id; empty string unassigns")
    # Optional login for the Driver app
    email: EmailStr | None = None
    temporaryPassword: str | None = Field(default=None, min_length=8, max_length=72)


_DRV_SQL = """
    SELECT d.id, d.driver_code, d.full_name, d.phone, d.licence_number, d.licence_expiry, d.availability_status,
           d.verification_status, d.created_at, d.updated_at, d.user_id, u.email, u.account_status, p.provider_name,
           a.vehicle_code, a.registration_number, a.id AS amb_uuid,
           (SELECT round(avg(tr.review_rating)::numeric, 2) FROM af_trips tr JOIN af_trip_assignments tra ON tra.id = tr.assignment_id
             WHERE tra.driver_id = d.id AND tr.review_rating IS NOT NULL AND NOT tr.review_hidden) AS rating,
            (SELECT count(*) FROM af_trips tr JOIN af_trip_assignments tra ON tra.id = tr.assignment_id
             WHERE tra.driver_id = d.id AND tr.review_rating IS NOT NULL AND NOT tr.review_hidden) AS rating_count,
           (SELECT count(*) FROM af_trip_assignments ta JOIN af_trips t ON t.assignment_id = ta.id
             WHERE ta.driver_id = d.id AND t.trip_status = 'completed') AS completed_trips
    FROM af_drivers d LEFT JOIN af_users u ON u.id = d.user_id LEFT JOIN af_providers p ON p.id = d.provider_id
    LEFT JOIN af_driver_ambulance_assignments da ON da.driver_id = d.id AND da.unassigned_at IS NULL
    LEFT JOIN af_ambulances a ON a.id = da.ambulance_id"""


def _drv(r) -> dict:
    return {"id": r["driver_code"] or str(r["id"]), "uuid": str(r["id"]), "driverCode": r["driver_code"],
            "fullName": r["full_name"], "phone": r["phone"], "licenceNumber": r["licence_number"],
            "licenceExpiry": iso(r["licence_expiry"]), "availability": r["availability_status"],
            "verification": r["verification_status"], "email": r["email"], "accountStatus": r["account_status"],
            "userId": str(r["user_id"]) if r["user_id"] else None, "providerName": r["provider_name"],
            "ambulanceId": r["vehicle_code"] or (str(r["amb_uuid"]) if r["amb_uuid"] else None),
            "ambulanceRegistration": r["registration_number"], "averageRating": num(r["rating"]) or 0,
            "ratingCount": r["rating_count"], "completedTrips": r["completed_trips"],
            "createdAt": iso(r["created_at"]), "updatedAt": iso(r["updated_at"])}


@router.get("/drivers")
async def list_drivers(_: Principal = Depends(readers), conn: AsyncConnection = Depends(get_conn, scope="function")):
    rows = (await conn.execute(text(_DRV_SQL + " ORDER BY d.created_at DESC"))).mappings()
    return {"drivers": [_drv(r) for r in rows]}


async def _one_driver(conn, did: UUID) -> dict:
    return _drv((await conn.execute(text(_DRV_SQL + " WHERE d.id = :d"), {"d": did})).mappings().one())


async def _assign(conn, p: Principal, did: UUID, ambulance_ref: str) -> None:
    on_trip = (await conn.execute(text("SELECT availability_status FROM af_drivers WHERE id = :d"), {"d": did})).scalar()
    if on_trip == "on_trip":
        raise HTTPException(409, "The driver is on a trip; change the ambulance after the trip")
    await conn.execute(text("""UPDATE af_driver_ambulance_assignments SET unassigned_at = now()
        WHERE driver_id = :d AND unassigned_at IS NULL"""), {"d": did})
    if ambulance_ref:
        aid = await _find(conn, "af_ambulances", "vehicle_code", ambulance_ref)
        await conn.execute(text("""UPDATE af_driver_ambulance_assignments SET unassigned_at = now()
            WHERE ambulance_id = :a AND unassigned_at IS NULL"""), {"a": aid})
        await conn.execute(text("""INSERT INTO af_driver_ambulance_assignments (driver_id, ambulance_id, assigned_by)
            VALUES (:d, :a, :u)"""), {"d": did, "a": aid, "u": p.user_id})


async def _driver_login(conn, did: UUID, name: str, phone: str, email: str, password: str | None) -> str:
    uid, password = await accounts.create_login(conn, name=name, email=email, phone=phone, role_code="driver",
                                                password=password)
    await conn.execute(text("UPDATE af_drivers SET user_id = :u WHERE id = :d"), {"u": uid, "d": did})
    return password


async def _with_credentials(out: dict, name: str, email: str, password: str | None, role_code: str) -> dict:
    """After commit: e-mail the new login and add the one-time password to the response (shown once)."""
    if password:
        emailed = await accounts.send_credentials(name=name, email=email, password=password, role_code=role_code)
        out["credentials"] = accounts.credentials_out(email.lower(), password, role_code, emailed)
    return out


@router.post("/drivers", status_code=201)
async def create_driver(body: DriverIn, p: Principal = Depends(registry), conn: AsyncConnection = Depends(get_conn, scope="function")):
    if not body.fullName or not body.phone:
        raise HTTPException(422, "fullName and phone are required")
    provider = await _find(conn, "af_providers", "provider_code", body.providerId) if body.providerId \
        else await house_provider_id(conn)
    did = (await conn.execute(text("""INSERT INTO af_drivers (provider_id, full_name, phone, licence_number, licence_expiry,
            verification_status, driver_code) VALUES (:p, :n, :ph, :l, :le, :v, :c) RETURNING id"""),
        {"p": provider, "n": body.fullName, "ph": body.phone, "l": body.licenceNumber, "le": body.licenceExpiry,
         "v": body.verification or "pending",
         "c": body.driverCode or await _next_code(conn, "af_drivers", "driver_code", "AF-DRV-")})).scalar_one()
    password = None
    if body.email:
        password = await _driver_login(conn, did, body.fullName, body.phone, body.email, body.temporaryPassword)
    if body.ambulanceId:
        await _assign(conn, p, did, body.ambulanceId)
    out = await _one_driver(conn, did)
    await _audit(conn, p, "DRIVER_REGISTERED", "driver", str(did), None, out)
    await conn.commit()
    return await _with_credentials(out, body.fullName, body.email or "", password, "driver")


@router.put("/drivers/{ref}")
async def update_driver(ref: str, body: DriverIn, p: Principal = Depends(registry), conn: AsyncConnection = Depends(get_conn, scope="function")):
    did = await _find(conn, "af_drivers", "driver_code", ref)
    before = await _one_driver(conn, did)
    cols = {"full_name": body.fullName, "phone": body.phone, "licence_number": body.licenceNumber,
            "licence_expiry": body.licenceExpiry, "verification_status": body.verification, "driver_code": body.driverCode}
    sets = {k: v for k, v in cols.items() if v is not None}
    if sets:
        await conn.execute(text(f"UPDATE af_drivers SET {', '.join(f'{k} = :{k}' for k in sets)}, updated_at = now() WHERE id = :id"),
                           sets | {"id": did})
    if body.ambulanceId is not None:
        await _assign(conn, p, did, body.ambulanceId)
    password = None
    if body.email and not before["email"]:  # first Driver app login for this driver
        password = await _driver_login(conn, did, body.fullName or before["fullName"], body.phone or before["phone"],
                                       body.email, body.temporaryPassword)
    after = await _one_driver(conn, did)
    await _audit(conn, p, "DRIVER_UPDATED", "driver", str(did), before, after)
    await conn.commit()
    return await _with_credentials(after, after["fullName"], body.email or "", password, "driver")


# ------------------------------------------------------------------ providers
class ProviderIn(BaseModel):
    providerCode: str | None = Field(default=None, max_length=80)
    name: str | None = Field(default=None, min_length=2, max_length=200)
    providerType: str | None = Field(default=None, max_length=50)
    group: Literal["doctor", "nurse", "lab", "attendant", "dietitian", "equipment", "rehabilitation"] | None = None
    contactName: str | None = Field(default=None, max_length=150)
    contactEmail: EmailStr | None = None
    contactPhone: str | None = Field(default=None, max_length=20)
    address: str | None = None
    city: str | None = Field(default=None, max_length=100)
    state: str | None = Field(default=None, max_length=100)
    registrationNumber: str | None = Field(default=None, max_length=100)
    verification: Verification | None = None
    # Provider app sign-in for the contact person (contactEmail), with a one-time password returned once.
    createLogin: bool = False


_PRV_SQL = """SELECT p.*, (SELECT count(*) FROM af_provider_members m WHERE m.provider_id = p.id AND m.is_active) AS members,
    (SELECT count(*) FROM af_care_requests c WHERE c.selected_provider_id = p.id) AS requests,
    (SELECT count(*) FROM af_care_requests c WHERE c.selected_provider_id = p.id AND c.provider_response = 'ACCEPTED') AS accepted
    FROM af_providers p"""


def _prv(r) -> dict:
    return {"id": r["provider_code"] or str(r["id"]), "uuid": str(r["id"]), "providerCode": r["provider_code"],
            "name": r["provider_name"], "providerType": r["provider_type"], "group": r["provider_group"],
            "contactName": r["contact_name"], "contactEmail": r["contact_email"], "contactPhone": r["contact_phone"],
            "address": r["address"], "city": r["city"], "state": r["state"], "registrationNumber": r["registration_number"],
            "verification": r["verification_status"], "members": r["members"], "careRequests": r["requests"],
            "careAccepted": r["accepted"], "createdAt": iso(r["created_at"]), "updatedAt": iso(r["updated_at"])}


@router.get("/providers")
async def list_providers(_: Principal = Depends(readers), conn: AsyncConnection = Depends(get_conn, scope="function")):
    rows = (await conn.execute(text(_PRV_SQL + """ WHERE COALESCE(p.provider_group, '') NOT IN ('ambulance_fleet', 'operations')
        ORDER BY p.created_at DESC"""))).mappings()
    return {"providers": [_prv(r) for r in rows]}


@router.post("/providers", status_code=201)
async def create_provider(body: ProviderIn, p: Principal = Depends(registry), conn: AsyncConnection = Depends(get_conn, scope="function")):
    if not body.name or not body.providerType:
        raise HTTPException(422, "name and providerType are required")
    pid = (await conn.execute(text("""INSERT INTO af_providers (provider_name, provider_type, provider_group, contact_name,
            contact_email, contact_phone, address, city, state, registration_number, verification_status, provider_code)
        VALUES (:n, :t, :g, :cn, :ce, :cp, :a, :c, :s, :r, :v, :code) RETURNING id"""),
        {"n": body.name, "t": body.providerType, "g": body.group, "cn": body.contactName, "ce": body.contactEmail,
         "cp": body.contactPhone, "a": body.address, "c": body.city, "s": body.state, "r": body.registrationNumber,
         "v": body.verification or "pending",
         "code": body.providerCode or await _next_code(conn, "af_providers", "provider_code", "AF-PRV-")})).scalar_one()
    password = None
    if body.createLogin:
        if not body.contactEmail:
            raise HTTPException(422, "contactEmail is required to create a Provider app login")
        uid, password = await accounts.create_login(conn, name=body.contactName or body.name, email=body.contactEmail,
                                                    phone=body.contactPhone, role_code="provider")
        await conn.execute(text("""INSERT INTO af_provider_members (provider_id, user_id, member_role)
            VALUES (:p, :u, 'owner')"""), {"p": pid, "u": uid})
    out = _prv((await conn.execute(text(_PRV_SQL + " WHERE p.id = :p"), {"p": pid})).mappings().one())
    await _audit(conn, p, "PROVIDER_REGISTERED", "provider", str(pid), None, out)
    await conn.commit()
    return await _with_credentials(out, body.contactName or body.name, body.contactEmail or "", password, "provider")


@router.put("/providers/{ref}")
async def update_provider(ref: str, body: ProviderIn, p: Principal = Depends(registry), conn: AsyncConnection = Depends(get_conn, scope="function")):
    pid = await _find(conn, "af_providers", "provider_code", ref)
    before = _prv((await conn.execute(text(_PRV_SQL + " WHERE p.id = :p"), {"p": pid})).mappings().one())
    cols = {"provider_name": body.name, "provider_type": body.providerType, "provider_group": body.group,
            "contact_name": body.contactName, "contact_email": body.contactEmail, "contact_phone": body.contactPhone,
            "address": body.address, "city": body.city, "state": body.state, "registration_number": body.registrationNumber,
            "verification_status": body.verification, "provider_code": body.providerCode}
    sets = {k: v for k, v in cols.items() if v is not None}
    if sets:
        await conn.execute(text(f"UPDATE af_providers SET {', '.join(f'{k} = :{k}' for k in sets)}, updated_at = now() WHERE id = :id"),
                           sets | {"id": pid})
    after = _prv((await conn.execute(text(_PRV_SQL + " WHERE p.id = :p"), {"p": pid})).mappings().one())
    await _audit(conn, p, "PROVIDER_UPDATED", "provider", str(pid), before, after)
    await conn.commit()
    return after


# ------------------------------------------------------------------ clinical staff (af_healthcare_professionals)
class ProfessionalIn(BaseModel):
    fullName: str | None = Field(default=None, min_length=2, max_length=150)
    professionalType: Literal["doctor", "nurse", "physiotherapist", "caregiver", "other", "lab_technician",
                              "dietitian", "equipment_delivery"] | None = None
    qualification: str | None = Field(default=None, max_length=200)
    specialization: str | None = Field(default=None, max_length=150)
    registrationNumber: str | None = Field(default=None, max_length=100)
    registrationAuthority: str | None = Field(default=None, max_length=150)
    yearsOfExperience: int | None = Field(default=None, ge=0, le=70)
    verification: Verification | None = None
    availability: Literal["available", "unavailable", "on_appointment"] | None = None
    providerId: str | None = None
    # Provider app sign-in: with an email the server creates the login and returns a one-time password once.
    email: EmailStr | None = None
    phone: str | None = Field(default=None, max_length=20)
    # Per-visit pay: first hour, and each hour after it (blank = half the first hour).
    firstHourRupees: int | None = Field(default=None, ge=0, le=fares.MAX_RUPEES)
    extraHourRupees: int | None = Field(default=None, ge=0, le=fares.MAX_RUPEES)


_PRO_SQL = """SELECT h.*, p.provider_name, p.provider_code, u.email, u.phone, u.account_status, o.data AS visit_profile
    FROM af_healthcare_professionals h JOIN af_providers p ON p.id = h.provider_id
    LEFT JOIN af_users u ON u.id = h.user_id
    LEFT JOIN af_ops_records o ON o.kind = 'PROVIDER_PROFILE' AND o.record_id = 'visit-hours:' || h.id::text"""


def _pro(r) -> dict:
    return {"id": str(r["id"]), "fullName": r["full_name"], "professionalType": r["professional_type"],
            "qualification": r["qualification"], "specialization": r["specialization"],
            "registrationNumber": r["registration_number"], "registrationAuthority": r["registration_authority"],
            "yearsOfExperience": r["years_of_experience"], "verification": r["verification_status"],
            "availability": r["availability_status"], "providerName": r["provider_name"],
            "providerId": r["provider_code"] or str(r["provider_id"]), "email": r["email"], "phone": r["phone"],
            "accountStatus": r["account_status"], "userId": str(r["user_id"]) if r["user_id"] else None,
            "firstHourRupees": fares.fares_of(r["visit_profile"])[0],
            "extraHourRupees": fares.fares_of(r["visit_profile"])[1],
            "createdAt": iso(r["created_at"]), "updatedAt": iso(r["updated_at"])}


async def _one_pro(conn, hid) -> dict:
    row = (await conn.execute(text(_PRO_SQL + " WHERE h.id = :h"), {"h": hid})).mappings().first()
    if row is None:
        raise HTTPException(404, "Not found")
    return _pro(row)


@router.get("/professionals")
async def list_professionals(_: Principal = Depends(readers), conn: AsyncConnection = Depends(get_conn, scope="function")):
    rows = (await conn.execute(text(_PRO_SQL + " ORDER BY h.created_at DESC"))).mappings()
    return {"professionals": [_pro(r) for r in rows]}


@router.post("/professionals", status_code=201)
async def create_professional(body: ProfessionalIn, p: Principal = Depends(registry), conn: AsyncConnection = Depends(get_conn, scope="function")):
    if not body.fullName or not body.professionalType:
        raise HTTPException(422, "fullName and professionalType are required")
    provider = await _find(conn, "af_providers", "provider_code", body.providerId) if body.providerId \
        else await house_provider_id(conn)
    uid, password = None, None
    if body.email:
        uid, password = await accounts.create_login(conn, name=body.fullName, email=body.email, phone=body.phone,
                                                    role_code="provider")
        await conn.execute(text("""INSERT INTO af_provider_members (provider_id, user_id, member_role)
            VALUES (:p, :u, 'practitioner') ON CONFLICT DO NOTHING"""), {"p": provider, "u": uid})
    hid = (await conn.execute(text("""INSERT INTO af_healthcare_professionals (provider_id, user_id, full_name,
            professional_type, qualification, specialization, registration_number, registration_authority,
            years_of_experience, verification_status, availability_status)
        VALUES (:p, :u, :n, :t, :q, :s, :r, :ra, :y, :v, :a) RETURNING id"""),
        {"p": provider, "u": uid, "n": body.fullName, "t": body.professionalType, "q": body.qualification,
         "s": body.specialization, "r": body.registrationNumber, "ra": body.registrationAuthority,
         "y": body.yearsOfExperience, "v": body.verification or "pending",
         "a": body.availability or "unavailable"})).scalar_one()
    if body.firstHourRupees is not None or body.extraHourRupees is not None:
        await fares.set_fares(conn, hid, body.firstHourRupees, body.extraHourRupees, p.user_id)
    out = await _one_pro(conn, hid)
    await _audit(conn, p, "PROFESSIONAL_REGISTERED", "healthcare_professional", str(hid), None, out)
    await conn.commit()
    return await _with_credentials(out, body.fullName, body.email or "", password, "provider")


@router.put("/professionals/{ref}")
async def update_professional(ref: str, body: ProfessionalIn, p: Principal = Depends(registry),
                              conn: AsyncConnection = Depends(get_conn, scope="function")):
    hid = as_uuid(ref)
    if hid is None:
        raise HTTPException(404, "Not found")
    before = await _one_pro(conn, hid)
    cols = {"full_name": body.fullName, "professional_type": body.professionalType, "qualification": body.qualification,
            "specialization": body.specialization, "registration_number": body.registrationNumber,
            "registration_authority": body.registrationAuthority, "years_of_experience": body.yearsOfExperience,
            "verification_status": body.verification, "availability_status": body.availability}
    sets = {k: v for k, v in cols.items() if v is not None}
    if sets:
        await conn.execute(text(f"UPDATE af_healthcare_professionals SET {', '.join(f'{k} = :{k}' for k in sets)}, "
                                "updated_at = now() WHERE id = :id"), sets | {"id": hid})
    if body.firstHourRupees is not None or body.extraHourRupees is not None:
        await fares.set_fares(conn, hid, body.firstHourRupees, body.extraHourRupees, p.user_id)
    if body.phone is not None and before["userId"]:
        await conn.execute(text("UPDATE af_users SET phone = :ph, updated_at = now() WHERE id = :u"),
                           {"ph": body.phone or None, "u": before["userId"]})
    password = None
    if body.email and not before["email"]:  # first Provider app login for this person
        uid, password = await accounts.create_login(conn, name=before["fullName"], email=body.email,
                                                    phone=body.phone, role_code="provider")
        await conn.execute(text("UPDATE af_healthcare_professionals SET user_id = :u WHERE id = :h"), {"u": uid, "h": hid})
        await conn.execute(text("""INSERT INTO af_provider_members (provider_id, user_id, member_role)
            SELECT provider_id, :u, 'practitioner' FROM af_healthcare_professionals WHERE id = :h ON CONFLICT DO NOTHING"""),
            {"u": uid, "h": hid})
    after = await _one_pro(conn, hid)
    await _audit(conn, p, "PROFESSIONAL_UPDATED", "healthcare_professional", str(hid), before, after)
    await conn.commit()
    return await _with_credentials(after, after["fullName"], body.email or "", password, "provider")


# ------------------------------------------------------------------ audit log and payments
@router.get("/audit-logs")
async def audit_logs(limit: int = Query(default=200, ge=1, le=1000), entity: str | None = None,
                     _: Principal = Depends(registry), conn: AsyncConnection = Depends(get_conn, scope="function")):
    rows = (await conn.execute(text("""SELECT l.id, l.action_type, l.entity_type, l.entity_id, l.old_data, l.new_data,
            l.created_at, u.full_name, u.email,
            (SELECT string_agg(upper(r.role_code), ',') FROM af_user_roles ur JOIN af_roles r ON r.id = ur.role_id
              WHERE ur.user_id = u.id) AS roles
        FROM af_audit_logs l LEFT JOIN af_users u ON u.id = l.actor_user_id
        WHERE CAST(:e AS text) IS NULL OR l.entity_type = :e ORDER BY l.created_at DESC LIMIT :l"""),
        {"l": limit, "e": entity})).mappings()
    return {"logs": [{"id": r["id"], "action": r["action_type"], "entityType": r["entity_type"], "entityId": r["entity_id"],
                      "oldData": r["old_data"], "newData": r["new_data"], "at": iso(r["created_at"]),
                      "actorName": r["full_name"] or "System", "actorEmail": r["email"], "actorRoles": r["roles"]}
                     for r in rows]}


@router.get("/payments")
async def payments(_: Principal = Depends(registry), conn: AsyncConnection = Depends(get_conn, scope="function")):
    rows = (await conn.execute(text("""SELECT pay.*, sr.request_number, sr.id AS request_id, ru.full_name AS recorded_by_name,
            (SELECT COALESCE(sum(refund_amount), 0) FROM af_refunds rf WHERE rf.payment_id = pay.id
             AND rf.refund_status = 'completed') AS refunded
        FROM af_payments pay JOIN af_bookings b ON b.id = pay.booking_id JOIN af_service_requests sr ON sr.id = b.request_id
        LEFT JOIN af_users ru ON ru.id = pay.recorded_by
        ORDER BY pay.created_at DESC LIMIT 500"""))).mappings()
    return {"payments": [{"id": str(r["id"]), "reference": r["payment_reference"], "bookingReference": r["request_number"],
                          "amount": num(r["amount"]), "currency": r["currency_code"], "method": r["payment_method"],
                          "gateway": r["gateway_provider"], "status": r["payment_status"], "paidAt": iso(r["paid_at"]),
                          "createdAt": iso(r["created_at"]), "bookingId": str(r["request_id"]),
                          "recordedBy": r["recorded_by_name"], "notes": r["notes"],
                          "refunded": num(r["refunded"])} for r in rows]}
