"""Operations working records, pricing settings, notifications and the signed-in user's profile."""
import json
from datetime import datetime
from typing import Any, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncConnection

from ..db import get_conn
from ..deps import current_principal, require_roles
from ..principal import Principal
from ..roles import Role
from ..services import user_store
from ..services.bookings import NOTIFY_CHANNEL, as_uuid, iso

router = APIRouter(prefix="/api/v1", tags=["operations records, settings, notifications"])
staff = require_roles(Role.OPERATOR, Role.SUPERVISOR, Role.ADMIN, Role.REGISTRAR)
pricing_editors = require_roles(Role.SUPERVISOR, Role.ADMIN)

Kind = Literal["BOOKING_OPS", "CALL_LOG", "QUOTE", "ALLOCATION", "PROVIDER_OFFER", "EXCEPTION", "FLEET_CASE",
               "TIMELINE_EVENT", "NOTIFICATION", "DRAFT", "VERIFICATION_APPLICATION", "MEDICINE_AUDIT",
               "PRICING_VERSION", "PROVIDER_PROFILE", "VERIFICATION_SUBJECT", "SOS", "VEHICLE_CHECK"]
# Settings any signed-in user may read (the customer app shows indicative fares from the same rate card).
PUBLIC_SETTINGS = {"pricing.ambulance", "contact.operations"}
EDITABLE_SETTINGS = {"pricing.ambulance", "contact.operations"}


class RecordIn(BaseModel):
    kind: Kind
    id: str = Field(min_length=1, max_length=80)
    bookingId: str | None = None
    data: dict[str, Any]


class RecordsIn(BaseModel):
    records: list[RecordIn] = Field(max_length=200)


async def _request_id(conn, booking: str | None) -> UUID | None:
    if not booking:
        return None
    if (u := as_uuid(booking)) is not None:
        found = (await conn.execute(text("SELECT id FROM af_service_requests WHERE id = :i"), {"i": u})).scalar()
    else:
        found = (await conn.execute(text("SELECT id FROM af_service_requests WHERE request_number = :r"),
                                    {"r": booking})).scalar()
    return found


def _out(r) -> dict:
    return {"kind": r["kind"], "id": r["record_id"], "bookingId": str(r["request_id"]) if r["request_id"] else None,
            "data": r["data"], "updatedAt": iso(r["updated_at"]), "updatedBy": r["updated_by_name"]}


@router.get("/ops/records")
async def list_records(kind: list[Kind] | None = Query(default=None), booking: str | None = None,
                       since: datetime | None = None, p: Principal = Depends(staff),
                       conn: AsyncConnection = Depends(get_conn, scope="function")):
    """Every Operations record, or only some kinds / one booking / changes since a time (ISO 8601)."""
    where, args = ["(o.kind <> 'DRAFT' OR o.created_by = :me)"], {"me": p.user_id}
    if kind:
        where.append("o.kind = ANY(:kinds)")
        args["kinds"] = list(kind)
    if booking:
        rid = await _request_id(conn, booking)
        if rid is None:
            return {"records": []}
        where.append("o.request_id = :rid")
        args["rid"] = rid
    if since:
        where.append("o.updated_at > CAST(:since AS timestamptz)")
        args["since"] = since
    rows = (await conn.execute(text(f"""
        SELECT o.kind, o.record_id, o.request_id, o.data, o.updated_at, u.full_name AS updated_by_name
        FROM af_ops_records o LEFT JOIN af_users u ON u.id = o.updated_by
        WHERE {' AND '.join(where)} ORDER BY o.updated_at"""), args)).mappings().all()
    return JSONResponse({"records": [_out(r) for r in rows]})  # plain JSON already; see list_bookings


