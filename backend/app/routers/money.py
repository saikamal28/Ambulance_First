"""Refunds to customers and payouts to home-care providers.

Refunds (af_refunds, one row per refund, always against a payment in af_payments):
  * An operator asks for one (status 'requested'); a supervisor or admin approves or rejects it.
  * A supervisor or admin can refund at once. Approving pays the money back:
      - a Razorpay payment goes back through Razorpay (status 'processing' until Razorpay's refund.processed /
        refund.failed webhook says otherwise);
      - cash / UPI / card / bank payments are refunded by hand and recorded as 'completed'.
  * Cancelling a booking that has been paid raises a 'requested' refund for what was paid, so nobody forgets.
  * Never more than was paid (minus earlier refunds) per payment.

Provider payouts (af_ops_records kind PROVIDER_PAYOUT): money Ambulance First passes on to a home-care provider for
completed visits. Every provider is paid per visit, Ambulance First's own clinicians included (their payee is the
clinician, who keeps the full fare). Partner home visits keep a 10% platform share; rehabilitation has no commission.
Admin records each payout (bank transfer reference etc.) against the visits it covers; a visit is paid out once.
"""
import json
import secrets
from datetime import UTC, date, datetime
from decimal import Decimal
from typing import Literal
from uuid import UUID

import httpx
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncConnection

from ..config import get_settings
from ..db import get_conn
from ..deps import current_principal, require_roles
from ..principal import Principal
from ..roles import STAFF_ROLES, Role
from ..services import bookings as svc
from ..services.notifications import notify_users, staff_user_ids

router = APIRouter(prefix="/api/v1", tags=["refunds and payouts"])
refund_staff = require_roles(Role.OPERATOR, Role.SUPERVISOR, Role.ADMIN)
approvers = (Role.SUPERVISOR, Role.ADMIN)
admins = require_roles(Role.ADMIN)
providers = require_roles(Role.PROVIDER)

HOME_PLATFORM_SHARE = Decimal("0.10")


# ------------------------------------------------------------------ refunds
def refund_out(r) -> dict:
    return svc.drop_none({
        "id": str(r["id"]), "reference": r["refund_reference"], "paymentId": str(r["payment_id"]),
        "paymentReference": r.get("payment_reference"), "amount": float(r["refund_amount"]),
        "reason": r["refund_reason"], "status": r["refund_status"], "method": r.get("refund_method"),
        "notes": r.get("notes"), "requestedBy": r.get("requested_by_name"), "approvedBy": r.get("approved_by_name"),
        "requestedAt": svc.iso(r["requested_at"]), "processedAt": svc.iso(r["processed_at"]),
        "bookingId": str(r["request_id"]) if r.get("request_id") else None,
        "bookingReference": r.get("request_number"),
    })


REFUND_SELECT = """
    SELECT rf.*, p.payment_reference, p.booking_id, sr.id AS request_id, sr.request_number,
           ru.full_name AS requested_by_name, au.full_name AS approved_by_name
    FROM af_refunds rf
    JOIN af_payments p ON p.id = rf.payment_id
    JOIN af_bookings b ON b.id = p.booking_id
    JOIN af_service_requests sr ON sr.id = b.request_id
    LEFT JOIN af_users ru ON ru.id = rf.requested_by
    LEFT JOIN af_users au ON au.id = rf.approved_by"""


async def booking_refunds(conn: AsyncConnection, booking_id: UUID) -> list[dict]:
    rows = (await conn.execute(text(REFUND_SELECT + " WHERE p.booking_id = :b ORDER BY rf.requested_at DESC"),
                               {"b": booking_id})).mappings().all()
    return [refund_out(r) for r in rows]


async def _refundable(conn: AsyncConnection, payment_id: UUID) -> Decimal:
    row = (await conn.execute(text("""SELECT p.amount - COALESCE((SELECT sum(refund_amount) FROM af_refunds
            WHERE payment_id = p.id AND refund_status NOT IN ('rejected', 'failed')), 0) AS left
        FROM af_payments p WHERE p.id = :p AND p.payment_status = 'succeeded'"""), {"p": payment_id})).scalar()
    return Decimal(row or 0)


