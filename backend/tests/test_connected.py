"""Migration 002 features: driver SOS, vehicle checks, medicine audits, verification uploads, payments,
provider reschedule / cancel / team and push-token registration."""
import hashlib
import hmac
import json
import secrets
from datetime import UTC, datetime, timedelta
from zoneinfo import ZoneInfo

from .conftest import login
from .test_booking_flow import ok, patch
from .test_reviews import completed_trip

PDF = b"%PDF-1.4\n1 0 obj << >> endobj\ntrailer << >>\n%%EOF\n"


def notes(client, headers) -> list[dict]:
    return ok(client.get("/api/v1/notifications", headers=headers))["notifications"]


def test_driver_sos_reaches_operations_and_back(client, as_):
    r = ok(client.post("/api/v1/drivers/me/sos", json={"lat": 17.41, "lng": 78.44, "note": "Crowd blocking the road"},
                       headers=as_("driver2")))
    assert r["status"] == "OPEN" and r["driverId"] == "AF-DRV-072" and r["vehicleId"] == "VEH-072"
    assert ok(client.get("/api/v1/drivers/me/sos", headers=as_("driver2")))["sos"]["id"] == r["id"]
    assert any(n["type"] == "DRIVER_SOS" for n in notes(client, as_("supervisor")))
    assert client.get("/api/v1/sos", headers=as_("customer")).status_code == 403
    assert any(a["id"] == r["id"] for a in ok(client.get("/api/v1/sos?open_only=true", headers=as_("ops")))["alerts"])

    assert client.put(f"/api/v1/sos/{r['id']}", json={"status": "ACKNOWLEDGED"}, headers=as_("driver2")).status_code == 403
    ack = ok(client.put(f"/api/v1/sos/{r['id']}", json={"status": "ACKNOWLEDGED", "note": "Calling you now"},
                        headers=as_("ops")))
    assert ack["status"] == "ACKNOWLEDGED"
    assert any(n["type"].startswith("SOS_") for n in notes(client, as_("driver2")))
    ok(client.put(f"/api/v1/sos/{r['id']}", json={"status": "RESOLVED"}, headers=as_("supervisor")))
    assert ok(client.get("/api/v1/drivers/me/sos", headers=as_("driver2")))["sos"] is None
    assert all(a["id"] != r["id"] for a in ok(client.get("/api/v1/sos?open_only=true", headers=as_("ops")))["alerts"])


def test_vehicle_check_and_medicine_audit(client, as_):
    items = [{"id": "o2", "label": "Oxygen cylinder", "category": "Respiratory", "status": "OK"},
             {"id": "aed", "label": "AED pads", "category": "Cardiac", "status": "EXPIRED", "note": "Expired Nov"}]
    vc = ok(client.post("/api/v1/drivers/me/vehicle-checks", json={"items": items}, headers=as_("driver")))
    assert vc["issueCount"] == 1 and vc["vehicleId"] == "VEH-049"
    recs = ok(client.get("/api/v1/ops/records?kind=VEHICLE_CHECK", headers=as_("ops")))["records"]
    assert any(x["id"] == vc["id"] for x in recs)
    assert any(n["type"] == "VEHICLE_CHECK_ISSUES" for n in notes(client, as_("ops")))

    drugs = [{"candidateId": "adrenaline", "name": "Adrenaline 1 mg", "group": "baseline", "result": "present",
              "batch": "B12", "expiry": "2027-06"},
             {"candidateId": "amiodarone", "name": "Amiodarone", "group": "baseline", "result": "absent"}]
    a1 = ok(client.post("/api/v1/drivers/me/medicine-audits", json={"items": drugs}, headers=as_("driver")))
    assert a1["status"] == "Submitted" and a1["ambulanceId"] == "VEH-049" and a1["baselineAbsentCount"] == 1
    a2 = ok(client.post("/api/v1/drivers/me/medicine-audits", json={"items": drugs[:1]}, headers=as_("driver")))
    assert a2["supersedesAuditId"] == a1["id"]
    audits = {x["id"]: x["data"] for x in ok(client.get("/api/v1/ops/records?kind=MEDICINE_AUDIT",
                                                        headers=as_("admin")))["records"]}
    assert audits[a1["id"]]["status"] == "Superseded" and audits[a2["id"]]["status"] == "Submitted"
    mine = ok(client.get("/api/v1/drivers/me/reports", headers=as_("driver")))
    assert mine["vehicleCheck"]["id"] == vc["id"] and mine["medicineAudit"]["id"] == a2["id"]


