"""Payments: online by Razorpay payment link, or cash / UPI / card recorded by Operations.

Online flow: the customer taps Pay, the API creates a Razorpay payment link for what is still due and the app
opens it (UPI, cards, netbanking). Razorpay calls our webhook when it is paid; the API then records the payment
in af_payments, issues a paid invoice (af_invoices), adds PAYMENT_CONFIRMED to the booking timeline and tells
the customer and Operations. Nothing is marked paid from the app's word alone.

Switched off (503 PAYMENTS_NOT_CONFIGURED) until AF_RAZORPAY_KEY_ID / _KEY_SECRET / _WEBHOOK_SECRET are set.
Cash and offline payments recorded by staff work without Razorpay.
"""
import hashlib
import hmac
import json
import secrets
from datetime import UTC, datetime
from decimal import Decimal
from typing import Literal
from uuid import UUID

import httpx
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncConnection

from ..config import get_settings
from ..db import get_conn
from ..deps import current_principal, require_roles
from ..principal import Principal
from ..roles import STAFF_ROLES, Role
from ..services import bookings as svc

router = APIRouter(prefix="/api/v1", tags=["payments"])
cashiers = require_roles(Role.OPERATOR, Role.SUPERVISOR, Role.ADMIN, Role.DRIVER, Role.PROVIDER)


def online_configured() -> bool:
    s = get_settings()
    return bool(s.razorpay_key_id and s.razorpay_key_secret and s.razorpay_webhook_secret)


async def _context(conn: AsyncConnection, p: Principal, rid: UUID) -> dict:
    """The booking, what it costs and what is paid. Customers see only their own bookings."""
    row = (await conn.execute(text("""
        SELECT sr.id, sr.request_number, sr.customer_id, sr.workflow_status AS status, b.id AS booking_id, u.full_name, u.email, u.phone,
               COALESCE((SELECT q.quoted_amount FROM af_quotations q WHERE q.id = b.accepted_quotation_id),
                        cr.fee) AS total
        FROM af_service_requests sr JOIN af_users u ON u.id = sr.customer_id
        LEFT JOIN af_bookings b ON b.request_id = sr.id
        LEFT JOIN af_care_requests cr ON cr.request_id = sr.id
        WHERE sr.id = :r"""), {"r": rid})).mappings().first()
    field = p.role in (Role.DRIVER, Role.PROVIDER)  # checked by _field_check before this
    if row is None or (p.role not in STAFF_ROLES and not field and row["customer_id"] != p.user_id):
        raise HTTPException(404, "Booking not found")
    ctx = dict(row)
    ctx["paid"] = Decimal(0)
    ctx["payments"] = []
    ctx["refunds"] = []
    if row["booking_id"]:
        pays = (await conn.execute(text("""SELECT id, payment_reference, gateway_provider, amount, currency_code,
            payment_method, payment_status, paid_at, created_at, payment_link_url, notes
            FROM af_payments WHERE booking_id = :b ORDER BY created_at DESC"""), {"b": row["booking_id"]})).mappings().all()
        ctx["payments"] = [dict(x) for x in pays]
        ctx["paid"] = sum((x["amount"] for x in pays if x["payment_status"] == "succeeded"), Decimal(0))
        from .money import booking_refunds
        ctx["refunds"] = await booking_refunds(conn, row["booking_id"])
    return ctx


def _out(ctx: dict) -> dict:
    total = ctx["total"]
    due = max(Decimal(total) - ctx["paid"], Decimal(0)) if total is not None else None
    return {
        "bookingId": str(ctx["id"]), "bookingReference": ctx["request_number"], "currency": "INR",
        "total": float(total) if total is not None else None, "paid": float(ctx["paid"]),
        "due": float(due) if due is not None else None, "onlineAvailable": online_configured(),
        "refunded": float(sum(Decimal(str(r["amount"])) for r in ctx["refunds"] if r["status"] == "completed")),
        "refunds": ctx["refunds"],
        "payments": [{k: v for k, v in {
            "id": str(x["id"]), "reference": x["payment_reference"], "amount": float(x["amount"]),
            "currency": x["currency_code"], "method": x["payment_method"] or x["gateway_provider"],
            "status": x["payment_status"], "paidAt": svc.iso(x["paid_at"]), "createdAt": svc.iso(x["created_at"]),
            "linkUrl": x["payment_link_url"] if x["payment_status"] in ("pending", "processing") else None,
        }.items() if v is not None} for x in ctx["payments"]],
    }


