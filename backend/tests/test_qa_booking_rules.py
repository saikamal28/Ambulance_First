"""Bugs found while testing the whole app by hand (December 2026): each test failed before its fix."""
import asyncio
import json
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from uuid import uuid4

import pytest

from app.principal import Principal
from app.roles import Role
from app.services import realtime
from tests.test_booking_flow import TRANSPORT, ok, patch, quote_for

CREW = {
    "driver": {"vehicleId": "VEH-049", "vehicleNumber": "DEMO-049", "tier": "ALS", "driverId": "AF-DRV-049", "driverName": "Liam Scott"},
    "driver2": {"vehicleId": "VEH-072", "vehicleNumber": "DEMO-072", "tier": "BLS", "driverId": "AF-DRV-072", "driverName": "Maya Patel"},
    "driver3": {"vehicleId": "VEH-108", "vehicleNumber": "DEMO-108", "tier": "ALS", "driverId": "AF-DRV-108", "driverName": "Arjun Rao"},
}
ACCEPT = {"status": "CUSTOMER_ACCEPTED", "quote": {"status": "ACCEPTED", "decision": "ACCEPTED"}}


def get(client, as_, who, b):
    return ok(client.get(f"/api/v1/bookings/{b['id']}", headers=as_(who)))


def change(client, as_, who, b, changes, event=None):
    """PATCH from the newest revision."""
    return patch(client, as_(who), get(client, as_, "ops", b), changes, event)


def status_of(db, code):
    return db(f"SELECT availability_status FROM af_drivers WHERE driver_code = '{code}'")[0]


@pytest.fixture
def booking(client, as_, db):
    """An accepted transport booking, with every crew online and free. Cancelled afterwards."""
    db("UPDATE af_drivers SET availability_status = 'available' WHERE driver_code LIKE 'AF-DRV-%'")
    db("UPDATE af_ambulances SET availability_status = 'available' WHERE vehicle_code LIKE 'VEH-%'")
    made = []

    def make(accepted=True):
        b = ok(client.post("/api/v1/bookings", json={"booking": TRANSPORT}, headers=as_("customer")))
        made.append(b)
        if accepted:
            ok(change(client, as_, "ops", b, {"status": "QUOTE_SENT", "quote": quote_for()}))
            b = ok(change(client, as_, "customer", b, ACCEPT))
        return b
    yield make
    for b in made:
        if get(client, as_, "ops", b)["status"] not in ("COMPLETED", "CANCELLED"):
            ok(change(client, as_, "ops", b, {"status": "CANCELLED", "cancellationReason": "test"}))


def start_trip(client, as_, b, who="driver"):
    ok(change(client, as_, "ops", b, {"status": "ALLOCATED", "allocation": CREW[who]}))
    ok(change(client, as_, who, b, {"status": "DRIVER_ASSIGNED", "allocation": {"driverResponse": "ACCEPTED"}}))
    return ok(change(client, as_, who, b, {"status": "EN_ROUTE_PICKUP", "trip": {"stage": "EN_ROUTE_PICKUP"}}))


def gps(client, as_, who, lat, lng, **more):
    r = client.post("/api/v1/drivers/me/location", json={"lat": lat, "lng": lng, **more}, headers=as_(who))
    assert r.status_code == 202, r.text
    return r.json()


# ---------------------------------------------------------------- driver and trip
def test_driver_app_can_decline(client, as_, db, booking):
    """The Driver app declines by clearing the allocation; the server refused that with 403."""
    b = booking()
    ok(change(client, as_, "ops", b, {"status": "ALLOCATED", "allocation": CREW["driver"]}))
    ok(change(client, as_, "driver", b, {"status": "ALLOCATION_PENDING", "allocation": None}, {"type": "DRIVER_DECLINED"}))
    now = get(client, as_, "ops", b)
    assert now["status"] == "ALLOCATION_PENDING" and now["allocation"]["driverResponse"] == "DECLINED"
    assert b["id"] not in [x["id"] for x in ok(client.get("/api/v1/bookings", headers=as_("driver")))["bookings"]]
    ok(change(client, as_, "ops", b, {"status": "ALLOCATED", "allocation": CREW["driver2"]}))


