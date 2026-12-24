"""Customer ratings of drivers after a completed trip, and what the driver and Operations see of them."""
import json
from datetime import datetime
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncConnection

from ..db import get_conn
from ..deps import require_roles
from ..principal import Principal
from ..roles import Role
from ..services import bookings as svc
from ..services import contract as C

router = APIRouter(prefix="/api/v1", tags=["driver ratings"])

Tag = Literal["ON_TIME", "SAFE_DRIVING", "CARING_CREW", "CLEAN_AMBULANCE", "GOOD_COMMUNICATION", "KNEW_THE_ROUTE",
              "LATE", "ROUGH_DRIVING", "RUDE_OR_UNHELPFUL", "UNCLEAN_AMBULANCE", "POOR_COMMUNICATION"]
staff = require_roles(Role.OPERATOR, Role.SUPERVISOR, Role.ADMIN, Role.REGISTRAR)
moderators = require_roles(Role.OPERATOR, Role.SUPERVISOR, Role.ADMIN)


class ReviewIn(BaseModel):
    rating: int = Field(ge=1, le=5)
    tags: list[Tag] = Field(default_factory=list, max_length=8)
    comment: str | None = Field(default=None, max_length=1000)


class HideIn(BaseModel):
    hidden: bool
    reason: str | None = Field(default=None, max_length=500)


def _conflict(code: str, message: str) -> HTTPException:
    return HTTPException(409, {"code": code, "message": message})


@router.post("/bookings/{booking_id}/review", status_code=201)
async def review_trip(booking_id: UUID, body: ReviewIn, p: Principal = Depends(require_roles(Role.CUSTOMER)),
                      conn: AsyncConnection = Depends(get_conn, scope="function")):
    """The customer rates the driver of a completed ambulance trip. Once per booking; it cannot be changed."""
    row = (await conn.execute(text("""
        SELECT sr.id, sr.customer_id, sr.workflow_status, sr.request_number, t.id AS trip_id, ta.driver_id
        FROM af_service_requests sr
        LEFT JOIN af_bookings b ON b.request_id = sr.id
        LEFT JOIN LATERAL (SELECT * FROM af_trips WHERE booking_id = b.id ORDER BY created_at DESC LIMIT 1) t ON TRUE
        LEFT JOIN af_trip_assignments ta ON ta.id = t.assignment_id
        WHERE sr.id = :r FOR UPDATE OF sr"""), {"r": booking_id})).first()
    if row is None or row.customer_id != p.user_id:
        raise HTTPException(404, "Booking not found")
    if row.workflow_status != "COMPLETED" or row.trip_id is None:
        raise _conflict("TRIP_NOT_COMPLETED", "You can rate the driver once the trip is completed.")
    tags = list(dict.fromkeys(body.tags))
    comment = (body.comment or "").strip() or None
    inserted = (await conn.execute(text("""
        UPDATE af_trips SET review_rating = :rating, review_tags = :tags, review_comment = :comment,
            review_customer_id = :c, reviewed_at = now(), updated_at = now()
        WHERE id = :t AND review_rating IS NULL RETURNING id"""),
        {"t": row.trip_id, "c": p.user_id, "rating": body.rating, "tags": tags, "comment": comment})).scalar()
    if inserted is None:
        raise _conflict("REVIEW_EXISTS", "You have already rated this trip. Thank you!")
    await svc._add_event(conn, row.id, p, "TRIP_REVIEWED", note=f"{body.rating}/5", data={"rating": body.rating, "tags": tags})
    await conn.execute(text("UPDATE af_service_requests SET revision = revision + 1, updated_at = now() WHERE id = :r"),
                       {"r": row.id})
    await svc.notify_booking(conn, row.id)
    await conn.execute(text("SELECT pg_notify(:c, :p)"), {"c": svc.NOTIFY_CHANNEL, "p": json.dumps(
        {"t": "review", "driver": str(row.driver_id), "data": {"bookingReference": row.request_number,
                                                                 "rating": body.rating}})})
    await conn.commit()
    loaded = await svc.load_one(conn, row.id)
    return C.project_for(p.role, loaded[0]) if loaded else {}