async def _field_check(conn: AsyncConnection, p: Principal, rid: UUID) -> None:
    """A driver sees payments only on their own trip; a clinician only on a visit they accepted."""
    if p.role in (Role.DRIVER, Role.PROVIDER):
        got = await svc.load_one(conn, rid)
        if got is None or not got[1].visible_to(p) or (p.role is Role.PROVIDER and not got[1].provider_accepted(p)):
            raise HTTPException(404, "Booking not found")


@router.get("/bookings/{rid}/payments")
async def booking_payments(rid: UUID, p: Principal = Depends(current_principal), conn: AsyncConnection = Depends(get_conn, scope="function")):
    await _field_check(conn, p, rid)
    return _out(await _context(conn, p, rid))


class LinkIn(BaseModel):
    amount: float | None = Field(default=None, gt=0, le=10_000_000, allow_inf_nan=False,
                                 description="Defaults to everything still due")


@router.post("/bookings/{rid}/payment-link", status_code=201)
async def create_payment_link(rid: UUID, body: LinkIn | None = None, p: Principal = Depends(current_principal),
                              conn: AsyncConnection = Depends(get_conn, scope="function")):
    """A Razorpay payment link for what is still due (reused while it is open)."""
    if p.role is not Role.CUSTOMER and p.role not in STAFF_ROLES:
        raise HTTPException(403, "Only the customer or Operations can request a payment link")
    if not online_configured():
        raise HTTPException(503, {"code": "PAYMENTS_NOT_CONFIGURED",
                                  "message": "Online payment is not switched on yet. Please pay Operations or the crew."})
    ctx = await _context(conn, p, rid)
    if ctx["booking_id"] is None or ctx["total"] is None:
        raise HTTPException(409, {"code": "NOTHING_TO_PAY", "message": "There is no accepted quote or fee to pay yet."})
    if ctx["status"] == "CANCELLED":
        raise HTTPException(409, {"code": "BOOKING_CANCELLED", "message": "This booking was cancelled, so there is nothing to pay."})
    due = Decimal(ctx["total"]) - ctx["paid"]
    amount = Decimal(str(body.amount)).quantize(Decimal("0.01")) if body and body.amount else due
    if amount < 1:
        raise HTTPException(422, {"code": "INVALID_AMOUNT", "message": "An online payment must be at least ₹1."})
    if due <= 0:
        raise HTTPException(409, {"code": "ALREADY_PAID", "message": "This booking is already paid."})
    if amount > due:
        raise HTTPException(422, "That is more than the amount due")
    for x in ctx["payments"]:  # an open link for the same amount: send it again
        if x["payment_status"] == "pending" and x["gateway_provider"] == "razorpay" and x["payment_link_url"] \
                and Decimal(x["amount"]) == amount:
            return _out(ctx) | {"linkUrl": x["payment_link_url"], "paymentId": str(x["id"])}
    s = get_settings()
    reference = f"PAY-{ctx['request_number']}-{secrets.token_hex(3).upper()}"
    payload = {
        "amount": int(amount * 100), "currency": "INR", "accept_partial": False, "reference_id": reference,
        "description": f"Ambulance First {ctx['request_number']}",
        "customer": {k: v for k, v in {"name": ctx["full_name"], "email": ctx["email"], "contact": ctx["phone"]}.items() if v},
        "notify": {"sms": False, "email": False}, "reminder_enable": False,
        "expire_by": int(datetime.now(UTC).timestamp()) + max(s.payment_link_minutes, 16) * 60,
        "notes": {"booking_id": str(rid), "booking_reference": ctx["request_number"]},
    }
    if s.payment_callback_url:
        payload |= {"callback_url": s.payment_callback_url, "callback_method": "get"}
    try:
        async with httpx.AsyncClient(timeout=20) as client:
            r = await client.post(f"{s.razorpay_api_url}/payment_links", json=payload,
                                  auth=(s.razorpay_key_id, s.razorpay_key_secret))
    except httpx.HTTPError:
        raise HTTPException(502, "The payment service did not answer. Try again in a minute.") from None
    if r.status_code >= 300:
        raise HTTPException(502, {"code": "GATEWAY_ERROR", "message": "The payment service refused the request.",
                                  "detail": r.json().get("error", {}).get("description") if r.content else None})
    link = r.json()
    pid = (await conn.execute(text("""INSERT INTO af_payments (booking_id, payment_reference, gateway_provider,
        gateway_order_id, amount, currency_code, payment_status, payment_link_url)
        VALUES (:b, :ref, 'razorpay', :oid, :amt, 'INR', 'pending', :url) RETURNING id"""),
        {"b": ctx["booking_id"], "ref": reference, "oid": link["id"], "amt": amount, "url": link["short_url"]})).scalar_one()
    await conn.commit()
    ctx = await _context(conn, p, rid)
    return _out(ctx) | {"linkUrl": link["short_url"], "paymentId": str(pid)}