def test_reassigning_frees_the_first_driver_and_hides_their_gps(client, as_, db, booking):
    b = booking()
    start_trip(client, as_, b, "driver")
    assert gps(client, as_, "driver", 17.40, 78.40)["bookingId"] == b["id"]
    assert get(client, as_, "customer", b)["trip"]["lastLocation"]["lat"] == 17.40

    # The dashboard sends the new crew without the old driver's answer, so that arrives as null.
    ok(change(client, as_, "ops", b, {"allocation": CREW["driver2"] | {"driverResponse": None, "driverResponseAt": None}}))
    c = get(client, as_, "customer", b)
    assert c["status"] == "ALLOCATED" and c["allocation"]["driverId"] == "AF-DRV-072"
    assert "driverResponse" not in c["allocation"] and "trip" not in c
    assert status_of(db, "AF-DRV-049") == "available"
    assert gps(client, as_, "driver", 10.0, 70.0)["bookingId"] is None   # no longer this customer's ambulance
    assert client.put("/api/v1/drivers/me/availability", json={"status": "offline", "reason": "DUTY_OFF"},
                      headers=as_("driver")).status_code == 200
    notes = ok(client.get("/api/v1/notifications", headers=as_("driver")))
    assert "TRIP_REASSIGNED" in str(notes)

    ok(change(client, as_, "driver2", b, {"allocation": {"driverResponse": "ACCEPTED"}}))
    assert get(client, as_, "ops", b)["status"] == "DRIVER_ASSIGNED"      # worked out from the answer
    gps(client, as_, "driver2", 17.45, 78.45)
    assert get(client, as_, "customer", b)["trip"]["lastLocation"]["lat"] == 17.45
    ok(change(client, as_, "ops", b, {"status": "CANCELLED", "cancellationReason": "x"}))
    assert status_of(db, "AF-DRV-072") == "available"


def test_unassigning_frees_the_driver(client, as_, db, booking):
    b = booking()
    start_trip(client, as_, b)
    ok(change(client, as_, "ops", b, {"allocation": None}))
    now = get(client, as_, "ops", b)
    assert now["status"] == "ALLOCATION_PENDING" and "allocation" not in now and "trip" not in now
    assert status_of(db, "AF-DRV-049") == "available"


def test_same_driver_can_change_vehicle_and_refusal_changes_nothing(client, as_, db, booking):
    b = booking()
    start_trip(client, as_, b)
    r = change(client, as_, "ops", b, {"allocation": CREW["driver"] | {"vehicleId": "VEH-072"}})
    assert r.status_code == 409                                             # not linked to that vehicle
    now = get(client, as_, "ops", b)
    assert now["status"] == "EN_ROUTE_PICKUP" and now["allocation"]["vehicleId"] == "VEH-049"
    assert status_of(db, "AF-DRV-049") == "on_trip"                         # still on the trip


def test_driver_cannot_skip_or_undo_steps(client, as_, db, booking):
    b = booking()
    ok(change(client, as_, "ops", b, {"status": "ALLOCATED", "allocation": CREW["driver"]}))
    r = change(client, as_, "driver", b, {"status": "COMPLETED"})
    assert r.status_code == 409 and r.json()["detail"]["code"] == "TRIP_NOT_ACCEPTED"
    ok(change(client, as_, "driver", b, {"status": "DRIVER_ASSIGNED"}))
    ok(change(client, as_, "driver", b, {"trip": {"stage": "PATIENT_ON_BOARD"}}))
    now = get(client, as_, "ops", b)
    assert now["status"] == "PATIENT_ON_BOARD" and now["allocation"]["driverResponse"] == "ACCEPTED"
    r = change(client, as_, "driver", b, {"allocation": {"driverResponse": "DECLINED"}})
    assert r.status_code == 409 and r.json()["detail"]["code"] == "TRIP_ALREADY_ACCEPTED"
    assert change(client, as_, "driver", b, {"status": "EN_ROUTE_PICKUP"}).status_code == 403
    ok(change(client, as_, "driver", b, {"trip": {"stage": "HANDOVER_COMPLETE"}}))
    assert get(client, as_, "ops", b)["status"] == "COMPLETED" and status_of(db, "AF-DRV-049") == "available"


