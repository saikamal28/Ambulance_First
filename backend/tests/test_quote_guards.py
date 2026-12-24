"""Quote safety: no ₹0 quotes, a customer's answer is final for that version, redacted values are never stored."""
from tests.test_booking_flow import TRANSPORT, ok, patch, quote_for


def test_zero_quote_refused_and_answer_is_final(client, as_):
    b = ok(client.post("/api/v1/bookings", json={"booking": TRANSPORT}, headers=as_("customer")))
    b = ok(patch(client, as_("ops"), b, {"status": "READY_FOR_QUOTE"}))
    zero = quote_for() | {"baseFare": 0, "distanceFare": 0, "equipmentFare": 0, "subtotal": 0, "taxAmount": 0, "total": 0}
    r = patch(client, as_("ops"), b, {"status": "QUOTE_SENT", "quote": zero})
    assert r.status_code == 422 and r.json()["detail"]["code"] == "QUOTE_AMOUNT_MISSING"

    b = ok(patch(client, as_("ops"), b, {"status": "QUOTE_SENT", "confirmedTier": "ALS", "quote": quote_for()}))
    b = ok(patch(client, as_("customer"), b, {"status": "CUSTOMER_ACCEPTED",
                                               "quote": {"status": "ACCEPTED", "decision": "ACCEPTED"}}))
    assert b["quote"]["decision"] == "ACCEPTED"

    # Operations sees the acceptance ...
    seen = ok(client.get(f"/api/v1/bookings/{b['id']}", headers=as_("ops")))
    assert seen["status"] == "CUSTOMER_ACCEPTED" and seen["quote"]["status"] == "ACCEPTED"
    assert seen["patient"]["name"] == "Ramesh Kumar" and seen["destination"]["name"] == "Apollo Hospitals"
    # ... and cannot turn it back into a sent quote of the same version
    r = patch(client, as_("ops"), seen, {"quote": {"status": "SENT", "decision": None}})
    assert r.status_code in (403, 409)
    assert ok(client.get(f"/api/v1/bookings/{b['id']}", headers=as_("ops")))["quote"]["decision"] == "ACCEPTED"


def test_redacted_value_is_never_written(client, as_):
    b = ok(client.post("/api/v1/bookings", json={"booking": TRANSPORT}, headers=as_("customer")))
    r = patch(client, as_("ops"), b, {"patient": {"name": "(hidden)"}})
    assert r.status_code == 422 and r.json()["detail"]["code"] == "REDACTED_VALUE"
    bad = TRANSPORT | {"patient": TRANSPORT["patient"] | {"name": "(hidden)"}}
    assert client.post("/api/v1/bookings", json={"booking": bad}, headers=as_("customer")).status_code == 422