async def _issue_invoice(conn: AsyncConnection, booking_id: UUID, reference: str) -> None:
    """One invoice per booking for the full amount, marked paid when payments cover it."""
    row = (await conn.execute(text("""SELECT COALESCE(q.quoted_amount, cr.fee) AS total, q.subtotal, q.tax_amount,
            (SELECT COALESCE(sum(amount), 0) FROM af_payments WHERE booking_id = b.id AND payment_status = 'succeeded') AS paid
        FROM af_bookings b LEFT JOIN af_quotations q ON q.id = b.accepted_quotation_id
        LEFT JOIN af_care_requests cr ON cr.request_id = b.request_id WHERE b.id = :b"""), {"b": booking_id})).first()
    if row is None or row.total is None:
        return
    total = Decimal(row.total)
    tax = Decimal(row.tax_amount or 0)
    subtotal = total - tax
    status = "paid" if row.paid >= total else "partially_paid"
    await conn.execute(text("""INSERT INTO af_invoices (booking_id, invoice_number, subtotal, tax_amount, discount_amount,
            total_amount, invoice_status, issued_at)
        SELECT :b, :n, :s, :t, 0, :tot, :st, now()
        WHERE NOT EXISTS (SELECT 1 FROM af_invoices WHERE booking_id = :b AND invoice_status <> 'void')"""),
        {"b": booking_id, "n": f"INV-{reference}", "s": subtotal, "t": tax, "tot": total, "st": status})
    await conn.execute(text("""UPDATE af_invoices SET invoice_status = :st, updated_at = now()
        WHERE booking_id = :b AND invoice_status IN ('issued', 'partially_paid', 'paid')"""), {"st": status, "b": booking_id})


async def _confirmed(conn: AsyncConnection, payment_id: UUID, actor: Principal | None) -> None:
    info = (await conn.execute(text("""SELECT p.booking_id, p.amount, p.payment_method, b.request_id, sr.request_number
        FROM af_payments p JOIN af_bookings b ON b.id = p.booking_id JOIN af_service_requests sr ON sr.id = b.request_id
        WHERE p.id = :p"""), {"p": payment_id})).first()
    await _issue_invoice(conn, info.booking_id, info.request_number)
    await svc._add_event(conn, info.request_id, actor, "PAYMENT_CONFIRMED",
                         note=f"₹{info.amount} by {info.payment_method or 'online'}",
                         data={"paymentId": str(payment_id), "amount": float(info.amount)})
    await conn.execute(text("UPDATE af_service_requests SET revision = revision + 1, updated_at = now() WHERE id = :r"),
                       {"r": info.request_id})
    await svc.notify_booking(conn, info.request_id)


@router.post("/payments/razorpay/webhook")
async def razorpay_webhook(request: Request, conn: AsyncConnection = Depends(get_conn, scope="function")):
    """Razorpay → us. Verified with the webhook secret; safe to receive the same event twice."""
    s = get_settings()
    raw = await request.body()
    given = request.headers.get("X-Razorpay-Signature", "")
    expected = hmac.new(s.razorpay_webhook_secret.encode(), raw, hashlib.sha256).hexdigest()
    if not s.razorpay_webhook_secret or not hmac.compare_digest(given, expected):
        raise HTTPException(400, "Bad signature")
    event = json.loads(raw)
    kind = event.get("event", "")
    if kind in ("refund.processed", "refund.failed"):
        from .money import razorpay_refund_event
        await razorpay_refund_event(conn, kind, (event.get("payload", {}).get("refund") or {}).get("entity") or {})
        await conn.commit()
        return {"ok": True}
    entity = (event.get("payload", {}).get("payment_link") or {}).get("entity") or {}
    pay = (event.get("payload", {}).get("payment") or {}).get("entity") or {}
    link_id = entity.get("id")
    if not link_id:
        return {"ok": True}
    row = (await conn.execute(text("""SELECT id, payment_status FROM af_payments
        WHERE gateway_provider = 'razorpay' AND gateway_order_id = :l FOR UPDATE"""), {"l": link_id})).first()
    if row is None:
        return {"ok": True}
    if kind == "payment_link.paid" and row.payment_status != "succeeded":
        await conn.execute(text("""UPDATE af_payments SET payment_status = 'succeeded', gateway_payment_id = :gp,
            payment_method = :m, paid_at = now(), updated_at = now() WHERE id = :p"""),
            {"gp": pay.get("id"), "m": pay.get("method") or "online", "p": row.id})
        await _confirmed(conn, row.id, None)
    elif kind in ("payment_link.expired", "payment_link.cancelled") and row.payment_status == "pending":
        await conn.execute(text("UPDATE af_payments SET payment_status = 'cancelled', updated_at = now() WHERE id = :p"),
                           {"p": row.id})
    await conn.commit()
    return {"ok": True}