def test_running_trip_cannot_go_back_to_intake_but_escalated_one_can_finish(client, as_, booking):
    b = booking()
    start_trip(client, as_, b)
    assert change(client, as_, "ops", b, {"status": "NEW"}).status_code == 403
    ok(change(client, as_, "ops", b, {"status": "ESCALATED"}))
    ok(change(client, as_, "driver", b, {"status": "PATIENT_ON_BOARD", "trip": {"stage": "PATIENT_ON_BOARD"}}))
    ok(change(client, as_, "driver", b, {"status": "COMPLETED", "trip": {"stage": "HANDOVER_COMPLETE"}}))


def test_driver_left_on_trip_by_old_data_can_go_off_duty(client, as_, db, booking):
    booking(accepted=False)
    db("UPDATE af_drivers SET availability_status = 'on_trip' WHERE driver_code = 'AF-DRV-108'")
    r = client.put("/api/v1/drivers/me/availability", json={"status": "offline", "reason": "DUTY_OFF"}, headers=as_("driver3"))
    assert r.status_code == 200, r.text


def test_suspended_driver_is_not_allocated(client, as_, db, booking):
    b = booking()
    db("UPDATE af_drivers SET verification_status = 'suspended' WHERE driver_code = 'AF-DRV-108'")
    try:
        r = change(client, as_, "ops", b, {"status": "ALLOCATED", "allocation": CREW["driver3"]})
        assert r.status_code == 409 and r.json()["detail"]["code"] == "DRIVER_NOT_ALLOWED"
    finally:
        db("UPDATE af_drivers SET verification_status = 'verified' WHERE driver_code = 'AF-DRV-108'")


# ---------------------------------------------------------------- live GPS
def test_wrong_phone_clock_does_not_freeze_the_ambulance(client, as_, booking):
    b = booking()
    start_trip(client, as_, b)
    gps(client, as_, "driver", 17.41, 78.41, observedAt=(datetime.now(UTC) + timedelta(hours=3)).isoformat())
    gps(client, as_, "driver", 17.42, 78.42)
    assert get(client, as_, "customer", b)["trip"]["lastLocation"]["lat"] == 17.42
    gps(client, as_, "driver", 17.43, 78.43, observedAt=(datetime.now(UTC) - timedelta(hours=3)).isoformat())
    loc = get(client, as_, "customer", b)["trip"]["lastLocation"]
    assert loc["lat"] == 17.43 and datetime.fromisoformat(loc["observedAt"]) > datetime.now(UTC) - timedelta(minutes=1)


def test_live_updates_come_back_after_the_database_drops_the_connection(client, as_, tokens, db, monkeypatch):
    from starlette.websockets import WebSocketDisconnect

    url = f"/api/v1/realtime?token={tokens['ops']['accessToken']}"
    with client.websocket_connect(url) as ws:
        assert ws.receive_json()["type"] == "hello"
        pid = realtime.hub._listener.get_server_pid()
        db(f"SELECT pg_terminate_backend({pid})")
        with pytest.raises(WebSocketDisconnect):      # told to connect again, so nothing is missed
            while True:
                ws.receive_json()
    with client.websocket_connect(url) as ws:
        assert ws.receive_json()["type"] == "hello"
        gps(client, as_, "driver2", 17.4777, 78.4)
        while (m := ws.receive_json())["type"] != "location":
            pass
        assert m["lat"] == 17.4777


class Phone:
    """Stands in for an open socket; `dead` never reads."""
    def __init__(self, dead=False):
        self.dead, self.got, self.closed = dead, [], None

    async def send_text(self, text):
        if self.dead:
            await asyncio.sleep(60)
        self.got.append(json.loads(text))

    async def close(self, code=1000):
        self.closed = code


def viewer(role, user_id=None):
    return Principal(user_id=user_id or uuid4(), role=role, name="x", email="x@example.com", phone=None)


def position(lat, customer=None):
    return {"t": "location", "driver": "d1", "customer": str(customer), "data": {"driverId": "d1", "lat": lat}}


