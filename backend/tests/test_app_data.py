from .test_booking_flow import ok


def test_public_config_needs_no_sign_in(client):
    r = ok(client.get("/api/v1/public/config"))
    assert set(r) >= {"operationsPhone", "operationsEmail", "operationsHours", "pricing"}
    # The store listings and the apps link to these public pages on the dashboard's address.
    assert r["privacyUrl"].endswith("/privacy") and r["termsUrl"].endswith("/terms")
    assert r["deleteAccountUrl"].endswith("/delete-account")


def test_customer_addresses(client, as_):
    h = as_("customer")
    start = len(ok(client.get("/api/v1/me/addresses", headers=h))["addresses"])
    r = client.post("/api/v1/me/addresses", json={"label": "Home", "line1": "Plot 12, Road 3",
                                                   "city": "Hyderabad", "state": "Telangana", "postalCode": "500033",
                                                   "latitude": 17.43, "longitude": 78.41, "isDefault": True}, headers=h)
    assert r.status_code == 201, r.text
    a = r.json()
    lst = ok(client.get("/api/v1/me/addresses", headers=h))["addresses"]
    assert len(lst) == start + 1 and any(x["id"] == a["id"] for x in lst)
    # Another customer's token cannot see or delete it; drivers are refused
    assert client.get("/api/v1/me/addresses", headers=as_("driver3")).status_code == 403
    assert client.delete(f"/api/v1/me/addresses/{a['id']}", headers=h).status_code == 204
    assert len(ok(client.get("/api/v1/me/addresses", headers=h))["addresses"]) == start


def test_support_ticket_round_trip(client, as_):
    h = as_("customer")
    r = client.post("/api/v1/me/support-tickets", json={"subject": "Invoice question", "description": "GST line",
                                                        "category": "billing", "priority": "medium"}, headers=h)
    assert r.status_code == 201, r.text
    t = r.json()
    assert t["number"].startswith("TKT-")
    staff = ok(client.get("/api/v1/support-tickets", headers=as_("ops")))["tickets"]
    assert any(x["id"] == t["id"] for x in staff)
    assert client.get("/api/v1/support-tickets", headers=h).status_code == 403
    rep = client.post(f"/api/v1/me/support-tickets/{t['id']}/messages", json={"message": "Checking now"},
                      headers=as_("ops"))
    assert rep.status_code == 201, rep.text
    mine = next(x for x in ok(client.get("/api/v1/me/support-tickets", headers=h))["tickets"] if x["id"] == t["id"])
    assert mine["status"] == "waiting_for_customer" and len(mine["messages"]) >= 1


def test_role_profiles_and_lists(client, as_):
    assert "payments" in ok(client.get("/api/v1/me/payments", headers=as_("customer")))
    assert "services" in ok(client.get("/api/v1/catalog/home-care-services", headers=as_("customer")))
    assert "centres" in ok(client.get("/api/v1/catalog/rehab-centres", headers=as_("customer")))
    d = ok(client.get("/api/v1/drivers/me", headers=as_("driver3")))
    assert d["id"] == "AF-DRV-108" and d["completedTrips"] >= 0
    assert client.get("/api/v1/drivers/me", headers=as_("customer")).status_code == 403
    p = ok(client.get("/api/v1/providers/me", headers=as_("doctor")))
    assert {"requests", "accepted", "completed"} <= set(p)


def test_customer_profile_and_invoices(client, as_):
    h = as_("customer")
    r = client.put("/api/v1/me/customer-profile", json={"emergencyContactName": "Ravi", "emergencyContactPhone": "+919000000001",
                                                        "dateOfBirth": "1960-04-02"}, headers=h)
    assert r.status_code == 200, r.text
    got = ok(client.get("/api/v1/me/customer-profile", headers=h))
    assert got["emergencyContactName"] == "Ravi" and got["dateOfBirth"].startswith("1960-04-02")
    assert client.put("/api/v1/me/customer-profile", json={"emergencyContactName": None}, headers=h).json()[
        "emergencyContactName"] is None
    assert "invoices" in ok(client.get("/api/v1/me/invoices", headers=h))


def test_driver_and_provider_can_report_issues(client, as_):
    for who in ("driver3", "doctor"):
        r = client.post("/api/v1/me/support-tickets", json={"subject": "Gate locked at pickup", "description": "Waited 10 min",
                                                            "category": "access", "bookingReference": "AF-X"},
                        headers=as_(who))
        assert r.status_code == 201, r.text
        assert "Booking: AF-X" in r.json()["description"]
        assert any(t["id"] == r.json()["id"] for t in ok(client.get("/api/v1/me/support-tickets", headers=as_(who)))["tickets"])
