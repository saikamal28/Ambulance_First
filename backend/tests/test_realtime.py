from tests.test_booking_flow import TRANSPORT, ok, patch


def test_customer_gets_live_update_and_other_customers_do_not(client, as_, tokens):
    b = ok(client.post("/api/v1/bookings", json={"booking": TRANSPORT}, headers=as_("customer")))
    with client.websocket_connect(f"/api/v1/realtime?token={tokens['customer']['accessToken']}") as cust_ws, \
         client.websocket_connect(f"/api/v1/realtime?token={tokens['nurse']['accessToken']}") as nurse_ws:
        assert cust_ws.receive_json()["type"] == "hello"
        assert nurse_ws.receive_json()["type"] == "hello"
        ok(patch(client, as_("ops"), b, {"status": "VERIFICATION_PENDING"}))
        msg = cust_ws.receive_json()
        assert msg["type"] == "booking.changed" and msg["booking"]["id"] == b["id"]
        assert msg["booking"]["status"] == "VERIFICATION_PENDING"
        nurse_ws.send_json({"type": "ping"})
        assert nurse_ws.receive_json() == {"type": "pong"}  # nothing about a transport booking reached the nurse


def test_ops_get_driver_location(client, as_, tokens):
    with client.websocket_connect(f"/api/v1/realtime?token={tokens['ops']['accessToken']}") as ws:
        assert ws.receive_json()["type"] == "hello"
        r = client.post("/api/v1/drivers/me/location", json={"lat": 17.44, "lng": 78.38, "source": "DEVICE"},
                        headers=as_("driver2"))
        assert r.status_code == 202
        msg = ws.receive_json()
        assert msg["type"] == "location" and msg["driverId"] == "AF-DRV-072" and msg["lat"] == 17.44
    locs = ok(client.get("/api/v1/fleet/locations", headers=as_("ops")))["locations"]
    assert any(x["driverId"] == "AF-DRV-072" for x in locs)
    assert client.get("/api/v1/fleet/locations", headers=as_("customer")).status_code == 403


def test_bad_token_is_closed(client):
    import pytest
    from starlette.websockets import WebSocketDisconnect
    with pytest.raises(WebSocketDisconnect) as e:
        with client.websocket_connect("/api/v1/realtime?token=nope") as ws:
            ws.receive_json()
    assert e.value.code == 4401


def test_customer_sees_the_ambulance_move_during_their_trip(client, as_, tokens):
    """The customer's live trip map: every driver fix of their active trip reaches their socket, with the booking id."""
    from datetime import UTC, datetime
    from tests.test_booking_flow import quote_for
    b = ok(client.post("/api/v1/bookings", json={"booking": TRANSPORT}, headers=as_("customer")))
    b = ok(patch(client, as_("ops"), b, {"status": "QUOTE_SENT", "quote": quote_for()}))
    b = ok(patch(client, as_("customer"), b, {"status": "CUSTOMER_ACCEPTED",
                                              "quote": {"status": "ACCEPTED", "decision": "ACCEPTED"}}))
    client.put("/api/v1/drivers/me/availability", json={"status": "available", "reason": "DUTY_ON"}, headers=as_("driver"))
    alloc = {"vehicleId": "VEH-049", "vehicleNumber": "DEMO-049", "tier": "ALS", "driverId": "AF-DRV-049",
             "driverName": "Liam Scott", "allocatedAt": datetime.now(UTC).isoformat(), "allocatedBy": "x"}
    b = ok(patch(client, as_("ops"), b, {"status": "ALLOCATED", "allocation": alloc}))
    d = next(x for x in ok(client.get("/api/v1/bookings", headers=as_("driver")))["bookings"] if x["id"] == b["id"])
    d = ok(patch(client, as_("driver"), d, {"status": "DRIVER_ASSIGNED", "allocation": {"driverResponse": "ACCEPTED"},
                                            "trip": {"stage": "DISPATCHED"}}))
    with client.websocket_connect(f"/api/v1/realtime?token={tokens['customer']['accessToken']}") as ws:
        assert ws.receive_json()["type"] == "hello"
        for lat in (17.4300, 17.4290):
            r = client.post("/api/v1/drivers/me/location",
                            json={"lat": lat, "lng": 78.44, "headingDegrees": 200, "speedKmh": 30},
                            headers=as_("driver"))
            assert r.status_code == 202
            msg = ws.receive_json()
            while msg["type"] != "location":
                msg = ws.receive_json()
            assert msg["bookingId"] == b["id"] and msg["lat"] == lat and msg["headingDegrees"] == 200
    # The booking itself carries the newest position for a map opened later
    seen = ok(client.get(f"/api/v1/bookings/{b['id']}", headers=as_("customer")))
    assert seen["trip"]["lastLocation"]["lat"] == 17.429
    # finish the trip so the driver is free for other tests
    for status, stage in [("EN_ROUTE_PICKUP", "EN_ROUTE_PICKUP"), ("PATIENT_ON_BOARD", "PATIENT_ON_BOARD"),
                          ("ARRIVED_DESTINATION", "ARRIVED_DESTINATION"), ("COMPLETED", "HANDOVER_COMPLETE")]:
        d = ok(patch(client, as_("driver"), d, {"status": status, "trip": {"stage": stage}}))


def test_route_line_for_the_live_map(client, monkeypatch):
    from app.config import get_settings
    from app.services import geo
    geo.clear_caches()
    monkeypatch.setattr(get_settings(), "geo_provider", "osm")

    async def fake_route(a, b, geometry=False):
        return 3.4, 9, ([list(a), [17.425, 78.43], list(b)] if geometry else None)
    monkeypatch.setattr(geo, "_route_osrm", fake_route)
    q = {"fromLat": 17.43, "fromLng": 78.44, "toLat": 17.4239, "toLng": 78.4335}
    plain = ok(client.get("/api/v1/geo/route", params=q))
    assert "points" not in plain
    line = ok(client.get("/api/v1/geo/route", params=q | {"geometry": "true"}))
    assert line["points"] == [[17.43, 78.44], [17.425, 78.43], [17.4239, 78.4335]] and line["durationMinutes"] == 9
    assert geo.decode_polyline("_p~iF~ps|U_ulLnnqC_mqNvxq`@") == [[38.5, -120.2], [40.7, -120.95], [43.252, -126.453]]
    geo.clear_caches()