def test_one_dead_phone_does_not_hold_up_the_others(monkeypatch):
    monkeypatch.setattr(realtime, "SEND_SECONDS", 0.2)

    async def run():
        hub, dead, alive = realtime.Hub(), Phone(dead=True), Phone()
        for ws in (dead, alive):
            hub.add(ws, viewer(Role.OPERATOR))
        for lat in (1, 2):
            hub._dispatch(position(lat))
            await asyncio.sleep(0.05)
        in_time = [m["lat"] for m in alive.got]
        await asyncio.sleep(0.4)
        assert in_time == [1, 2] and dead.closed and list(hub._clients) == [alive] and len(hub._staff) == 1
        for ws in list(hub._clients):  # not hub.stop(): it also closes the running server's Redis connection
            hub.remove(ws)
    asyncio.run(run())


def test_a_slow_viewer_gets_the_newest_position_only_and_strangers_get_none():
    async def run():
        hub, mine, other, me = realtime.Hub(), Phone(), Phone(), uuid4()
        hub.add(mine, viewer(Role.CUSTOMER, me))
        hub.add(other, viewer(Role.CUSTOMER))
        for lat in range(100):  # all before the socket had a chance to send
            hub._dispatch(position(lat, me))
        await asyncio.sleep(0.05)
        assert [m["lat"] for m in mine.got] == [99] and other.got == []
        for ws in list(hub._clients):  # not hub.stop(): it also closes the running server's Redis connection
            hub.remove(ws)
    asyncio.run(run())


def test_the_open_socket_of_a_switched_off_account_is_closed(client, db, monkeypatch):
    from starlette.websockets import WebSocketDisconnect

    from tests.conftest import login
    monkeypatch.setattr(realtime, "ACCOUNT_CHECK_SECONDS", 0.3)
    token = login(client, "arjun.driver@ambulancefirst.com", "Driver@123", "mobile")["accessToken"]
    hub = realtime.hub
    task = client.portal.start_task_soon(hub._check_accounts)
    try:
        with client.websocket_connect(f"/api/v1/realtime?token={token}") as ws:
            assert ws.receive_json()["type"] == "hello"
            db("UPDATE af_users SET account_status = 'suspended' WHERE email = 'arjun.driver@ambulancefirst.com'")
            with pytest.raises(WebSocketDisconnect) as closed:
                while True:
                    ws.receive_json()
            assert closed.value.code == 4401
    finally:
        task.cancel()
        db("UPDATE af_users SET account_status = 'active' WHERE email = 'arjun.driver@ambulancefirst.com'")


# ---------------------------------------------------------------- quotes
def test_quote_rules(client, as_, booking):
    b = booking(accepted=False)
    r = change(client, as_, "ops", b, {"status": "CUSTOMER_ACCEPTED"})
    assert r.status_code == 409 and r.json()["detail"]["code"] == "QUOTE_MISSING"
    assert change(client, as_, "ops", b, {"status": "QUOTE_SENT"}).status_code == 422
    old = quote_for() | {"validUntil": (datetime.now(UTC) - timedelta(minutes=5)).isoformat()}
    r = change(client, as_, "ops", b, {"status": "QUOTE_SENT", "quote": old})
    assert r.status_code == 422 and r.json()["detail"]["code"] == "QUOTE_EXPIRED"

    ok(change(client, as_, "ops", b, {"status": "QUOTE_SENT", "quote": quote_for()}))
    ok(change(client, as_, "customer", b, {"quote": {"decision": "ACCEPTED"}}))     # status follows the answer
    now = get(client, as_, "ops", b)
    assert now["status"] == "CUSTOMER_ACCEPTED" and now["quote"]["status"] == "ACCEPTED"
    for answer in ({"decision": "REJECTED", "status": "REJECTED"}, {"decision": None}, {"status": "DRAFT"}):
        assert change(client, as_, "customer", b, {"quote": answer}).status_code == 409