async def _upsert(conn, p: Principal, rec: RecordIn) -> None:
    rid = await _request_id(conn, rec.bookingId)
    await conn.execute(text("""
        INSERT INTO af_ops_records (kind, record_id, request_id, data, created_by, updated_by)
        VALUES (:k, :i, :r, CAST(:d AS jsonb), :u, :u)
        ON CONFLICT (kind, record_id) DO UPDATE SET data = EXCLUDED.data,
            request_id = COALESCE(EXCLUDED.request_id, af_ops_records.request_id),
            updated_by = EXCLUDED.updated_by, updated_at = now()
        WHERE af_ops_records.kind <> 'DRAFT' OR af_ops_records.created_by = EXCLUDED.updated_by"""),
        {"k": rec.kind, "i": rec.id, "r": rid, "d": json.dumps(rec.data), "u": p.user_id})
    # Resolving an exception in the dashboard closes the matching server-raised one.
    if rec.kind == "EXCEPTION" and rid and rec.data.get("status") == "RESOLVED" and rec.data.get("category"):
        await conn.execute(text("""UPDATE af_ops_records SET updated_by = :u, updated_at = now(),
            data = data || jsonb_build_object('status', 'RESOLVED', 'resolvedAt', to_char(now() AT TIME ZONE 'UTC',
                'YYYY-MM-DD"T"HH24:MI:SS"Z"'), 'resolutionNotes', CAST(:n AS text))
            WHERE kind = 'EXCEPTION' AND request_id = :r AND record_id <> :own AND data->>'category' = :c
              AND data->>'status' IN ('OPEN', 'IN_PROGRESS')"""),
            {"r": rid, "c": rec.data["category"], "u": p.user_id, "own": rec.id,
             "n": str(rec.data.get("resolutionNotes") or rec.data.get("resolutionNote") or rec.data.get("resolution") or "")[:2000]})


@router.post("/ops/records")
async def save_records(body: RecordsIn, p: Principal = Depends(staff), conn: AsyncConnection = Depends(get_conn, scope="function")):
    """Create or replace records (by kind and id). Other dashboards are told to refresh."""
    for rec in body.records:
        await _upsert(conn, p, rec)
    shared = [r.kind for r in body.records if r.kind != "DRAFT"]
    if shared:
        await conn.execute(text("SELECT pg_notify(:c, :p)"), {"c": NOTIFY_CHANNEL, "p": json.dumps(
            {"t": "ops", "kinds": sorted(set(shared)), "by": str(p.user_id)})})
    await conn.commit()
    return {"saved": len(body.records)}


@router.delete("/ops/records/{kind}/{record_id}", status_code=204)
async def delete_record(kind: Kind, record_id: str, p: Principal = Depends(staff),
                        conn: AsyncConnection = Depends(get_conn, scope="function")):
    """Only drafts can be deleted (a draft turned into a booking, or thrown away)."""
    if kind != "DRAFT":
        raise HTTPException(409, "Only drafts can be deleted")
    await conn.execute(text("DELETE FROM af_ops_records WHERE kind = 'DRAFT' AND record_id = :i AND created_by = :u"),
                       {"i": record_id, "u": p.user_id})
    await conn.commit()


# ------------------------------------------------------------------ settings
@router.get("/settings/{key}")
async def get_setting(key: str, p: Principal = Depends(current_principal), conn: AsyncConnection = Depends(get_conn, scope="function")):
    """null when nobody has set it up yet: the apps then show the screen as not configured."""
    if key.startswith(user_store.PREFIX):
        raise HTTPException(404, "Unknown setting")  # belongs to one person, never shown here
    if key not in PUBLIC_SETTINGS and p.role not in (Role.ADMIN, Role.REGISTRAR, Role.SUPERVISOR, Role.OPERATOR):
        raise HTTPException(403, "Your role cannot read this setting")
    row = (await conn.execute(text("""SELECT s.setting_value, s.updated_at, u.full_name FROM af_system_settings s
        LEFT JOIN af_users u ON u.id = s.updated_by WHERE s.setting_key = :k"""), {"k": key})).first()
    if row is None:
        return {"key": key, "value": None, "updatedAt": None, "updatedBy": None}
    return {"key": key, "value": row.setting_value, "updatedAt": iso(row.updated_at), "updatedBy": row.full_name}


class SettingIn(BaseModel):
    value: dict[str, Any]


@router.put("/settings/{key}")
async def put_setting(key: str, body: SettingIn, p: Principal = Depends(pricing_editors),
                      conn: AsyncConnection = Depends(get_conn, scope="function")):
    if key not in EDITABLE_SETTINGS:
        raise HTTPException(404, "Unknown setting")
    old = (await conn.execute(text("SELECT setting_value FROM af_system_settings WHERE setting_key = :k"),
                              {"k": key})).scalar()
    await conn.execute(text("""INSERT INTO af_system_settings (setting_key, setting_value, description, is_public, updated_by)
        VALUES (:k, CAST(:v AS jsonb), 'Edited in the dashboard', :pub, :u)
        ON CONFLICT (setting_key) DO UPDATE SET setting_value = EXCLUDED.setting_value, updated_by = EXCLUDED.updated_by,
            updated_at = now()"""),
        {"k": key, "v": json.dumps(body.value), "pub": key in PUBLIC_SETTINGS, "u": p.user_id})
    await conn.execute(text("""INSERT INTO af_audit_logs (actor_user_id, action_type, entity_type, entity_id, old_data, new_data)
        VALUES (:u, 'SETTING_UPDATED', 'system_setting', :k, CAST(:o AS jsonb), CAST(:n AS jsonb))"""),
        {"u": p.user_id, "k": key, "o": json.dumps(old) if old is not None else None, "n": json.dumps(body.value)})
    await conn.execute(text("SELECT pg_notify(:c, :p)"), {"c": NOTIFY_CHANNEL, "p": json.dumps({"t": "setting", "key": key})})
    await conn.commit()
    return await get_setting(key, p, conn)


