"""Small per-person data kept in af_system_settings (key `user.<user id>.<name>`), so no migration is needed:
a customer's saved patients, and each person's settings (presence, dashboard range, display, phone alerts). These keys are never listed or
returned by /settings; only the person they belong to can read or change them."""
import json
from typing import Any
from uuid import UUID

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncConnection

PREFIX = "user."
PATIENTS = "patients"
PREFERENCES = "preferences"


def key(user_id: UUID, name: str) -> str:
    return f"{PREFIX}{user_id}.{name}"


async def read(conn: AsyncConnection, user_id: UUID, name: str) -> dict[str, Any]:
    v = (await conn.execute(text("SELECT setting_value FROM af_system_settings WHERE setting_key = :k"),
                            {"k": key(user_id, name)})).scalar()
    return v if isinstance(v, dict) else {}


async def write(conn: AsyncConnection, user_id: UUID, name: str, value: dict[str, Any]) -> None:
    await conn.execute(text("""INSERT INTO af_system_settings (setting_key, setting_value, description, is_public, updated_by)
        VALUES (:k, CAST(:v AS jsonb), 'Belongs to one user', false, :u)
        ON CONFLICT (setting_key) DO UPDATE SET setting_value = EXCLUDED.setting_value, updated_by = EXCLUDED.updated_by,
            updated_at = now()"""), {"k": key(user_id, name), "v": json.dumps(value), "u": user_id})


async def erase(conn: AsyncConnection, user_id: UUID) -> None:
    """Account deletion. The API's database role may not delete rows here, so the content is emptied."""
    await conn.execute(text("""UPDATE af_system_settings SET setting_value = '{}'::jsonb, updated_at = now()
        WHERE setting_key = ANY(:k)"""), {"k": [key(user_id, PATIENTS), key(user_id, PREFERENCES)]})