def test_status_without_answer_marks_the_quote(client, as_, booking):
    b = booking(accepted=False)
    ok(change(client, as_, "ops", b, {"status": "QUOTE_SENT", "quote": quote_for()}))
    ok(change(client, as_, "customer", b, {"status": "CUSTOMER_REJECTED"}))
    assert get(client, as_, "ops", b)["quote"]["decision"] == "REJECTED"


def test_expired_quote_cannot_be_accepted(client, as_, db, booking):
    b = booking(accepted=False)
    ok(change(client, as_, "ops", b, {"status": "QUOTE_SENT", "quote": quote_for()}))
    db(f"UPDATE af_quotations SET created_at = now() - interval '2 days', valid_until = now() - interval '1 day' WHERE request_id = '{b['id']}'")
    r = change(client, as_, "customer", b, ACCEPT)
    assert r.status_code == 409 and r.json()["detail"]["code"] == "QUOTE_EXPIRED"


# ---------------------------------------------------------------- payments
def test_offline_payment_limits(client, as_, booking):
    b = booking()
    pay = lambda amount, who="ops": client.post(f"/api/v1/bookings/{b['id']}/payments", headers=as_(who),  # noqa: E731
                                                json={"amount": amount, "method": "cash"})
    for wrong in (1e30, 0.001, 999999, 0, -5):
        assert pay(wrong).status_code == 422, wrong
    assert ok(pay(1000))["due"] == 1625
    assert ok(pay(1625))["due"] == 0
    assert pay(1).json()["detail"]["code"] == "ALREADY_PAID"
    ok(change(client, as_, "ops", b, {"status": "CANCELLED", "cancellationReason": "x"}))
    assert pay(1).json()["detail"]["code"] == "BOOKING_CANCELLED"


# ---------------------------------------------------------------- care
def care_booking(**care):
    return {"serviceType": "HOME_CARE", "patient": {"name": "Asha", "age": 60, "gender": "Female"},
            "pickup": {"address": "H.No 5", "city": "Hyderabad"},
            "care": {"category": "HOME_SERVICE", "serviceName": "Injection", "routing": "PROVIDER_POOL",
                     "providerGroup": "nurse", "providerResponse": "PENDING", **care}}


def test_care_visit_rules(client, as_):
    b = ok(client.post("/api/v1/bookings", json={"booking": care_booking()}, headers=as_("customer")))
    r = change(client, as_, "nurse", b, {"status": "CARE_COMPLETED"})
    assert r.status_code == 409 and r.json()["detail"]["code"] == "VISIT_NOT_ACCEPTED"
    ok(change(client, as_, "nurse", b, {"status": "CARE_SCHEDULED", "care": {"providerResponse": "ACCEPTED"}}))
    assert change(client, as_, "nurse", b, {"care": {"providerResponse": "PENDING"}}).status_code == 409
    for fee in (-5, 10**14):
        assert change(client, as_, "nurse", b, {"care": {"fee": fee}}).status_code == 422
    ok(change(client, as_, "nurse", b, {"status": "CARE_COMPLETED", "care": {"fee": 500}}))
    r = client.post("/api/v1/bookings", json={"booking": care_booking(visitDate="2020-01-01")}, headers=as_("customer"))
    assert r.status_code == 422 and "passed" in r.text


# ---------------------------------------------------------------- what people type
@pytest.mark.parametrize("section, change_", [
    ("patient", {"age": 131}), ("patient", {"age": 10**12}), ("patient", {"name": "   "}), ("patient", {"name": "x" * 151}),
    ("patient", {"name": "a\x00b"}), ("pickup", {"address": " "}), ("pickup", {"lat": 500}), ("pickup", {"city": "x" * 101}),
    ("pickup", {"pincode": "9" * 16}), ("pickup", {"contactPhone": "9" * 21}), ("destination", {"lng": -181}),
])
def test_wrong_values_get_a_clear_message_not_a_server_error(client, as_, section, change_):
    body = TRANSPORT | {section: TRANSPORT[section] | change_}
    r = client.post("/api/v1/bookings", json={"booking": body}, headers=as_("customer"))
    assert r.status_code == 422, r.text
    assert "message" in r.json()["detail"] or "errors" in r.json()["detail"]