async def _booking_for(conn: AsyncConnection, rid: UUID) -> dict:
    row = (await conn.execute(text("""SELECT sr.id, sr.request_number, sr.customer_id, b.id AS booking_id
        FROM af_service_requests sr LEFT JOIN af_bookings b ON b.request_id = sr.id WHERE sr.id = :r"""),
        {"r": rid})).mappings().first()
    if row is None:
        raise HTTPException(404, "Booking not found")
    return dict(row)


async def request_refunds_on_cancel(conn: AsyncConnection, booking_id: UUID, rid: UUID, p: Principal | None) -> int:
    """Called when a booking is cancelled: one 'requested' refund per payment that still has money on it."""
    pays = (await conn.execute(text("""SELECT id FROM af_payments WHERE booking_id = :b AND payment_status = 'succeeded'
        ORDER BY paid_at"""), {"b": booking_id})).scalars().all()
    made = 0
    for pid in pays:
        left = await _refundable(conn, pid)
        if left <= 0:
            continue
        ref = await _insert_refund(conn, pid, left, "Booking cancelled", "requested", p.user_id if p else None)
        await svc._add_event(conn, rid, p, "REFUND_REQUESTED", note=f"₹{left} (booking cancelled)",
                             data={"refundReference": ref, "amount": float(left)})
        made += 1
    if made:
        await _tell_approvers(conn, rid, "Refund to approve", "A paid booking was cancelled: approve its refund.")
    return made


async def _insert_refund(conn, payment_id: UUID, amount: Decimal, reason: str, status: str, user_id: UUID | None,
                         method: str | None = None, notes: str | None = None) -> str:
    ref = f"RF-{datetime.now(UTC):%Y%m%d}-{secrets.token_hex(3).upper()}"
    await conn.execute(text("""INSERT INTO af_refunds (payment_id, refund_reference, refund_amount, refund_reason,
            refund_status, requested_by, refund_method, notes)
        VALUES (:p, :ref, :a, :reason, :st, :u, :m, :n)"""),
        {"p": payment_id, "ref": ref, "a": amount, "reason": reason, "st": status, "u": user_id, "m": method, "n": notes})
    return ref


async def _tell_approvers(conn, rid: UUID, title: str, message: str) -> None:
    ids = await staff_user_ids(conn, ("supervisor", "admin"))
    await notify_users(conn, ids, "REFUND", title, message, entity_type="service_request", entity_id=rid)


async def _pay_back(conn: AsyncConnection, refund_id: UUID, p: Principal, method: str | None,
                    reference: str | None) -> None:
    """Approve: send the money back (Razorpay) or record that it was handed back."""
    r = (await conn.execute(text("""SELECT rf.id, rf.refund_amount, rf.refund_reference, p.gateway_provider,
            p.gateway_payment_id, p.payment_method FROM af_refunds rf JOIN af_payments p ON p.id = rf.payment_id
        WHERE rf.id = :r FOR UPDATE"""), {"r": refund_id})).mappings().one()
    s = get_settings()
    online = r["gateway_provider"] == "razorpay" and r["gateway_payment_id"] and (method in (None, "razorpay"))
    if online:
        if not (s.razorpay_key_id and s.razorpay_key_secret):
            raise HTTPException(503, {"code": "PAYMENTS_NOT_CONFIGURED",
                                      "message": "Razorpay is not switched on, so this online payment cannot be "
                                                 "refunded online. Refund it by bank transfer and record that instead."})
        try:
            async with httpx.AsyncClient(timeout=20) as client:
                resp = await client.post(f"{s.razorpay_api_url}/payments/{r['gateway_payment_id']}/refund",
                                         json={"amount": int(Decimal(r["refund_amount"]) * 100), "speed": "normal",
                                               "receipt": r["refund_reference"]},
                                         auth=(s.razorpay_key_id, s.razorpay_key_secret))
        except httpx.HTTPError:
            raise HTTPException(502, "The payment service did not answer. Try again in a minute.") from None
        if resp.status_code >= 300:
            raise HTTPException(502, {"code": "GATEWAY_ERROR", "message": "Razorpay refused the refund.",
                                      "detail": resp.json().get("error", {}).get("description") if resp.content else None})
        await conn.execute(text("""UPDATE af_refunds SET refund_status = 'processing', gateway_refund_id = :g,
            refund_method = 'razorpay', approved_by = :u, updated_at = now() WHERE id = :r"""),
            {"g": resp.json().get("id"), "u": p.user_id, "r": refund_id})
    else:
        await conn.execute(text("""UPDATE af_refunds SET refund_status = 'completed', processed_at = now(),
            refund_method = :m, gateway_refund_id = COALESCE(:ref, gateway_refund_id), approved_by = :u,
            updated_at = now() WHERE id = :r"""),
            {"m": method or r["payment_method"] or "other", "ref": reference, "u": p.user_id, "r": refund_id})


