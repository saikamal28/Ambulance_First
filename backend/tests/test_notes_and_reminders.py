"""A quote reminder reaches the customer, and a gate or landmark note reaches the driver."""
from datetime import UTC, datetime

from tests.test_booking_flow import TRANSPORT, ok, patch, quote_for


def inbox(client, headers, booking_id):
    out = ok(client.get("/api/v1/notifications", headers=headers))
    items = out["notifications"] if isinstance(out, dict) else out
    return [n["type"] for n in items if n.get("bookingId") == booking_id]


def test_quote_reminder_notifies_the_customer(client, as_):
    b = ok(client.post("/api/v1/bookings", json={"booking": TRANSPORT}, headers=as_("customer")))
    b = ok(patch(client, as_("ops"), b, {"status": "READY_FOR_QUOTE"}))
    b = ok(patch(client, as_("ops"), b, {"status": "QUOTE_SENT", "confirmedTier": "ALS", "quote": quote_for()}))
    after = ok(patch(client, as_("ops"), b, {}, {"type": "QUOTE_REMINDER", "note": "Reminder for quote v1"}))
    assert after["status"] == "QUOTE_SENT"
    assert "QUOTE_REMINDER" in inbox(client, as_("customer"), b["id"])


def test_customer_note_reaches_the_driver_and_only_the_landmark_can_change(client, as_, db):
    db("UPDATE af_trip_assignments SET released_at = now() WHERE released_at IS NULL")  # left by other tests
    b = ok(client.post("/api/v1/bookings", json={"booking": TRANSPORT}, headers=as_("customer")))
    b = ok(patch(client, as_("ops"), b, {"status": "READY_FOR_QUOTE"}))
    b = ok(patch(client, as_("ops"), b, {"status": "QUOTE_SENT", "confirmedTier": "ALS", "quote": quote_for()}))
    b = ok(patch(client, as_("customer"), b, {"status": "CUSTOMER_ACCEPTED",
                                               "quote": {"status": "ACCEPTED", "decision": "ACCEPTED"}}))
    b = ok(patch(client, as_("ops"), b, {"status": "ALLOCATED", "allocation": {
        "vehicleId": "VEH-108", "vehicleNumber": "DEMO-108", "tier": "ALS", "driverId": "AF-DRV-108",
        "driverName": "Arjun Rao", "allocatedAt": datetime.now(UTC).isoformat()}}))
    mine = ok(client.get(f"/api/v1/bookings/{b['id']}", headers=as_("customer")))
    saved = ok(patch(client, as_("customer"), mine, {"pickup": {"landmark": "Gate 2, blue door"}},
                     {"type": "PICKUP_NOTE", "note": "Gate 2, blue door"}))
    assert saved["pickup"]["landmark"] == "Gate 2, blue door"
    assert saved["pickup"]["lat"] == TRANSPORT["pickup"]["lat"]
    seen = ok(client.get(f"/api/v1/bookings/{b['id']}", headers=as_("driver3")))
    assert seen["pickup"]["landmark"] == "Gate 2, blue door"
    assert "PICKUP_NOTE" in inbox(client, as_("driver3"), b["id"])
    # The address itself stays with Operations once the trip is allocated.
    assert patch(client, as_("customer"), saved, {"pickup": {"address": "Somewhere else"}}).status_code == 403
    # Close the trip so the driver is free for the other tests.
    now = ok(client.get(f"/api/v1/bookings/{b['id']}", headers=as_("ops")))
    ok(patch(client, as_("ops"), now, {"status": "CANCELLED", "cancellationReason": "Test finished"}))