async def _summary(conn: AsyncConnection, driver_id: UUID) -> dict:
    agg = (await conn.execute(text("""
        SELECT count(*) AS n, round(avg(t.review_rating)::numeric, 2) AS avg,
               count(*) FILTER (WHERE t.review_rating = 5) AS r5, count(*) FILTER (WHERE t.review_rating = 4) AS r4,
               count(*) FILTER (WHERE t.review_rating = 3) AS r3, count(*) FILTER (WHERE t.review_rating = 2) AS r2,
               count(*) FILTER (WHERE t.review_rating = 1) AS r1
        FROM af_trips t JOIN af_trip_assignments ta ON ta.id = t.assignment_id
        WHERE ta.driver_id = :d AND t.review_rating IS NOT NULL AND NOT t.review_hidden"""), {"d": driver_id})).mappings().one()
    tags = (await conn.execute(text("""
        SELECT tag, count(*) AS n FROM af_trips t JOIN af_trip_assignments ta ON ta.id = t.assignment_id,
             unnest(t.review_tags) AS tag
        WHERE ta.driver_id = :d AND t.review_rating IS NOT NULL AND NOT t.review_hidden
        GROUP BY tag ORDER BY n DESC, tag LIMIT 6"""), {"d": driver_id})).all()
    completed = (await conn.execute(text("""
        SELECT count(*) FROM af_trips t JOIN af_trip_assignments ta ON ta.id = t.assignment_id
        WHERE ta.driver_id = :d AND t.trip_status = 'completed'"""), {"d": driver_id})).scalar()
    return {"averageRating": float(agg["avg"]) if agg["avg"] is not None else None, "ratingCount": agg["n"],
            "completedTrips": completed,
            "distribution": {str(k): agg[f"r{k}"] for k in range(5, 0, -1)},
            "topTags": [{"tag": t, "count": n} for t, n in tags]}


async def _reviews(conn: AsyncConnection, driver_id: UUID, *, staff_view: bool, limit: int, before: datetime | None) -> list:
    rows = (await conn.execute(text(f"""
        SELECT t.id, t.review_rating AS rating, t.review_tags AS tags, t.review_comment AS comment,
               t.reviewed_at AS created_at, t.review_hidden AS is_hidden, t.review_hidden_reason AS hidden_reason,
               sr.id AS request_id, sr.request_number, u.full_name AS customer_name
        FROM af_trips t JOIN af_trip_assignments ta ON ta.id = t.assignment_id
        JOIN af_bookings b ON b.id = t.booking_id JOIN af_service_requests sr ON sr.id = b.request_id
        LEFT JOIN af_users u ON u.id = t.review_customer_id
        WHERE ta.driver_id = :d AND t.review_rating IS NOT NULL {"" if staff_view else "AND NOT t.review_hidden"}
          AND (CAST(:before AS timestamptz) IS NULL OR t.reviewed_at < CAST(:before AS timestamptz))
        ORDER BY t.reviewed_at DESC LIMIT :lim"""), {"d": driver_id, "lim": limit, "before": before})).mappings()
    out = []
    for r in rows:
        item = svc.drop_none({"id": str(r["id"]), "rating": r["rating"], "tags": list(r["tags"] or []),
                              "comment": r["comment"], "createdAt": svc.iso(r["created_at"]),
                              "bookingId": str(r["request_id"]), "bookingReference": r["request_number"]})
        if staff_view:  # the driver never sees who wrote it
            item |= svc.drop_none({"customerName": r["customer_name"], "hidden": r["is_hidden"],
                                   "hiddenReason": r["hidden_reason"]})
        out.append(item)
    return out


@router.get("/drivers/me/reviews")
async def my_reviews(p: Principal = Depends(require_roles(Role.DRIVER)), conn: AsyncConnection = Depends(get_conn, scope="function"),
                     limit: int = Query(default=50, ge=1, le=200), before: datetime | None = None):
    """The signed-in driver's rating summary and the reviews customers left, newest first, without customer names."""
    return {"driverId": p.subject_id, "summary": await _summary(conn, p.driver_id),
            "reviews": await _reviews(conn, p.driver_id, staff_view=False, limit=limit, before=before)}