def test_verification_upload_by_link(client, as_, db):
    token = "tok_" + secrets.token_hex(12)
    app_id = "VAPP-TEST-" + secrets.token_hex(3)
    expiry = (datetime.now(UTC) + timedelta(days=7)).strftime("%d %b %Y")
    app = {"id": app_id, "subjectType": "Driver", "subjectId": "AF-DRV-049", "subjectName": "Liam Scott",
           "status": "DRAFT", "link": {"token": token, "expiryTime": expiry, "status": "Sent", "recipientName": "Liam"},
           "documents": [{"id": "dl", "label": "Driving licence", "category": "Identity", "rule": "Required",
                          "status": "Not uploaded", "versions": []},
                         {"id": "photo", "label": "Photo", "category": "Identity", "rule": "Optional",
                          "status": "Not uploaded", "versions": []}]}
    ok(client.post("/api/v1/ops/records", json={"records": [{"kind": "VERIFICATION_APPLICATION", "id": app_id,
                                                             "data": app}]}, headers=as_("admin")))
    assert client.get("/api/v1/public/verification/tok_doesnotexist").status_code == 404
    view = ok(client.get(f"/api/v1/public/verification/{token}"))
    assert [d["id"] for d in view["documents"]] == ["dl", "photo"] and "subjectId" not in view

    # Submitting without the required document is refused
    assert client.post(f"/api/v1/public/verification/{token}/submit").status_code in (409, 422)
    # Only real documents are accepted
    bad = client.post(f"/api/v1/public/verification/{token}/documents", data={"documentId": "dl"},
                      files={"file": ("x.pdf", b"MZ\x90\x00 not a pdf", "application/pdf")})
    assert bad.status_code in (415, 422)
    up = client.post(f"/api/v1/public/verification/{token}/documents",
                     data={"documentId": "dl", "documentNumber": "TS0920200012345", "expiryDate": "2031-01-01"},
                     files={"file": ("licence.pdf", PDF, "application/pdf")})
    assert up.status_code == 201, up.text
    assert db("SELECT count(*) FROM af_documents WHERE verification_ref = '%s'" % app_id) == ["1"]
    ok(client.post(f"/api/v1/public/verification/{token}/submit"))

    saved = next(x["data"] for x in ok(client.get("/api/v1/ops/records?kind=VERIFICATION_APPLICATION",
                                                  headers=as_("admin")))["records"] if x["id"] == app_id)
    assert saved["status"] == "SUBMITTED"
    file_url = saved["documents"][0]["versions"][-1]["fileUrl"]
    assert client.get(file_url).status_code == 401
    assert client.get(file_url, headers=as_("customer")).status_code == 403
    f = client.get(file_url, headers=as_("admin"))
    assert f.status_code == 200 and f.content == PDF and f.headers["cache-control"] == "no-store"


