"""Pickup -> destination distance worked out by the server, and allocation refused without a ready driver."""
from datetime import UTC, datetime

import pytest

from app.config import get_settings
from app.services import geo

from .test_booking_flow import TRANSPORT, ok, patch, quote_for

# Hyderabad (Banjara Hills) -> Atmakur (Nellore district): a long out-of-city trip.
FAR = dict(TRANSPORT, destination={"name": "Atmakur", "address": "Atmakur, Nellore", "city": "Atmakur",
                                   "lat": 14.6186, "lng": 79.6214})


@pytest.fixture
def osm(monkeypatch):
    """Pretend the map provider is reachable: OSRM answers 262.4 km / 290 min, Nominatim knows Atmakur."""
    geo.clear_caches()
    monkeypatch.setattr(get_settings(), "geo_provider", "osm")

    async def fake_route(a, b, geometry=False):
        return 262.4, 290, ([list(a), [15.0, 79.0], list(b)] if geometry else None)

    async def fake_search(q, limit, cancelled=None):
        if q.lower().startswith("atmakur"):
            return [{"name": "Atmakur", "address": "Atmakur, Nellore, Andhra Pradesh", "city": "Atmakur",
                     "state": "Andhra Pradesh", "pincode": "524322", "lat": 14.6186, "lng": 79.6214}]
        return []

    monkeypatch.setattr(geo, "_route_osrm", fake_route)
    monkeypatch.setattr(geo, "_search_osm", fake_search)
    yield
    geo.clear_caches()


def test_distance_is_worked_out_when_the_booking_is_saved(client, as_, osm):
    b = ok(client.post("/api/v1/bookings", json={"booking": FAR}, headers=as_("customer")))
    assert b["route"]["distanceKm"] == 262.4 and b["route"]["durationMinutes"] == 290
    assert b["route"]["source"] == "OSRM"
    # Operations sees the same distance
    o = ok(client.get(f"/api/v1/bookings/{b['id']}", headers=as_("ops")))
    assert o["route"]["distanceKm"] == 262.4


def test_typed_destination_without_coordinates_is_located(client, as_, osm):
    typed = dict(TRANSPORT, destination={"address": "Atmakur", "city": ""})
    b = ok(client.post("/api/v1/bookings", json={"booking": typed}, headers=as_("customer")))
    assert b["destination"]["lat"] == pytest.approx(14.6186) and b["destination"]["city"] == "Atmakur"
    assert b["route"]["distanceKm"] == 262.4


def test_route_follows_a_changed_destination_and_cannot_be_typed(client, as_, osm):
    b = ok(client.post("/api/v1/bookings", json={"booking": TRANSPORT}, headers=as_("customer")))
    near = b["route"]["distanceKm"]
    b = ok(patch(client, as_("customer"), b, {"destination": FAR["destination"], "route": {"distanceKm": 1}}))
    assert b["route"]["distanceKm"] == 262.4 and near == 262.4  # the fake answers 262.4 for any pair
    b = ok(patch(client, as_("ops"), b, {"route": {"distanceKm": 1}}))
    assert b["route"]["distanceKm"] == 262.4


def test_straight_line_when_routing_is_off(client, as_):
    geo.clear_caches()
    b = ok(client.post("/api/v1/bookings", json={"booking": FAR}, headers=as_("customer")))
    assert b["route"]["source"] == "STRAIGHT_LINE"
    assert 400 < b["route"]["distanceKm"] < 480  # 1.3 x ~337 km straight line


def test_public_route_and_search_endpoints(client, osm):
    r = ok(client.get("/api/v1/geo/route", params={"fromLat": 17.4239, "fromLng": 78.4335,
                                                   "toLat": 14.6186, "toLng": 79.6214}))
    assert r == {"distanceKm": 262.4, "durationMinutes": 290, "source": "OSRM"}
    s = ok(client.get("/api/v1/geo/search", params={"q": "Atmakur"}))
    assert s["places"][0]["lat"] == 14.6186
    assert ok(client.get("/api/v1/geo/search", params={"q": "zz"}))["places"] == []