async def _after_refund_change(conn, rid: UUID, customer_id: UUID, p: Principal | None, kind: str, note: str,
                               data: dict) -> None:
    await svc._add_event(conn, rid, p, kind, note=note, data=data)
    await conn.execute(text("UPDATE af_service_requests SET revision = revision + 1, updated_at = now() WHERE id = :r"),
                       {"r": rid})
    titles = {"REFUND_COMPLETED": "Refund sent", "REFUND_PROCESSING": "Refund on its way",
              "REFUND_REJECTED": "Refund not approved", "REFUND_FAILED": "Refund failed"}
    if kind in titles:
        await notify_users(conn, [customer_id], "REFUND", titles[kind], note, entity_type="service_request", entity_id=rid)
    await svc.notify_booking(conn, rid)


class RefundIn(BaseModel):
    amount: float | None = Field(default=None, gt=0, le=10_000_000, allow_inf_nan=False, description="Defaults to everything still refundable")
    reason: str = Field(min_length=3, max_length=500)
    paymentId: UUID | None = Field(default=None, description="Defaults to the latest payment with money left on it")
    method: Literal["razorpay", "cash", "upi", "card", "bank_transfer", "other"] | None = None
    reference: str | None = Field(default=None, max_length=100, description="Bank / UPI reference for a manual refund")
    notes: str | None = Field(default=None, max_length=1000)


@router.get("/bookings/{rid}/refunds")
async def list_booking_refunds(rid: UUID, p: Principal = Depends(current_principal),
                               conn: AsyncConnection = Depends(get_conn, scope="function")):
    b = await _booking_for(conn, rid)
    if p.role not in STAFF_ROLES and b["customer_id"] != p.user_id:
        raise HTTPException(404, "Booking not found")
    return {"refunds": await booking_refunds(conn, b["booking_id"]) if b["booking_id"] else []}