class OfflineIn(BaseModel):
    amount: float = Field(gt=0, le=10_000_000, allow_inf_nan=False)
    method: Literal["cash", "upi", "card", "bank_transfer", "insurance", "other"]
    reference: str | None = Field(default=None, max_length=100, description="UPI / card slip / transfer reference")
    notes: str | None = Field(default=None, max_length=1000)


@router.post("/bookings/{rid}/payments", status_code=201)
async def record_offline_payment(rid: UUID, body: OfflineIn, p: Principal = Depends(cashiers),
                                 conn: AsyncConnection = Depends(get_conn, scope="function")):
    """Operations records money taken by phone or at the desk; the driver or the clinician records what they took
    at the door, only on a booking that is theirs."""
    await _field_check(conn, p, rid)
    if p.role in (Role.DRIVER, Role.PROVIDER):
        if body.method not in ("cash", "upi", "card"):
            raise HTTPException(422, "The crew can record cash, UPI or card payments only")
    # One payment at a time per booking, so two people recording the same cash cannot both pass the checks below.
    await conn.execute(text("SELECT 1 FROM af_service_requests WHERE id = :r FOR UPDATE"), {"r": rid})
    ctx = await _context(conn, p, rid)
    if ctx["booking_id"] is None:
        raise HTTPException(409, "The customer has not accepted a quote yet")
    if ctx["status"] == "CANCELLED":
        raise HTTPException(409, {"code": "BOOKING_CANCELLED", "message": "This booking was cancelled, so no payment can be recorded on it."})
    amount = Decimal(str(body.amount)).quantize(Decimal("0.01"))
    if amount <= 0:
        raise HTTPException(422, {"code": "INVALID_AMOUNT", "message": "Enter an amount of at least ₹0.01."})
    due = Decimal(ctx["total"]) - ctx["paid"] if ctx["total"] is not None else None  # a visit may have no fee set yet
    if due is not None and due <= 0:
        raise HTTPException(409, {"code": "ALREADY_PAID", "message": "This booking is already paid in full."})
    if due is not None and amount > due:
        raise HTTPException(422, {"code": "MORE_THAN_DUE", "message": f"Only ₹{due} is still due on this booking."})
    if body.reference and (await conn.execute(text("""SELECT 1 FROM af_payments WHERE gateway_provider = 'offline'
            AND gateway_payment_id = :g"""), {"g": body.reference})).first():
        raise HTTPException(409, {"code": "DUPLICATE_REFERENCE",
                                  "message": f"A payment with reference {body.reference} is already recorded."})
    ref = f"PAY-{ctx['request_number']}-{secrets.token_hex(3).upper()}"
    pid = (await conn.execute(text("""INSERT INTO af_payments (booking_id, payment_reference, gateway_provider,
        gateway_payment_id, amount, currency_code, payment_method, payment_status, paid_at, recorded_by, notes)
        VALUES (:b, :ref, 'offline', :gp, :amt, 'INR', :m, 'succeeded', now(), :u, :n) RETURNING id"""),
        {"b": ctx["booking_id"], "ref": ref, "gp": body.reference, "amt": amount, "m": body.method,
         "u": p.user_id, "n": body.notes})).scalar_one()
    await _confirmed(conn, pid, p)
    await conn.commit()
    return _out(await _context(conn, p, rid))