@router.get("/drivers/{driver_ref}/reviews")
async def driver_reviews(driver_ref: str, _: Principal = Depends(staff), conn: AsyncConnection = Depends(get_conn, scope="function"),
                         limit: int = Query(default=50, ge=1, le=200), before: datetime | None = None):
    """Operations and Admin: one driver's ratings, including hidden reviews and who wrote them."""
    did = (await conn.execute(text(
        "SELECT id FROM af_drivers WHERE driver_code = :c OR id::text = :c LIMIT 1"), {"c": driver_ref})).scalar()
    if did is None:
        raise HTTPException(404, "Driver not found")
    return {"driverId": driver_ref, "summary": await _summary(conn, did),
            "reviews": await _reviews(conn, did, staff_view=True, limit=limit, before=before)}


@router.get("/reviews")
async def recent_reviews(_: Principal = Depends(staff), conn: AsyncConnection = Depends(get_conn, scope="function"),
                         maxRating: int | None = Query(default=None, ge=1, le=5),
                         withComment: bool = False, hidden: bool | None = None,
                         limit: int = Query(default=100, ge=1, le=200), before: datetime | None = None):
    """Operations and Admin: the latest driver reviews across the whole fleet, for moderation. Filter to low ratings
    (maxRating=2), to reviews with a comment, or to hidden ones; page back with before=<createdAt of the last row>."""
    rows = (await conn.execute(text("""
        SELECT t.id, t.review_rating AS rating, t.review_tags AS tags, t.review_comment AS comment,
               t.reviewed_at AS created_at, t.review_hidden AS is_hidden, t.review_hidden_reason AS hidden_reason,
               sr.id AS request_id, sr.request_number, u.full_name AS customer_name,
               d.driver_code, coalesce(d.full_name, du.full_name) AS driver_name
        FROM af_trips t JOIN af_trip_assignments ta ON ta.id = t.assignment_id
        JOIN af_drivers d ON d.id = ta.driver_id LEFT JOIN af_users du ON du.id = d.user_id
        JOIN af_bookings b ON b.id = t.booking_id JOIN af_service_requests sr ON sr.id = b.request_id
        LEFT JOIN af_users u ON u.id = t.review_customer_id
        WHERE t.review_rating IS NOT NULL
          AND (CAST(:max AS int) IS NULL OR t.review_rating <= CAST(:max AS int))
          AND (NOT :wc OR coalesce(t.review_comment, '') <> '')
          AND (CAST(:hidden AS boolean) IS NULL OR t.review_hidden = CAST(:hidden AS boolean))
          AND (CAST(:before AS timestamptz) IS NULL OR t.reviewed_at < CAST(:before AS timestamptz))
        ORDER BY t.reviewed_at DESC LIMIT :lim"""),
        {"max": maxRating, "wc": withComment, "hidden": hidden, "before": before, "lim": limit})).mappings()
    return {"reviews": [svc.drop_none({
        "id": str(r["id"]), "rating": r["rating"], "tags": list(r["tags"] or []), "comment": r["comment"],
        "createdAt": svc.iso(r["created_at"]), "bookingId": str(r["request_id"]), "bookingReference": r["request_number"],
        "customerName": r["customer_name"], "driverId": r["driver_code"] or None, "driverName": r["driver_name"],
        "hidden": r["is_hidden"], "hiddenReason": r["hidden_reason"]}) for r in rows]}


@router.put("/reviews/{review_id}/hidden")
async def hide_review(review_id: UUID, body: HideIn, p: Principal = Depends(moderators),
                      conn: AsyncConnection = Depends(get_conn, scope="function")):
    """Hide an abusive or mistaken review from the driver and from the average (and undo it)."""
    rid = (await conn.execute(text("""
        UPDATE af_trips t SET review_hidden = :h, review_hidden_by = CASE WHEN :h THEN CAST(:u AS uuid) END,
               review_hidden_reason = CASE WHEN :h THEN CAST(:why AS text) END, updated_at = now()
        FROM af_bookings b WHERE t.id = :id AND t.review_rating IS NOT NULL AND b.id = t.booking_id
        RETURNING b.request_id"""),
        {"h": body.hidden, "u": p.user_id, "why": body.reason, "id": review_id})).scalar()
    if rid is None:
        raise HTTPException(404, "Review not found")
    await svc._add_event(conn, rid, p, "REVIEW_HIDDEN" if body.hidden else "REVIEW_RESTORED", note=body.reason)
    await conn.execute(text("UPDATE af_service_requests SET revision = revision + 1, updated_at = now() WHERE id = :r"),
                       {"r": rid})
    await svc.notify_booking(conn, rid)
    await conn.commit()
    return {"id": str(review_id), "hidden": body.hidden}