@pytest.mark.parametrize("extra", [{"events": "x"}, {"serviceType": ["ROAD"]}, {"customer": "x"},
                                   {"scheduledAt": "2020-01-01T10:00:00Z"}])
def test_wrong_shapes_are_refused(client, as_, extra):
    for who in ("customer", "ops"):
        body = {"customer": {"name": "Caller", "phone": "9000011111"}} | TRANSPORT | extra
        assert client.post("/api/v1/bookings", json={"booking": body}, headers=as_(who)).status_code == 422


def test_phone_intake_finds_the_same_caller(client, as_, db):
    def call(**customer):
        return client.post("/api/v1/bookings", json={"booking": TRANSPORT | {"customer": customer}}, headers=as_("ops"))
    first = ok(call(name="Repeat Caller", phone="9876501234"))
    again = ok(call(name="Repeat Caller", phone="+91 98765 01234"))
    assert first["customer"]["id"] == again["customer"]["id"]
    assert call(name="A", phone="9876501235", email="ops@ambulancefirst.com").json()["detail"]["code"] == "EMAIL_IN_USE"
    assert call(name="A", phone="9876501235", email="notmail").status_code == 422
    assert call(name="x" * 200, phone="9876501235").status_code == 422
    assert call(name="A", phone="hello").status_code == 422


def test_lists_can_be_paged_by_time(client, as_):
    """`since` and `before` take a time; a valid one used to be refused by the database driver."""
    for path in ("/api/v1/ops/records?since=", "/api/v1/reviews?before="):
        assert client.get(path + "2026-01-01T00:00:00Z", headers=as_("ops")).status_code == 200
        assert client.get(path + "yesterday", headers=as_("ops")).status_code == 422


# ---------------------------------------------------------------- at the same moment
def together(*calls):
    with ThreadPoolExecutor(len(calls)) as pool:
        return [f.result() for f in [pool.submit(c) for c in calls]]


def test_one_crew_cannot_be_given_to_two_bookings_at_once(client, as_, booking, db):
    made = [get(client, as_, "ops", booking()) for _ in range(6)]
    answers = together(*(lambda b=b: patch(client, as_("ops"), b, {"status": "ALLOCATED", "allocation": CREW["driver"]})
                         for b in made))
    assert sorted(r.status_code for r in answers) == [200] + [409] * 5
    assert db("""SELECT count(*) FROM af_trip_assignments ta JOIN af_drivers d ON d.id = ta.driver_id
                 JOIN af_bookings b ON b.id = ta.booking_id AND b.booking_status NOT IN ('completed', 'cancelled')
                 WHERE d.driver_code = 'AF-DRV-049' AND ta.assignment_status IN ('assigned', 'accepted')""")[0] == "1"


def test_the_same_request_sent_again_is_one_booking(client, as_, db):
    def send(request_id, who="customer"):
        return client.post("/api/v1/bookings", json={"booking": TRANSPORT | {"id": request_id}}, headers=as_(who))
    name = f"bk-{uuid4().hex}"
    answers = together(*(lambda: send(name) for _ in range(5)))
    ids = {ok(r)["id"] for r in answers} | {ok(send(name))["id"]}
    assert len(ids) == 1
    assert ok(send(name + "x"))["id"] not in ids


# ---------------------------------------------------------------- hostile requests
def test_a_very_large_request_is_refused_and_not_sent_back(client, as_):
    big = b'{"email": "' + b"a" * 3_000_000 + b'"}'
    json_type = {"Content-Type": "application/json"}
    assert client.post("/api/v1/auth/login", content=big, headers=json_type).status_code == 413
    pieces = (big[i:i + 100_000] for i in range(0, len(big), 100_000))  # no Content-Length
    assert client.post("/api/v1/auth/login", content=pieces, headers=json_type).status_code == 413
    wrong = client.post("/api/v1/auth/login", json={"email": "x", "password": "My-Secret-1", "surface": "mobile"})
    assert wrong.status_code == 422 and "My-Secret-1" not in wrong.text
    long_note = client.post("/api/v1/bookings", json={"booking": TRANSPORT | {"notes": "n" * 5001}}, headers=as_("customer"))
    assert long_note.status_code == 422 and "too long" in long_note.text