@router.post("/bookings/{rid}/refunds", status_code=201)
async def create_refund(rid: UUID, body: RefundIn, p: Principal = Depends(refund_staff),
                        conn: AsyncConnection = Depends(get_conn, scope="function")):
    """Operators ask for a refund; supervisors and admins refund at once."""
    # One refund at a time per booking, so two people cannot both give the same money back.
    await conn.execute(text("SELECT 1 FROM af_service_requests WHERE id = :r FOR UPDATE"), {"r": rid})
    b = await _booking_for(conn, rid)
    if b["booking_id"] is None:
        raise HTTPException(409, {"code": "NOTHING_PAID", "message": "Nothing has been paid on this booking."})
    if body.paymentId:
        pid = (await conn.execute(text("SELECT id FROM af_payments WHERE id = :p AND booking_id = :b"),
                                  {"p": body.paymentId, "b": b["booking_id"]})).scalar()
        if pid is None:
            raise HTTPException(404, "Payment not found on this booking")
    else:
        pid = None
        for cand in (await conn.execute(text("""SELECT id FROM af_payments WHERE booking_id = :b
                AND payment_status = 'succeeded' ORDER BY paid_at DESC"""), {"b": b["booking_id"]})).scalars():
            if await _refundable(conn, cand) > 0:
                pid = cand
                break
        if pid is None:
            raise HTTPException(409, {"code": "NOTHING_PAID", "message": "There is no paid amount left to refund."})
    left = await _refundable(conn, pid)
    amount = Decimal(str(body.amount)).quantize(Decimal("0.01")) if body.amount else left
    if amount <= 0 < left:
        raise HTTPException(422, {"code": "INVALID_AMOUNT", "message": "Enter an amount of at least ₹0.01."})
    if left <= 0 or amount > left:
        raise HTTPException(422, {"code": "REFUND_TOO_LARGE", "message": f"At most ₹{left} can be refunded on that payment."})
    status = "approved" if p.role in approvers else "requested"
    ref = await _insert_refund(conn, pid, amount, body.reason, status, p.user_id, body.method, body.notes)
    refund_id = (await conn.execute(text("SELECT id FROM af_refunds WHERE refund_reference = :r"), {"r": ref})).scalar_one()
    if status == "approved":
        await _pay_back(conn, refund_id, p, body.method, body.reference)
        st = (await conn.execute(text("SELECT refund_status FROM af_refunds WHERE id = :r"), {"r": refund_id})).scalar()
        kind = "REFUND_COMPLETED" if st == "completed" else "REFUND_PROCESSING"
        await _after_refund_change(conn, rid, b["customer_id"], p, kind, f"₹{amount} refunded: {body.reason}",
                                   {"refundReference": ref, "amount": float(amount)})
    else:
        await _after_refund_change(conn, rid, b["customer_id"], p, "REFUND_REQUESTED", f"₹{amount}: {body.reason}",
                                   {"refundReference": ref, "amount": float(amount)})
        await _tell_approvers(conn, rid, "Refund to approve", f"{b['request_number']}: ₹{amount} ({body.reason})")
    await conn.commit()
    return {"refunds": await booking_refunds(conn, b["booking_id"])}


class RefundDecisionIn(BaseModel):
    action: Literal["approve", "reject"]
    method: Literal["razorpay", "cash", "upi", "card", "bank_transfer", "other"] | None = None
    reference: str | None = Field(default=None, max_length=100)
    note: str | None = Field(default=None, max_length=500)


@router.put("/refunds/{refund_id}")
async def decide_refund(refund_id: UUID, body: RefundDecisionIn,
                        p: Principal = Depends(require_roles(Role.SUPERVISOR, Role.ADMIN)),
                        conn: AsyncConnection = Depends(get_conn, scope="function")):
    # Locked, so two supervisors pressing Approve together pay the customer once.
    await conn.execute(text("SELECT 1 FROM af_refunds WHERE id = :r FOR UPDATE"), {"r": refund_id})
    row = (await conn.execute(text(REFUND_SELECT + " WHERE rf.id = :r"), {"r": refund_id})).mappings().first()
    if row is None:
        raise HTTPException(404, "Refund not found")
    if row["refund_status"] != "requested":
        raise HTTPException(409, {"code": "REFUND_DECIDED", "message": f"This refund is already {row['refund_status']}."})
    cust = (await conn.execute(text("SELECT customer_id FROM af_service_requests WHERE id = :r"),
                               {"r": row["request_id"]})).scalar()
    data = {"refundReference": row["refund_reference"], "amount": float(row["refund_amount"])}
    if body.action == "reject":
        await conn.execute(text("""UPDATE af_refunds SET refund_status = 'rejected', approved_by = :u, processed_at = now(),
            notes = COALESCE(:n, notes), updated_at = now() WHERE id = :r"""), {"u": p.user_id, "n": body.note, "r": refund_id})
        await _after_refund_change(conn, row["request_id"], cust, p, "REFUND_REJECTED",
                                   f"₹{row['refund_amount']}: {body.note or 'not approved'}", data)
    else:
        if await _refundable(conn, row["payment_id"]) + Decimal(row["refund_amount"]) < Decimal(row["refund_amount"]):
            raise HTTPException(422, "More than was paid")
        await _pay_back(conn, refund_id, p, body.method, body.reference)
        st = (await conn.execute(text("SELECT refund_status FROM af_refunds WHERE id = :r"), {"r": refund_id})).scalar()
        await _after_refund_change(conn, row["request_id"], cust, p,
                                   "REFUND_COMPLETED" if st == "completed" else "REFUND_PROCESSING",
                                   f"₹{row['refund_amount']} refunded: {row['refund_reason']}", data)
    await conn.commit()
    row = (await conn.execute(text(REFUND_SELECT + " WHERE rf.id = :r"), {"r": refund_id})).mappings().one()
    return refund_out(row)