def _accepted(client, as_):
    b = ok(client.post("/api/v1/bookings", json={"booking": TRANSPORT}, headers=as_("customer")))
    b = ok(patch(client, as_("ops"), b, {"status": "QUOTE_SENT", "quote": quote_for()}))
    return ok(patch(client, as_("customer"), b, {"status": "CUSTOMER_ACCEPTED",
                                                 "quote": {"status": "ACCEPTED", "decision": "ACCEPTED"}}))


def test_allocation_needs_a_driver(client, as_):
    b = _accepted(client, as_)
    alloc = {"vehicleId": "VEH-108", "vehicleNumber": "DEMO-108", "tier": "ALS", "driverId": "",
             "driverName": "No driver assigned", "allocatedAt": datetime.now(UTC).isoformat(), "allocatedBy": "x"}
    r = patch(client, as_("supervisor"), b, {"status": "ALLOCATED", "allocation": alloc})
    assert r.status_code == 422 and r.json()["detail"]["code"] == "ALLOCATION_INCOMPLETE"
    r = patch(client, as_("supervisor"), b, {"status": "ALLOCATED"})
    assert r.status_code == 422 and r.json()["detail"]["code"] == "ALLOCATION_INCOMPLETE"
    again = ok(client.get(f"/api/v1/bookings/{b['id']}", headers=as_("ops")))
    assert again["status"] == "CUSTOMER_ACCEPTED" and "allocation" not in again


def test_allocation_refused_for_offline_driver_or_wrong_vehicle(client, as_, db):
    b = _accepted(client, as_)
    alloc = {"vehicleId": "VEH-108", "vehicleNumber": "DEMO-108", "tier": "ALS", "driverId": "AF-DRV-049",
             "driverName": "Liam Scott", "allocatedAt": datetime.now(UTC).isoformat(), "allocatedBy": "x"}
    r = patch(client, as_("supervisor"), b, {"status": "ALLOCATED", "allocation": alloc})
    assert r.status_code == 409 and r.json()["detail"]["code"] == "DRIVER_NOT_ON_VEHICLE"

    before = db("SELECT availability_status FROM af_drivers WHERE driver_code = 'AF-DRV-108'")[0]
    db("UPDATE af_drivers SET availability_status = 'unavailable' WHERE driver_code = 'AF-DRV-108'")
    try:
        alloc |= {"driverId": "AF-DRV-108", "driverName": "Arjun Rao"}
        r = patch(client, as_("supervisor"), b, {"status": "ALLOCATED", "allocation": alloc})
        assert r.status_code == 409 and r.json()["detail"]["code"] == "DRIVER_OFFLINE"
    finally:
        db(f"UPDATE af_drivers SET availability_status = '{before}' WHERE driver_code = 'AF-DRV-108'")


def test_directory_links_drivers_to_vehicles_without_a_code(client, as_, db):
    """An ambulance registered without a vehicle code is matched to its driver by id."""
    aid = db("SELECT id FROM af_ambulances WHERE vehicle_code = 'VEH-108'")[0]
    db(f"UPDATE af_ambulances SET vehicle_code = NULL WHERE id = '{aid}'")
    try:
        d = ok(client.get("/api/v1/directory", headers=as_("ops")))
        arjun = next(x for x in d["drivers"] if x["id"] == "AF-DRV-108")
        assert arjun["vehicleId"] and any(v["id"] == arjun["vehicleId"] for v in d["vehicles"])
        assert arjun["hasLogin"] is True
    finally:
        db(f"UPDATE af_ambulances SET vehicle_code = 'VEH-108' WHERE id = '{aid}'")


def test_typed_destination_with_form_city_is_found(client, as_, osm):
    """The form fills the pickup city into the destination; the address alone still finds the place."""
    typed = dict(TRANSPORT, destination={"address": "Atmakur,Kurnool,Andhra Pradesh,India", "city": "Hyderabad"})
    b = ok(client.post("/api/v1/bookings", json={"booking": typed}, headers=as_("customer")))
    assert b["destination"]["city"] == "Atmakur" and b["route"]["distanceKm"] == 262.4


