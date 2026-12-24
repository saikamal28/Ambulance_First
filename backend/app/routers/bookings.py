from datetime import datetime
from typing import Annotated, Any
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import JSONResponse
from pydantic import AfterValidator, BaseModel, Field
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncConnection

from ..db import get_conn
from ..deps import current_principal
from ..principal import Principal
from ..services import bookings as svc
from ..roles import OPS_ROLES
from ..services import contract as C

router = APIRouter(prefix="/api/v1/bookings", tags=["bookings"])


class EventIn(BaseModel):
    type: str = Field(min_length=1, max_length=60)
    note: str | None = Field(default=None, max_length=2000)


_TEXT_MAX = 5000


def _short_texts(value: Any) -> Any:
    """One very long text would be sent again to every phone and dashboard at each change of the booking."""
    if isinstance(value, str) and len(value) > _TEXT_MAX:
        raise ValueError(f"One of the texts is too long. Keep each one under {_TEXT_MAX} characters.")
    for part in value.values() if isinstance(value, dict) else value if isinstance(value, list) else ():
        _short_texts(part)
    return value


BookingFields = Annotated[dict[str, Any], AfterValidator(_short_texts)]


class CreateIn(BaseModel):
    booking: BookingFields = Field(description="af.booking/v1 fields; id, reference, status timestamps are set by the server")
    event: EventIn | None = None


class UpdateIn(BaseModel):
    booking: BookingFields = Field(description="Changed af.booking/v1 fields (a whole booking also works)")
    baseRevision: int = Field(description="The `revision` the client last read; 409 if it moved on")
    event: EventIn | None = Field(default=None, description="Timeline entry, e.g. QUOTE_ACCEPTED")


async def _view(conn: AsyncConnection, p: Principal, rid: UUID, *, just_wrote: bool = False) -> dict:
    """`just_wrote`: the caller changed the booking a moment ago, so answer even if the change took it out of
    their view (a driver who declined, a provider who declined a pool request)."""
    loaded = await svc.load_one(conn, rid)
    if loaded is None or not (just_wrote or loaded[1].visible_to(p)):
        raise HTTPException(404, "Booking not found")
    b, ctx = loaded
    return C.project_for(p.role, b, provider_accepted=ctx.provider_accepted(p))


@router.get("")
async def list_bookings(
    p: Principal = Depends(current_principal), conn: AsyncConnection = Depends(get_conn, scope="function"),
    status: list[str] | None = Query(default=None, description="Filter by workflow status, repeatable"),
    updatedSince: datetime | None = Query(default=None, description="Only bookings changed after this time"),
    limit: int = Query(default=200, ge=1, le=1000),
):
    ids = await svc.visible_ids(conn, p, statuses=status, updated_since=updatedSince, limit=limit)
    items = [C.project_for(p.role, b, provider_accepted=ctx.provider_accepted(p))
             for b, ctx in await svc.load_many(conn, ids)]
    # Already plain JSON values: skipping FastAPI's field-by-field conversion makes a long list about 5x faster, and it
    # ran on the loop that also sends everyone's live GPS.
    return JSONResponse({"schema": "af.booking/v1", "bookings": items})


@router.get("/{booking_id}")
async def get_booking(booking_id: UUID, p: Principal = Depends(current_principal),
                      conn: AsyncConnection = Depends(get_conn, scope="function")):
    return await _view(conn, p, booking_id)


@router.post("", status_code=201)
async def create_booking(body: CreateIn, p: Principal = Depends(current_principal),
                         conn: AsyncConnection = Depends(get_conn, scope="function")):
    rid = await svc.create_booking(conn, p, body.booking, body.event.model_dump() if body.event else None)
    await conn.commit()
    return await _view(conn, p, rid)


@router.patch("/{booking_id}")
async def update_booking(booking_id: UUID, body: UpdateIn, p: Principal = Depends(current_principal),
                         conn: AsyncConnection = Depends(get_conn, scope="function")):
    await svc.update_booking(conn, p, booking_id, body.booking, body.baseRevision,
                             body.event.model_dump() if body.event else None)
    await conn.commit()
    return await _view(conn, p, booking_id, just_wrote=True)


@router.post("/{booking_id}/route")
async def refresh_route(booking_id: UUID, p: Principal = Depends(current_principal),
                        conn: AsyncConnection = Depends(get_conn, scope="function")):
    """Operations: look up the pickup / destination again and work out the distance (for bookings saved
    before distances existed, or whose address could not be found at the time)."""
    if p.role not in OPS_ROLES:
        raise HTTPException(403, "Only Operations can refresh a booking's distance")
    if (await conn.execute(text("SELECT 1 FROM af_service_requests WHERE id = :r FOR UPDATE"),
                           {"r": booking_id})).first() is None:
        raise HTTPException(404, "Booking not found")
    loaded = await svc.load_one(conn, booking_id)
    assert loaded is not None
    await svc.refresh_route(conn, booking_id, loaded[0])
    await conn.execute(text("UPDATE af_service_requests SET revision = revision + 1, updated_at = now() WHERE id = :r"),
                       {"r": booking_id})
    await svc.notify_booking(conn, booking_id)
    await conn.commit()
    return await _view(conn, p, booking_id, just_wrote=True)
