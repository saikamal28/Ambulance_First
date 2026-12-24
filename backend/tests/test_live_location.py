"""Live driver GPS: Redis (when AF_TEST_REDIS is set) or PostgreSQL only."""
import os

import pytest

from tests.test_booking_flow import ok

REDIS = bool(os.environ.get("AF_TEST_REDIS"))


def fix(client, as_, who, lat, lng):
    r = client.post("/api/v1/drivers/me/location", json={"lat": lat, "lng": lng, "speedKmh": 20}, headers=as_(who))
    assert r.status_code == 202, r.text


def test_nearest_ambulance(client, as_):
    fix(client, as_, "driver3", 17.5000, 78.5000)
    out = ok(client.get("/api/v1/fleet/nearest?lat=17.501&lng=78.501&radiusKm=5&availableOnly=false",
                        headers=as_("ops")))
    assert out["source"] == ("redis" if REDIS else "postgres")
    assert out["drivers"][0]["driverId"] == "AF-DRV-108" and out["drivers"][0]["distanceKm"] < 1
    far = ok(client.get("/api/v1/fleet/nearest?lat=12.97&lng=77.59&radiusKm=5&availableOnly=false",
                        headers=as_("ops")))
    assert all(d["driverId"] != "AF-DRV-108" for d in far["drivers"])
    assert client.get("/api/v1/fleet/nearest?lat=17.5&lng=78.5", headers=as_("customer")).status_code == 403


def test_postgres_write_is_throttled_with_redis(client, as_, db):
    fix(client, as_, "driver3", 17.5100, 78.5100)
    fix(client, as_, "driver3", 17.5200, 78.5200)
    stored = db("SELECT last_latitude FROM af_drivers WHERE driver_code = 'AF-DRV-108'")[0]
    locs = ok(client.get("/api/v1/fleet/locations", headers=as_("ops")))["locations"]
    me = next(x for x in locs if x["driverId"] == "AF-DRV-108")
    assert me["lat"] == 17.52                 # the map always shows the newest fix
    if REDIS:
        assert float(stored) != 17.52 and me["live"] is True   # PostgreSQL got the earlier one only
    else:
        assert float(stored) == 17.52 and me["live"] is False


@pytest.mark.skipif(not REDIS, reason="needs AF_TEST_REDIS")
def test_live_fix_reaches_websocket_over_redis(client, as_, tokens):
    with client.websocket_connect(f"/api/v1/realtime?token={tokens['supervisor']['accessToken']}") as ws:
        assert ws.receive_json()["type"] == "hello"
        fix(client, as_, "driver3", 17.5300, 78.5300)
        msg = ws.receive_json()
        assert msg["type"] == "location" and msg["driverId"] == "AF-DRV-108" and msg["lat"] == 17.53


def test_square_and_rhombus_search_areas(client, as_):
    # 4.45 km north and 4.25 km east of the pickup: inside a 5 km square, outside a 5 km rhombus and circle
    fix(client, as_, "driver3", 17.5400, 78.5400)
    q = "/api/v1/fleet/nearest?lat=17.5&lng=78.5&radiusKm=5&availableOnly=false&shape="
    ids = lambda shape: [d["driverId"] for d in ok(client.get(q + shape, headers=as_("ops")))["drivers"]]  # noqa: E731
    assert "AF-DRV-108" in ids("square")
    assert "AF-DRV-108" not in ids("rhombus")
    assert "AF-DRV-108" not in ids("circle")
    fix(client, as_, "driver3", 17.5010, 78.5010)
    assert "AF-DRV-108" in ids("rhombus")


def test_location_off_on_duty_alerts_operations(client, as_, db):
    before = db("SELECT availability_status FROM af_drivers WHERE driver_code = 'AF-DRV-108'")[0]
    db("UPDATE af_drivers SET availability_status = 'available' WHERE driver_code = 'AF-DRV-108'")
    try:
        _location_off_flow(client, as_, db)
    finally:
        db(f"UPDATE af_drivers SET availability_status = '{before}' WHERE driver_code = 'AF-DRV-108'")


def _location_off_flow(client, as_, db):
    r = client.put("/api/v1/drivers/me/availability", json={"status": "unavailable", "reason": "LOCATION_OFF"},
                   headers=as_("driver3"))
    assert r.status_code == 200 and r.json()["alerted"] is True
    note = ok(client.get("/api/v1/notifications", headers=as_("ops")))["notifications"][0]
    assert note["type"] == "DRIVER_ALERT" and "location off" in note["title"]
    assert db("SELECT availability_status FROM af_drivers WHERE driver_code = 'AF-DRV-108'") == ["unavailable"]
    r = client.put("/api/v1/drivers/me/availability", json={"status": "available", "reason": "LOCATION_ON"},
                   headers=as_("driver3"))
    assert r.status_code == 200 and r.json()["alerted"] is False
    # going off duty alerts Operations only when a booking is allocated to the driver
    allocated = db("""SELECT count(*) FROM af_trip_assignments ta JOIN af_drivers d ON d.id = ta.driver_id
                      JOIN af_bookings b ON b.id = ta.booking_id JOIN af_service_requests sr ON sr.id = b.request_id
                      WHERE d.driver_code = 'AF-DRV-108' AND ta.assignment_status IN ('assigned', 'accepted')
                        AND COALESCE(sr.workflow_status, '') NOT IN ('COMPLETED', 'CANCELLED')""")[0] != "0"
    r = client.put("/api/v1/drivers/me/availability", json={"status": "offline", "reason": "DUTY_OFF"},
                   headers=as_("driver3"))
    assert r.status_code == 200 and r.json()["alerted"] is allocated
