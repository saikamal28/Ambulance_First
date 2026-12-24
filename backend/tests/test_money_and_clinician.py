"""Refunds, provider payouts, crew cash collection, and the clinician chosen for a home visit (migration 004)."""
import hashlib
import hmac
import json
import secrets
from datetime import UTC, datetime, timedelta

from .test_booking_flow import TRANSPORT, ok, patch, quote_for
from .test_visit_hours import ALL_WEEK, _new_doctor


def _paid_booking(client, as_, amount=2625):
    b = ok(client.post("/api/v1/bookings", json={"booking": TRANSPORT}, headers=as_("customer")))
    b = ok(patch(client, as_("ops"), b, {"status": "QUOTE_SENT", "quote": quote_for()}))
    b = ok(patch(client, as_("customer"), b, {"status": "CUSTOMER_ACCEPTED",
                                              "quote": {"status": "ACCEPTED", "decision": "ACCEPTED"}}))
    ok(client.post(f"/api/v1/bookings/{b['id']}/payments", json={"amount": amount, "method": "upi", "reference": f"UPI{secrets.token_hex(4)}"},
                   headers=as_("ops")))
    return b


def test_operator_requests_supervisor_approves_refund(client, as_, db):
    b = _paid_booking(client, as_)
    url = f"/api/v1/bookings/{b['id']}/refunds"
    assert client.post(url, json={"reason": "Overcharged"}, headers=as_("customer")).status_code == 403
    assert client.post(url, json={"amount": 5000, "reason": "Too much"}, headers=as_("ops")).status_code == 422
    out = ok(client.post(url, json={"amount": 500, "reason": "Overcharged for oxygen"}, headers=as_("ops")))
    rf = out["refunds"][0]
    assert rf["status"] == "requested" and rf["amount"] == 500 and rf["requestedBy"]
    # The customer sees it on the booking's payments
    p = ok(client.get(f"/api/v1/bookings/{b['id']}/payments", headers=as_("customer")))
    assert p["refunds"][0]["status"] == "requested" and p["refunded"] == 0
    # An operator cannot approve; a supervisor can (cash/UPI refunds are recorded as handed back)
    assert client.put(f"/api/v1/refunds/{rf['id']}", json={"action": "approve"}, headers=as_("ops")).status_code == 403
    done = ok(client.put(f"/api/v1/refunds/{rf['id']}", json={"action": "approve", "method": "upi", "reference": "RUPI9"},
                         headers=as_("supervisor")))
    assert done["status"] == "completed" and done["approvedBy"] and done["method"] == "upi"
    assert client.put(f"/api/v1/refunds/{rf['id']}", json={"action": "reject"},
                      headers=as_("supervisor")).status_code == 409
    p = ok(client.get(f"/api/v1/bookings/{b['id']}/payments", headers=as_("customer")))
    assert p["refunded"] == 500
    events = [e["type"] for e in ok(client.get(f"/api/v1/bookings/{b['id']}", headers=as_("customer")))["events"]]
    assert "REFUND_REQUESTED" in events and "REFUND_COMPLETED" in events
    listed = ok(client.get("/api/v1/admin/payments", headers=as_("admin")))["payments"]
    assert next(x for x in listed if x["bookingId"] == b["id"])["refunded"] == 500
    # Supervisor refunds the rest at once; nothing left after that
    ok(client.post(url, json={"reason": "Goodwill", "method": "cash"}, headers=as_("supervisor")))
    assert client.post(url, json={"reason": "Again"}, headers=as_("supervisor")).status_code == 409
    assert ok(client.get("/api/v1/admin/refunds", headers=as_("admin")))["refunds"]


def test_cancelling_a_paid_booking_raises_a_refund(client, as_, db):
    b = _paid_booking(client, as_, amount=1000)
    b = ok(client.get(f"/api/v1/bookings/{b['id']}", headers=as_("ops")))
    ok(patch(client, as_("ops"), b, {"status": "CANCELLED", "cancellationReason": "Patient recovered"}))
    refunds = ok(client.get(f"/api/v1/bookings/{b['id']}/refunds", headers=as_("customer")))["refunds"]
    assert len(refunds) == 1 and refunds[0]["status"] == "requested" and refunds[0]["amount"] == 1000
    assert ok(client.get("/api/v1/admin/refunds?status=requested", headers=as_("supervisor")))["refunds"]
    r = ok(client.put(f"/api/v1/refunds/{refunds[0]['id']}", json={"action": "reject", "note": "Service delivered"},
                      headers=as_("admin")))
    assert r["status"] == "rejected"