@router.get("/admin/refunds")
async def all_refunds(status: str | None = None, _: Principal = Depends(require_roles(Role.SUPERVISOR, Role.ADMIN, Role.OPERATOR)),
                      conn: AsyncConnection = Depends(get_conn, scope="function")):
    rows = (await conn.execute(text(REFUND_SELECT + (" WHERE rf.refund_status = :s" if status else "") +
                                    " ORDER BY rf.requested_at DESC LIMIT 500"),
                               {"s": status} if status else {})).mappings().all()
    return {"refunds": [refund_out(r) for r in rows]}


async def razorpay_refund_event(conn: AsyncConnection, kind: str, entity: dict) -> None:
    """refund.processed / refund.failed from the Razorpay webhook."""
    if not entity.get("id"):
        return
    row = (await conn.execute(text(REFUND_SELECT + " WHERE rf.gateway_refund_id = :g"), {"g": entity["id"]})).mappings().first()
    if row is None or row["refund_status"] in ("completed", "failed"):
        return
    st = "completed" if kind == "refund.processed" else "failed"
    await conn.execute(text("""UPDATE af_refunds SET refund_status = :s, processed_at = now(), updated_at = now()
        WHERE id = :r"""), {"s": st, "r": row["id"]})
    cust = (await conn.execute(text("SELECT customer_id FROM af_service_requests WHERE id = :r"),
                               {"r": row["request_id"]})).scalar()
    await _after_refund_change(conn, row["request_id"], cust, None,
                               "REFUND_COMPLETED" if st == "completed" else "REFUND_FAILED",
                               f"₹{row['refund_amount']} {'refunded' if st == 'completed' else 'refund failed'}",
                               {"refundReference": row["refund_reference"], "amount": float(row["refund_amount"])})