def test_operations_can_work_out_a_missing_distance(client, as_, db, osm):
    b = ok(client.post("/api/v1/bookings", json={"booking": FAR}, headers=as_("customer")))
    db(f"UPDATE af_service_requests SET route_distance_km = NULL, route_source = NULL WHERE id = '{b['id']}'")
    assert "route" not in ok(client.get(f"/api/v1/bookings/{b['id']}", headers=as_("ops")))
    assert client.post(f"/api/v1/bookings/{b['id']}/route", headers=as_("customer")).status_code == 403
    r = ok(client.post(f"/api/v1/bookings/{b['id']}/route", headers=as_("ops")))
    assert r["route"]["distanceKm"] == 262.4 and r["revision"] > b["revision"]


def test_reverse_lookup(client, osm, monkeypatch):
    async def fake_rev(lat, lng):
        return {"name": "Kondapur", "address": "Kondapur, Hyderabad, Telangana", "city": "Hyderabad", "state": "Telangana",
                "pincode": "500084", "lat": lat, "lng": lng}
    monkeypatch.setattr(geo, "_reverse_osm", fake_rev)
    r = ok(client.get("/api/v1/geo/reverse", params={"lat": 17.4572, "lng": 78.3707}))
    assert r["place"]["city"] == "Hyderabad"


def test_search_widens_like_a_maps_app():
    assert geo.relaxed_queries("Atmakur,Kurnool,Andhra Pradesh,India") == [
        "Atmakur,Kurnool,Andhra Pradesh,India", "Atmakur, Andhra Pradesh", "Atmakur"]
    assert geo.relaxed_queries("atmakur kurnool") == ["atmakur kurnool", "atmakur"]
    assert geo.relaxed_queries("Charminar") == ["Charminar"]


def test_status_page(client, osm):
    r = ok(client.get("/api/v1/geo/status"))
    assert r["provider"] == "osm" and r["route"]["ok"] is True


def test_map_tiles_come_through_the_api(client, monkeypatch):
    async def fake_tile(z, x, y):
        return b"\x89PNG fake" if (z, x, y) == (5, 22, 14) else None
    monkeypatch.setattr(geo, "tile", fake_tile)
    r = client.get("/api/v1/geo/tiles/5/22/14.png", headers={"Origin": "http://localhost:5500"})
    assert r.status_code == 200 and r.headers["content-type"] == "image/png"
    assert r.headers["access-control-allow-origin"] == "http://localhost:5500"
    assert client.get("/api/v1/geo/tiles/5/40/14.png").status_code == 404   # x out of range at zoom 5
    assert client.get("/api/v1/geo/tiles/5/21/14.png").status_code == 502


def test_typing_more_stops_the_older_search():
    """A search the person has typed past stops before it asks the map server again."""
    import asyncio
    with pytest.raises(geo.Superseded):
        asyncio.run(geo._search_osm("Atmakur, Kurnool, Andhra Pradesh", 5, cancelled=lambda: True))


def test_local_dev_pages_may_call_the_api(client):
    r = client.options("/api/v1/geo/search", headers={"Origin": "http://localhost:5500",
                                                      "Access-Control-Request-Method": "GET"})
    assert r.headers.get("access-control-allow-origin") == "http://localhost:5500"
    r = client.options("/api/v1/geo/search", headers={"Origin": "https://evil.example",
                                                      "Access-Control-Request-Method": "GET"})
    assert "access-control-allow-origin" not in r.headers


def test_dns_failure_is_explained_in_plain_words(monkeypatch):
    from app.services import geo
    monkeypatch.setattr(geo, "proxy_in_use", lambda: "proxy.corp:8080")
    assert "proxy.corp:8080" in geo.explain("ConnectError: [Errno 11001] getaddrinfo failed")
    monkeypatch.setattr(geo, "proxy_in_use", lambda: None)
    why = geo.explain("ConnectError: [Errno 11001] getaddrinfo failed")
    assert "DNS" in why and "Tailscale" in why
    assert "cannot reach" in geo.explain("ConnectTimeout: timed out")


def test_readme_placeholder_servers_fall_back_to_the_free_ones():
    from app.config import Settings
    s = Settings(nominatim_url="http://your-server:8080", osrm_url="http://your-server:5000")
    assert s.nominatim_url == "https://nominatim.openstreetmap.org"
    assert s.osrm_url == "https://router.project-osrm.org"
    assert Settings(osrm_url="http://10.0.0.5:5000").osrm_url == "http://10.0.0.5:5000"