def test_razorpay_refund_needs_keys_and_webhook_completes_it(client, as_, db):
    b = _paid_booking(client, as_, amount=700)
    pay = f"pay_{secrets.token_hex(5)}"
    db(f"""UPDATE af_payments SET gateway_provider = 'razorpay', gateway_payment_id = '{pay}'
           WHERE booking_id = (SELECT id FROM af_bookings WHERE request_id = '{b['id']}')""")
    r = client.post(f"/api/v1/bookings/{b['id']}/refunds", json={"reason": "Duplicate"}, headers=as_("supervisor"))
    assert r.status_code == 503 and r.json()["detail"]["code"] == "PAYMENTS_NOT_CONFIGURED"
    # Pretend Razorpay accepted a refund earlier, then the webhook says it went through
    gid = f"rfnd_{secrets.token_hex(5)}"
    db(f"""INSERT INTO af_refunds (payment_id, refund_reference, gateway_refund_id, refund_amount, refund_status)
           SELECT id, 'RF-TEST-{gid}', '{gid}', 700, 'processing' FROM af_payments WHERE gateway_payment_id = '{pay}'
           RETURNING id""")
    body = json.dumps({"event": "refund.processed", "payload": {"refund": {"entity": {"id": gid}}}}).encode()
    sig = hmac.new(b"whsec_test_only", body, hashlib.sha256).hexdigest()
    assert client.post("/api/v1/payments/razorpay/webhook", content=body,
                       headers={"X-Razorpay-Signature": sig}).status_code == 200
    assert db(f"SELECT refund_status FROM af_refunds WHERE gateway_refund_id = '{gid}'") == ["completed"]


def test_same_offline_reference_twice_is_a_409_not_a_500(client, as_):
    b = _paid_booking(client, as_, amount=100)
    ref = f"UPI{secrets.token_hex(4)}"
    url = f"/api/v1/bookings/{b['id']}/payments"
    ok(client.post(url, json={"amount": 10, "method": "upi", "reference": ref}, headers=as_("ops")))
    r = client.post(url, json={"amount": 10, "method": "upi", "reference": ref}, headers=as_("ops"))
    assert r.status_code == 409 and r.json()["detail"]["code"] == "DUPLICATE_REFERENCE"


def test_driver_records_cash_on_own_trip_only(client, as_):
    from .test_reviews import completed_trip
    d = completed_trip(client, as_, driver="driver2", code="AF-DRV-072", vehicle="VEH-072")
    url = f"/api/v1/bookings/{d['id']}/payments"
    assert client.post(url, json={"amount": 100, "method": "cash"}, headers=as_("driver3")).status_code == 404
    assert client.post(url, json={"amount": 100, "method": "insurance"}, headers=as_("driver2")).status_code in (404, 422)


def _hours(client, h, fee=900):
    ok(client.put("/api/v1/providers/me/visit-hours", json={"slotMinutes": 60, "days": ALL_WEEK, "feeRupees": fee},
                  headers=h))


def _book(client, as_, clinician, day, slot):
    return client.post("/api/v1/bookings", json={"booking": {
        "serviceType": "HOME_CARE", "requestedTier": "UNSURE", "priority": "MEDIUM", "isUrgent": False,
        "patient": {"name": "Ravi", "age": 60, "gender": "Male"},
        "pickup": {"address": "Plot 3, Banjara Hills", "city": "Hyderabad"},
        "care": {"category": "HOME_SERVICE", "serviceName": "Doctor home visit", "routing": "CUSTOMER_SELECTED",
                 "providerGroup": "doctor", "providerId": clinician, "providerResponse": "PENDING",
                 "visitDate": day, "visitSlot": slot}}}, headers=as_("customer"))