# ------------------------------------------------------------------ notifications
@router.get("/notifications")
async def my_notifications(limit: int = Query(default=100, ge=1, le=500), p: Principal = Depends(current_principal),
                           conn: AsyncConnection = Depends(get_conn, scope="function")):
    rows = (await conn.execute(text("""
        SELECT n.id, n.notification_type, n.title, n.message, n.related_entity_id, n.is_read, n.created_at,
               sr.request_number
        FROM af_notifications n LEFT JOIN af_service_requests sr
          ON n.related_entity_type = 'service_request' AND sr.id = n.related_entity_id
        WHERE n.user_id = :u ORDER BY n.created_at DESC LIMIT :l"""), {"u": p.user_id, "l": limit})).mappings()
    items = [{"id": str(r["id"]), "type": r["notification_type"], "title": r["title"], "message": r["message"],
              "bookingId": str(r["related_entity_id"]) if r["related_entity_id"] else None,
              "bookingReference": r["request_number"], "read": r["is_read"], "createdAt": iso(r["created_at"])}
             for r in rows]
    unread = (await conn.execute(text("SELECT count(*) FROM af_notifications WHERE user_id = :u AND NOT is_read"),
                                 {"u": p.user_id})).scalar_one()
    return {"notifications": items, "unread": unread}


@router.put("/notifications/{notification_id}/read", status_code=204)
async def read_one(notification_id: UUID, p: Principal = Depends(current_principal),
                   conn: AsyncConnection = Depends(get_conn, scope="function")):
    await conn.execute(text("""UPDATE af_notifications SET is_read = true, read_at = now()
        WHERE id = :i AND user_id = :u AND NOT is_read"""), {"i": notification_id, "u": p.user_id})
    await conn.commit()


@router.put("/notifications/read-all", status_code=204)
async def read_all(p: Principal = Depends(current_principal), conn: AsyncConnection = Depends(get_conn, scope="function")):
    await conn.execute(text("UPDATE af_notifications SET is_read = true, read_at = now() WHERE user_id = :u AND NOT is_read"),
                       {"u": p.user_id})
    await conn.commit()


# ------------------------------------------------------------------ my profile
class ProfileIn(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=150)
    phone: str | None = Field(default=None, min_length=6, max_length=20)
    # Staff only: presence shown in Operations, and the range Admin's dashboard opens with.
    presence: Literal["ONLINE", "AWAY", "ON_CALL"] | None = None
    dashboardRange: Literal["7d", "30d"] | None = None
    # Mobile apps: display settings, and whether this person wants alerts on their phone.
    highContrast: bool | None = None
    largeText: bool | None = None
    reduceMotion: bool | None = None
    showTabLabels: bool | None = None
    pushAlerts: bool | None = None


@router.put("/auth/me")
async def update_me(body: ProfileIn, p: Principal = Depends(current_principal), conn: AsyncConnection = Depends(get_conn, scope="function")):
    sets, args = [], {"u": p.user_id}
    if body.name:
        sets.append("full_name = :n")
        args["n"] = body.name.strip()
    if body.phone:
        sets.append("phone = :ph")
        args["ph"] = body.phone.strip()
    if sets:
        await conn.execute(text(f"UPDATE af_users SET {', '.join(sets)}, updated_at = now() WHERE id = :u"), args)
        if p.driver_id and body.phone:
            await conn.execute(text("UPDATE af_drivers SET phone = :ph, updated_at = now() WHERE id = :d"),
                               {"ph": body.phone.strip(), "d": p.driver_id})
    prefs = await user_store.read(conn, p.user_id, user_store.PREFERENCES)
    changed = body.model_dump(exclude_none=True, exclude={"name", "phone"})
    if changed:
        prefs = {**prefs, **changed}
        await user_store.write(conn, p.user_id, user_store.PREFERENCES, prefs)
    await conn.commit()
    return {"id": str(p.user_id), "name": args.get("n", p.name), "phone": args.get("ph", p.phone), "email": p.email,
            "role": p.role.value, "preferences": prefs}
