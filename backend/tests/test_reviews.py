from datetime import UTC, datetime

from .test_booking_flow import TRANSPORT, ok, patch, quote_for


def completed_trip(client, as_, driver="driver3", code="AF-DRV-108", vehicle="VEH-108"):
    # Free the driver if an earlier test left them on a booking
    for live in ok(client.get("/api/v1/bookings", headers=as_(driver)))["bookings"]:
        full = ok(client.get(f"/api/v1/bookings/{live['id']}", headers=as_("ops")))
        if full["status"] in ("COMPLETED", "CANCELLED"):
            continue
        ok(patch(client, as_("ops"), full, {"status": "CANCELLED", "cancellationReason": "test cleanup"}))
    b = ok(client.post("/api/v1/bookings", json={"booking": TRANSPORT}, headers=as_("customer")))
    b = ok(patch(client, as_("ops"), b, {"status": "QUOTE_SENT", "quote": quote_for()}))
    b = ok(patch(client, as_("customer"), b, {"status": "CUSTOMER_ACCEPTED",
                                              "quote": {"status": "ACCEPTED", "decision": "ACCEPTED"}}))
    alloc = {"vehicleId": vehicle, "vehicleNumber": "DEMO", "tier": "ALS", "driverId": code, "driverName": "x",
             "allocatedAt": datetime.now(UTC).isoformat(), "allocatedBy": "x"}
    b = ok(patch(client, as_("supervisor"), b, {"status": "ALLOCATED", "allocation": alloc}))
    d = ok(client.get(f"/api/v1/bookings/{b['id']}", headers=as_(driver)))
    d = ok(patch(client, as_(driver), d, {"status": "DRIVER_ASSIGNED", "allocation": {"driverResponse": "ACCEPTED"},
                                          "trip": {"stage": "DISPATCHED"}}))
    for status, stage in [("EN_ROUTE_PICKUP", "EN_ROUTE_PICKUP"), ("PATIENT_ON_BOARD", "PATIENT_ON_BOARD"),
                          ("ARRIVED_DESTINATION", "ARRIVED_DESTINATION"), ("COMPLETED", "HANDOVER_COMPLETE")]:
        d = ok(patch(client, as_(driver), d, {"status": status, "trip": {"stage": stage}}))
    return d


def test_customer_rates_driver_and_driver_sees_it(client, as_, db):
    before = ok(client.get("/api/v1/drivers/me/reviews", headers=as_("driver3")))["summary"]
    d = completed_trip(client, as_)
    url = f"/api/v1/bookings/{d['id']}/review"

    # Only the booking's customer can rate; bad input is refused
    assert client.post(url, json={"rating": 5}, headers=as_("driver3")).status_code == 403
    assert client.post(url, json={"rating": 6}, headers=as_("customer")).status_code == 422
    assert client.post(url, json={"rating": 4, "tags": ["FAST"]}, headers=as_("customer")).status_code == 422

    r = client.post(url, json={"rating": 4, "tags": ["ON_TIME", "CARING_CREW", "ON_TIME"],
                               "comment": "  Calm and quick, thank you.  "}, headers=as_("customer"))
    assert r.status_code == 201, r.text
    b = r.json()
    assert b["review"]["rating"] == 4 and b["review"]["tags"] == ["ON_TIME", "CARING_CREW"]
    assert b["review"]["comment"] == "Calm and quick, thank you."
    assert b["events"][-1]["type"] == "TRIP_REVIEWED"

    # Once only
    again = client.post(url, json={"rating": 1}, headers=as_("customer"))
    assert again.status_code == 409 and again.json()["detail"]["code"] == "REVIEW_EXISTS"
    # A PATCH cannot change it (server-owned fields are ignored)
    b = ok(client.get(f"/api/v1/bookings/{d['id']}", headers=as_("customer")))
    p = patch(client, as_("customer"), b, {"review": {"rating": 5, "createdAt": "x"}})
    assert p.status_code in (200, 403)
    assert ok(client.get(f"/api/v1/bookings/{d['id']}", headers=as_("customer")))["review"]["rating"] == 4

    mine = ok(client.get("/api/v1/drivers/me/reviews", headers=as_("driver3")))
    assert mine["driverId"] == "AF-DRV-108"
    s = mine["summary"]
    assert s["ratingCount"] == before["ratingCount"] + 1
    assert s["distribution"]["4"] == before["distribution"]["4"] + 1
    assert s["completedTrips"] == before["completedTrips"] + 1
    # The customer sees the same count next to the driver's name
    assert ok(client.get("/api/v1/drivers/me", headers=as_("driver3")))["completedTrips"] \
        == ok(client.get(f"/api/v1/bookings/{d['id']}", headers=as_("customer")))["allocation"]["driverCompletedTrips"] > 0
    top = mine["reviews"][0]
    assert top["rating"] == 4 and top["bookingReference"] == d["reference"]
    assert "customerName" not in top  # anonymous to the driver

    # Another driver does not see it
    other = ok(client.get("/api/v1/drivers/me/reviews", headers=as_("driver2")))["reviews"]
    assert all(x["bookingId"] != d["id"] for x in other)

    # Ops sees who wrote it, and can hide it from the driver and the average
    staff = ok(client.get("/api/v1/drivers/AF-DRV-108/reviews", headers=as_("ops")))
    rv = next(x for x in staff["reviews"] if x["bookingId"] == d["id"])
    assert rv["customerName"] == "Ashok Kumar"
    assert client.get("/api/v1/drivers/AF-DRV-108/reviews", headers=as_("customer")).status_code == 403
    h = client.put(f"/api/v1/reviews/{rv['id']}/hidden", json={"hidden": True, "reason": "Personal remark"},
                   headers=as_("ops"))
    assert h.status_code == 200, h.text
    mine = ok(client.get("/api/v1/drivers/me/reviews", headers=as_("driver3")))
    assert mine["summary"]["ratingCount"] == before["ratingCount"]
    assert all(x["bookingId"] != d["id"] for x in mine["reviews"])
    assert ok(client.get(f"/api/v1/bookings/{d['id']}", headers=as_("customer")))["review"]["hidden"] is True
    assert db(f"SELECT t.review_hidden FROM af_trips t JOIN af_bookings b ON b.id = t.booking_id WHERE b.request_id = '{d['id']}'") == ["t"]


def test_cannot_rate_before_the_trip_is_completed(client, as_):
    b = ok(client.post("/api/v1/bookings", json={"booking": TRANSPORT}, headers=as_("customer")))
    r = client.post(f"/api/v1/bookings/{b['id']}/review", json={"rating": 5}, headers=as_("customer"))
    assert r.status_code == 409 and r.json()["detail"]["code"] == "TRIP_NOT_COMPLETED"