def test_chosen_clinician_is_saved_shown_and_not_double_booked(client, as_, db):
    d, h = _new_doctor(client, as_, verified=True)
    d2, h2 = _new_doctor(client, as_, verified=True)  # same (house) provider, different doctor
    _hours(client, h)
    _hours(client, h2)
    listed = next(c for c in ok(client.get("/api/v1/public/home-clinicians"))["clinicians"] if c["id"] == d["id"])
    day = sorted(listed["slots"])[-1]
    slot = listed["slots"][day][2]
    b = ok(_book(client, as_, d["id"], day, f"{day[5:]} at {slot}"))      # the app sends a label like "Dec 22 at 10:00 AM"
    assert b["care"]["clinicianId"] == d["id"] and b["care"]["clinicianName"] == "Dr. Nainisha Rao"
    assert b["care"]["fee"] == 900
    ops = ok(client.get(f"/api/v1/bookings/{b['id']}", headers=as_("ops")))
    assert ops["care"]["clinicianName"] == "Dr. Nainisha Rao"
    # Same doctor, same slot: refused, and the slot is no longer offered
    r = _book(client, as_, d["id"], day, slot)
    assert r.status_code == 409 and r.json()["detail"]["code"] == "SLOT_TAKEN"
    again = next(c for c in ok(client.get("/api/v1/public/home-clinicians"))["clinicians"] if c["id"] == d["id"])
    assert slot not in again["slots"].get(day, [])
    # Another doctor at the same time is fine
    ok(_book(client, as_, d2["id"], day, slot))
    # Only the chosen doctor (not every doctor on the same team) sees and accepts the visit
    assert all(x["id"] != b["id"] for x in ok(client.get("/api/v1/bookings", headers=h2))["bookings"])
    mine = ok(client.get(f"/api/v1/bookings/{b['id']}", headers=h))
    acc = ok(patch(client, h, mine, {"status": "CARE_SCHEDULED", "care": {"providerResponse": "ACCEPTED"}}))
    assert acc["care"]["clinicianId"] == d["id"]
    # A customer cannot swap the clinician by writing clinicianId
    cust = ok(client.get(f"/api/v1/bookings/{b['id']}", headers=as_("customer")))
    r = patch(client, as_("customer"), cust, {"care": {**cust["care"], "clinicianId": d2["id"]}})
    assert ok(client.get(f"/api/v1/bookings/{b['id']}", headers=as_("ops")))["care"]["clinicianId"] == d["id"]

    # Moving the visit onto a time the same doctor already has is refused (proposal and acceptance both check).
    other_slot = listed["slots"][day][4]
    ok(_book(client, as_, d["id"], day, other_slot))
    rs = f"/api/v1/bookings/{b['id']}/reschedule"
    r = client.post(rs, json={"visitSlot": other_slot, "visitDate": day}, headers=h)
    assert r.status_code == 409 and r.json()["detail"]["code"] == "SLOT_TAKEN"
    free_slot = listed["slots"][day][5]
    ok(client.post(rs, json={"visitSlot": free_slot, "visitDate": day}, headers=h))
    ok(_book(client, as_, d["id"], day, free_slot))   # someone books that time before the customer answers
    r = client.post(f"{rs}/answer", json={"accept": True}, headers=as_("customer"))
    assert r.status_code == 409 and r.json()["detail"]["code"] == "SLOT_TAKEN"


def test_provider_payouts(client, as_, db):
    # A completed visit with a fee (Ambulance First's own clinicians are paid per visit too)
    later = (datetime.now(UTC) + timedelta(days=4)).date().isoformat()
    b = ok(client.post("/api/v1/bookings", json={"booking": {
        "serviceType": "HOME_CARE", "requestedTier": "UNSURE", "priority": "MEDIUM", "isUrgent": False,
        "patient": {"name": "Meena", "age": 70, "gender": "Female"},
        "pickup": {"address": "House 5, Road 2", "city": "Hyderabad"},
        "care": {"category": "HOME_SERVICE", "serviceName": "Nursing visit", "routing": "PROVIDER_POOL",
                 "providerGroup": "nurse", "providerResponse": "PENDING", "visitDate": later, "visitSlot": "11:00 AM",
                 "fee": 1000}}}, headers=as_("customer")))
    offer = ok(client.get(f"/api/v1/bookings/{b['id']}", headers=as_("nurse")))
    b = ok(patch(client, as_("nurse"), offer, {"status": "CARE_SCHEDULED", "care": {"providerResponse": "ACCEPTED"}}))
    for st in ("CARE_VISIT_IN_PROGRESS", "CARE_COMPLETED"):
        b = ok(patch(client, as_("nurse"), b, {"status": st}))
    over = ok(client.get("/api/v1/admin/payouts", headers=as_("admin")))
    row = next((e for e in over["earnings"] if e["bookingId"] == b["id"]), None)  # every provider is paid per visit
    # Partner visits keep a 10% platform share; Ambulance First's own staff keep the full fare.
    share = 0 if row.get("houseProvider") else 100
    assert row["fee"] == 1000 and row["platformShare"] == share and row["providerShare"] == 1000 - share
    assert row["status"] == "DUE"
    body = {"providerId": row["providerId"], "bookingIds": [b["id"]], "method": "bank_transfer", "reference": "UTR123456"}
    assert client.post("/api/v1/admin/payouts", json=body, headers=as_("ops")).status_code == 403
    po = ok(client.post("/api/v1/admin/payouts", json=body, headers=as_("admin")))
    assert po["amount"] == 1000 - share and po["id"].startswith("PO-")
    assert client.post("/api/v1/admin/payouts", json=body, headers=as_("admin")).status_code == 409
    mine = ok(client.get("/api/v1/providers/me/payouts", headers=as_("nurse")))
    assert any(e["bookingId"] == b["id"] and e["status"] == "PAID" for e in mine["earnings"])
    assert mine["payouts"] and mine["payouts"][0]["reference"] == "UTR123456"