# ------------------------------------------------------------------ provider payouts
async def _earnings(conn: AsyncConnection, provider_id: UUID | None) -> list[dict]:
    """Completed home-care / rehab visits with a fee, per provider, with the payout that covered each (if any)."""
    rows = (await conn.execute(text("""
        SELECT sr.id, sr.request_number, sr.updated_at, cr.category, cr.service_name, cr.fee,
               pr.id AS provider_uuid, COALESCE(pr.provider_code, pr.id::text) AS provider_ref, pr.provider_name,
               hp.full_name AS clinician_name, hp.id AS clinician_id, hp.professional_type AS clinician_type
        FROM af_care_requests cr
        JOIN af_service_requests sr ON sr.id = cr.request_id
        JOIN af_providers pr ON pr.id = COALESCE(cr.selected_provider_id,
             (SELECT rc.provider_id FROM af_rehabilitation_centers rc WHERE rc.id = cr.rehab_center_id))
        LEFT JOIN af_healthcare_professionals hp ON hp.id = cr.selected_professional_id
        WHERE sr.workflow_status = 'CARE_COMPLETED' AND cr.fee IS NOT NULL AND cr.fee > 0
          AND (CAST(:p AS uuid) IS NULL OR pr.id = CAST(:p AS uuid))
        ORDER BY sr.updated_at DESC"""), {"p": provider_id})).mappings().all()
    paid: dict[str, dict] = {}
    for rec in (await conn.execute(text("SELECT record_id, data FROM af_ops_records WHERE kind = 'PROVIDER_PAYOUT'"))):
        for bid in rec.data.get("bookingIds", []):
            paid[bid] = {"payoutId": rec.record_id, "paidOn": rec.data.get("paidOn")}
    house = await _house(conn)
    out = []
    for r in rows:
        fee = Decimal(r["fee"])
        # Rehab has no commission; Ambulance First's own staff keep their full fare (Harsha, 16 Dec).
        own = house is not None and r["provider_uuid"] == house
        platform = Decimal(0) if r["category"] == "REHABILITATION" or own \
            else (fee * HOME_PLATFORM_SHARE).quantize(Decimal(1))
        out.append(svc.drop_none({
            "bookingId": str(r["id"]), "bookingReference": r["request_number"], "serviceName": r["service_name"],
            "category": r["category"], "providerId": r["provider_ref"], "providerUuid": str(r["provider_uuid"]),
            "providerName": r["provider_name"], "clinicianName": r["clinician_name"],
            "clinicianId": str(r["clinician_id"]) if r["clinician_id"] else None, "clinicianType": r["clinician_type"],
            "houseProvider": r["provider_uuid"] == house,
            "completedAt": svc.iso(r["updated_at"]), "fee": float(fee), "platformShare": float(platform),
            "providerShare": float(fee - platform), **(paid.get(str(r["id"])) or {}),
            "status": "PAID" if str(r["id"]) in paid else "DUE"}))
    return out


async def _house(conn) -> UUID | None:
    try:
        return await svc.house_provider_id(conn)
    except Exception:  # noqa: BLE001 - no house provider set up yet
        return None


async def _payouts(conn: AsyncConnection, provider_uuid: UUID | None = None) -> list[dict]:
    rows = (await conn.execute(text("""SELECT record_id, data, created_at FROM af_ops_records WHERE kind = 'PROVIDER_PAYOUT'
        ORDER BY created_at DESC LIMIT 500"""))).all()
    out = []
    for r in rows:
        if provider_uuid and r.data.get("providerUuid") != str(provider_uuid):
            continue
        out.append({"id": r.record_id, **r.data, "recordedAt": svc.iso(r.created_at)})
    return out


@router.get("/admin/payouts")
async def payouts_overview(providerId: str | None = None, _: Principal = Depends(require_roles(Role.ADMIN, Role.SUPERVISOR)),
                           conn: AsyncConnection = Depends(get_conn, scope="function")):
    pid = await svc._resolve(conn, "af_providers", "provider_code", providerId) if providerId else None
    if providerId and pid is None:
        raise HTTPException(404, "Provider not found")
    earnings = await _earnings(conn, pid)
    due = sum(e["providerShare"] for e in earnings if e["status"] == "DUE")
    return {"earnings": earnings, "payouts": await _payouts(conn, pid), "totalDue": due}


class PayoutIn(BaseModel):
    providerId: str
    bookingIds: list[UUID] = Field(min_length=1, max_length=500)
    method: Literal["bank_transfer", "upi", "cash", "cheque", "other"]
    reference: str = Field(min_length=2, max_length=100, description="Bank UTR / UPI reference / cheque number")
    paidOn: date | None = None
    notes: str | None = Field(default=None, max_length=1000)