def test_payments_offline_and_webhook(client, as_, db):
    d = completed_trip(client, as_, driver="driver2", code="AF-DRV-072", vehicle="VEH-072")
    url = f"/api/v1/bookings/{d['id']}/payments"
    p = ok(client.get(url, headers=as_("customer")))
    assert p["total"] == 2625 and p["paid"] == 0 and p["due"] == 2625 and p["onlineAvailable"] is False
    assert client.get(url, headers=as_("driver3")).status_code == 404
    # Online payment is off until the Razorpay keys are set
    link = client.post(f"/api/v1/bookings/{d['id']}/payment-link", headers=as_("customer"))
    assert link.status_code == 503 and link.json()["detail"]["code"] == "PAYMENTS_NOT_CONFIGURED"

    assert client.post(url, json={"amount": 1000, "method": "cash"}, headers=as_("customer")).status_code == 403
    p = ok(client.post(url, json={"amount": 1000, "method": "cash", "notes": "Collected by crew"}, headers=as_("ops")))
    assert p["paid"] == 1000 and p["due"] == 1625
    assert db(f"""SELECT invoice_status FROM af_invoices i JOIN af_bookings b ON b.id = i.booking_id
                  WHERE b.request_id = '{d['id']}'""") == ["partially_paid"]

    # A Razorpay link paid for the rest (the link row is what create_payment_link would have stored)
    link_id = "plink_" + secrets.token_hex(6)
    db(f"""INSERT INTO af_payments (booking_id, payment_reference, gateway_provider, gateway_order_id, amount, payment_status)
           SELECT id, 'PAY-TEST-{link_id}', 'razorpay', '{link_id}', 1625, 'pending' FROM af_bookings
           WHERE request_id = '{d['id']}' RETURNING id""")
    body = json.dumps({"event": "payment_link.paid", "payload": {
        "payment_link": {"entity": {"id": link_id, "status": "paid"}},
        "payment": {"entity": {"id": "pay_" + secrets.token_hex(6), "method": "upi"}}}}).encode()
    hook = "/api/v1/payments/razorpay/webhook"
    assert client.post(hook, content=body, headers={"X-Razorpay-Signature": "forged"}).status_code == 400
    sig = hmac.new(b"whsec_test_only", body, hashlib.sha256).hexdigest()
    for _ in range(2):  # Razorpay may deliver twice
        assert client.post(hook, content=body, headers={"X-Razorpay-Signature": sig}).status_code == 200
    p = ok(client.get(url, headers=as_("customer")))
    assert p["paid"] == 2625 and p["due"] == 0
    assert db(f"""SELECT invoice_status FROM af_invoices i JOIN af_bookings b ON b.id = i.booking_id
                  WHERE b.request_id = '{d['id']}'""") == ["paid"]
    events = ok(client.get(f"/api/v1/bookings/{d['id']}", headers=as_("customer")))["events"]
    assert sum(e["type"] == "PAYMENT_CONFIRMED" for e in events) == 2
    listed = ok(client.get("/api/v1/admin/payments", headers=as_("admin")))["payments"]
    assert {x["gateway"] for x in listed if x["bookingId"] == d["id"]} == {"offline", "razorpay"}


def _doctor_visit(client, as_, visit_date: str, slot: str) -> dict:
    care = {"serviceType": "HOME_CARE", "requestedTier": "UNSURE", "priority": "MEDIUM", "isUrgent": False,
            "patient": {"name": "Meena Rao", "age": 70, "gender": "Female"},
            "pickup": {"address": "House 5, Road 2", "city": "Hyderabad", "landmark": "Madhapur"},
            "care": {"category": "HOME_SERVICE", "serviceName": "Doctor home visit", "routing": "PROVIDER_POOL",
                     "providerGroup": "doctor", "providerResponse": "PENDING", "visitDate": visit_date, "visitSlot": slot}}
    b = ok(client.post("/api/v1/bookings", json={"booking": care}, headers=as_("customer")))
    offer = ok(client.get(f"/api/v1/bookings/{b['id']}", headers=as_("doctor")))
    return ok(patch(client, as_("doctor"), offer, {"status": "CARE_SCHEDULED", "care": {"providerResponse": "ACCEPTED"}}))


