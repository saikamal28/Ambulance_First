from .test_booking_flow import TRANSPORT, ok, patch, quote_for


def test_ops_records_are_shared_between_operators(client, as_):
    b = ok(client.post("/api/v1/bookings", json={"booking": TRANSPORT}, headers=as_("customer")))
    call = {"kind": "CALL_LOG", "id": f"call-{b['id']}", "bookingId": b["id"],
            "data": {"id": f"call-{b['id']}", "bookingId": b["id"], "outcome": "CONNECTED", "notes": "Spoke to son"}}
    assert client.post("/api/v1/ops/records", json={"records": [call]}, headers=as_("customer")).status_code == 403
    ok(client.post("/api/v1/ops/records", json={"records": [call]}, headers=as_("ops")))

    got = ok(client.get(f"/api/v1/ops/records?kind=CALL_LOG&booking={b['id']}", headers=as_("supervisor")))["records"]
    assert [r["data"]["notes"] for r in got] == ["Spoke to son"]
    assert got[0]["updatedBy"]
    by_ref = ok(client.get(f"/api/v1/ops/records?booking={b['reference']}", headers=as_("ops")))["records"]
    assert len(by_ref) == 1

    # Same id replaces the record
    call["data"]["notes"] = "Spoke to son, address confirmed"
    ok(client.post("/api/v1/ops/records", json={"records": [call]}, headers=as_("supervisor")))
    got = ok(client.get(f"/api/v1/ops/records?kind=CALL_LOG&booking={b['id']}", headers=as_("ops")))["records"]
    assert got[0]["data"]["notes"].endswith("confirmed")


def test_drafts_are_private_and_deletable(client, as_):
    d = {"kind": "DRAFT", "id": "draft-ops-1", "data": {"id": "draft-ops-1", "callerName": "Unknown"}}
    ok(client.post("/api/v1/ops/records", json={"records": [d]}, headers=as_("ops")))
    mine = ok(client.get("/api/v1/ops/records?kind=DRAFT", headers=as_("ops")))["records"]
    theirs = ok(client.get("/api/v1/ops/records?kind=DRAFT", headers=as_("supervisor")))["records"]
    assert any(r["id"] == "draft-ops-1" for r in mine)
    assert not any(r["id"] == "draft-ops-1" for r in theirs)
    assert client.delete("/api/v1/ops/records/CALL_LOG/x", headers=as_("ops")).status_code == 409
    assert client.delete("/api/v1/ops/records/DRAFT/draft-ops-1", headers=as_("ops")).status_code == 204
    assert not ok(client.get("/api/v1/ops/records?kind=DRAFT", headers=as_("ops")))["records"]


def test_pricing_setting(client, as_):
    url = "/api/v1/settings/pricing.ambulance"
    first = ok(client.get(url, headers=as_("customer")))
    assert first["key"] == "pricing.ambulance"
    cfg = {"currency": "INR", "taxPercent": 5, "tiers": {"BLS": {"baseFare": 1200, "perKm": 25}}}
    assert client.put(url, json={"value": cfg}, headers=as_("ops")).status_code == 403
    saved = ok(client.put(url, json={"value": cfg}, headers=as_("admin")))
    assert saved["value"]["tiers"]["BLS"]["baseFare"] == 1200 and saved["updatedBy"]
    assert ok(client.get(url, headers=as_("customer")))["value"] == cfg
    assert client.get("/api/v1/settings/house_provider_id", headers=as_("customer")).status_code == 403


def test_notifications_follow_the_booking(client, as_):
    def unread(who):
        return ok(client.get("/api/v1/notifications", headers=as_(who)))

    ops_before = unread("ops")["unread"]
    b = ok(client.post("/api/v1/bookings", json={"booking": TRANSPORT}, headers=as_("customer")))
    ops_now = unread("ops")
    assert ops_now["unread"] == ops_before + 1
    n = ops_now["notifications"][0]
    assert n["type"] == "NEW_REQUEST" and n["bookingId"] == b["id"] and b["reference"] in n["title"]

    cust_before = unread("customer")["unread"]
    b = ok(patch(client, as_("ops"), b, {"status": "QUOTE_SENT", "quote": quote_for()}))
    cust = unread("customer")
    assert cust["unread"] == cust_before + 1 and cust["notifications"][0]["type"] == "QUOTE_READY"

    # The operator who sent the quote is not told about their own action
    assert all(x["type"] != "QUOTE_READY" for x in unread("ops")["notifications"])

    assert client.put(f"/api/v1/notifications/{cust['notifications'][0]['id']}/read",
                      headers=as_("customer")).status_code == 204
    assert unread("customer")["unread"] == cust_before
    assert client.put("/api/v1/notifications/read-all", headers=as_("ops")).status_code == 204
    assert unread("ops")["unread"] == 0


def test_update_my_profile(client, as_):
    me = ok(client.get("/api/v1/auth/me", headers=as_("ops")))
    out = ok(client.put("/api/v1/auth/me", json={"phone": "+91 90000 11111"}, headers=as_("ops")))
    assert out["phone"] == "+91 90000 11111" and out["name"] == me["name"]
    assert client.put("/api/v1/auth/me", json={"name": "x"}, headers=as_("ops")).status_code == 422