@router.post("/admin/payouts", status_code=201)
async def record_payout(body: PayoutIn, p: Principal = Depends(admins), conn: AsyncConnection = Depends(get_conn, scope="function")):
    pid = await svc._resolve(conn, "af_providers", "provider_code", body.providerId)
    if pid is None:
        raise HTTPException(404, "Provider not found")
    # One payout at a time per provider, so a double click cannot record the same visits twice.
    await conn.execute(text("SELECT pg_advisory_xact_lock(hashtextextended(:k, 0))"), {"k": f"payout:{pid}"})
    earnings = {e["bookingId"]: e for e in await _earnings(conn, pid)}
    picked = []
    for bid in dict.fromkeys(str(b) for b in body.bookingIds):
        e = earnings.get(bid)
        if e is None:
            raise HTTPException(422, {"code": "NOT_PAYABLE",
                                      "message": "Every visit must be a completed visit of this provider with a fee."})
        if e["status"] == "PAID":
            raise HTTPException(409, {"code": "ALREADY_PAID_OUT",
                                      "message": f"{e['bookingReference']} was already paid out ({e.get('payoutId')})."})
        picked.append(e)
    amount = sum(Decimal(str(e["providerShare"])) for e in picked)
    rec_id = f"PO-{datetime.now(UTC):%Y%m%d}-{secrets.token_hex(3).upper()}"
    data = {"providerId": body.providerId, "providerUuid": str(pid), "providerName": picked[0]["providerName"],
            "bookingIds": [e["bookingId"] for e in picked], "bookingReferences": [e["bookingReference"] for e in picked],
            "amount": float(amount), "method": body.method, "reference": body.reference,
            "paidOn": (body.paidOn or datetime.now(UTC).date()).isoformat(), "notes": body.notes,
            "recordedBy": p.name,
            "clinicianNames": sorted({e["clinicianName"] for e in picked if e.get("clinicianName")})}
    await conn.execute(text("""INSERT INTO af_ops_records (kind, record_id, request_id, data, created_by, updated_by)
        VALUES ('PROVIDER_PAYOUT', :i, NULL, CAST(:d AS jsonb), :u, :u)"""), {"i": rec_id, "d": json.dumps(data), "u": p.user_id})
    clinicians = [e["clinicianId"] for e in picked if e.get("clinicianId")]
    members = (await conn.execute(text("""SELECT user_id FROM af_healthcare_professionals
        WHERE id::text = ANY(:h) AND user_id IS NOT NULL"""), {"h": clinicians})).scalars().all() if clinicians else []
    if not members or not all(e.get("clinicianId") for e in picked):
        members = list(members) + list((await conn.execute(text(
            "SELECT user_id FROM af_provider_members WHERE provider_id = :p AND is_active AND member_role <> 'practitioner'"),
            {"p": pid})).scalars().all())
    await notify_users(conn, members, "PAYOUT", "Payout sent",
                       f"₹{amount} for {len(picked)} visit(s), ref {body.reference}")
    await conn.execute(text("SELECT pg_notify(:c, :p)"), {"c": svc.NOTIFY_CHANNEL, "p": json.dumps(
        {"t": "ops", "kinds": ["PROVIDER_PAYOUT"], "by": str(p.user_id)})})
    await conn.commit()
    return {"id": rec_id, **data}


@router.get("/providers/me/payouts")
async def my_payouts(p: Principal = Depends(providers), conn: AsyncConnection = Depends(get_conn, scope="function")):
    """The provider's completed visits, what they earn on each, and the payouts received."""
    earnings = await _earnings(conn, p.provider_id)
    if p.professional_id is not None:
        # A clinician on a team sees only their own visits.
        mine = {str(r) for r in (await conn.execute(text("""SELECT request_id FROM af_care_requests
            WHERE selected_professional_id = :h"""), {"h": p.professional_id})).scalars()}
        team_managed = (await conn.execute(text("""SELECT count(*) FROM af_healthcare_professionals
            WHERE provider_id = :p"""), {"p": p.provider_id})).scalar() > 1
        if team_managed:
            earnings = [e for e in earnings if e["bookingId"] in mine]
            payouts = [po for po in await _payouts(conn, p.provider_id) if mine & set(po.get("bookingIds") or [])]
        else:
            payouts = await _payouts(conn, p.provider_id)
    else:
        payouts = await _payouts(conn, p.provider_id)
    return {"earnings": earnings, "payouts": payouts,
            "totalDue": sum(e["providerShare"] for e in earnings if e["status"] == "DUE"),
            "totalPaid": sum(e["providerShare"] for e in earnings if e["status"] == "PAID")}