def test_provider_reschedule_cancel_and_team(client, as_, db):
    later = (datetime.now(ZoneInfo("Asia/Kolkata")) + timedelta(days=3)).date().isoformat()
    b = _doctor_visit(client, as_, later, "10:00 AM – 11:00 AM IST")
    rs = f"/api/v1/bookings/{b['id']}/reschedule"
    assert client.post(rs, json={"visitSlot": "02:00 PM – 03:00 PM IST"}, headers=as_("nurse")).status_code == 403
    assert client.post(f"{rs}/answer", json={"accept": True}, headers=as_("customer")).status_code == 409
    ok(client.post(rs, json={"visitSlot": "02:00 PM – 03:00 PM IST", "visitDate": later, "reason": "Clinic overran"},
                   headers=as_("doctor")))
    assert ok(client.get(rs, headers=as_("customer")))["proposal"]["visitSlot"] == "02:00 PM – 03:00 PM IST"
    assert any(n["type"] == "CARE_RESCHEDULE_PROPOSED" for n in notes(client, as_("customer")))
    ok(client.post(f"{rs}/answer", json={"accept": True}, headers=as_("customer")))
    cust = ok(client.get(f"/api/v1/bookings/{b['id']}", headers=as_("customer")))
    assert cust["care"]["visitSlot"] == "02:00 PM – 03:00 PM IST" and cust["status"] == "CARE_SCHEDULED"
    assert ok(client.get(rs, headers=as_("customer")))["proposal"] is None

    cancel = f"/api/v1/bookings/{b['id']}/provider-cancel"
    assert client.post(cancel, json={"reason": "Unwell"}, headers=as_("nurse")).status_code == 403
    r = ok(client.post(cancel, json={"reason": "Unwell"}, headers=as_("doctor")))
    assert r["status"] == "CARE_EXCEPTION"
    exc = ok(client.get(f"/api/v1/ops/records?kind=EXCEPTION&booking={b['id']}", headers=as_("ops")))["records"]
    assert any(x["data"]["category"] == "PROVIDER_CANCELLATION" for x in exc)
    assert db(f"SELECT provider_response FROM af_care_requests WHERE request_id = '{b['id']}'") == ["DECLINED"]

    # Inside two hours the doctor has to call Operations
    now = datetime.now(ZoneInfo("Asia/Kolkata")) + timedelta(minutes=60)
    soon = _doctor_visit(client, as_, now.date().isoformat(), now.strftime("%I:%M %p") + " – later")
    late = client.post(f"/api/v1/bookings/{soon['id']}/provider-cancel", json={"reason": "Unwell"}, headers=as_("doctor"))
    assert late.status_code == 409 and late.json()["detail"]["code"] == "TOO_LATE_TO_CANCEL"

    team = ok(client.get("/api/v1/providers/me/team", headers=as_("doctor")))
    assert any(m["email"] == "provider@ambulancefirst.com" for m in team["members"])
    assert client.get("/api/v1/providers/me/team", headers=as_("customer")).status_code == 403


def test_push_token_follows_the_session(client, db):
    s = login(client, "lab@ambulancefirst.com", "Provider@123", "mobile")
    h = {"Authorization": f"Bearer {s['accessToken']}"}
    tok = "fcm-" + secrets.token_hex(16)
    r = client.put("/api/v1/auth/push-token", json={"refreshToken": s["refreshToken"], "pushToken": tok}, headers=h)
    assert r.status_code == 204, r.text
    assert client.put("/api/v1/auth/push-token", json={"refreshToken": "nope", "pushToken": tok},
                      headers=h).status_code == 404
    # Refreshing the session keeps the phone's token on the new session
    s2 = ok(client.post("/api/v1/auth/refresh", json={"refreshToken": s["refreshToken"]}))
    assert db(f"SELECT count(*) FROM af_refresh_tokens WHERE push_token = '{tok}' AND revoked_at IS NULL") == ["1"]
    # null stops pushes
    client.put("/api/v1/auth/push-token", json={"refreshToken": s2["refreshToken"], "pushToken": None},
               headers={"Authorization": f"Bearer {s2['accessToken']}"})
    assert db(f"SELECT count(*) FROM af_refresh_tokens WHERE push_token = '{tok}' AND revoked_at IS NULL") == ["0"]
