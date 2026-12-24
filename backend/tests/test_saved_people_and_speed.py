"""Saved patients and staff settings live in the database, belong to one person only, and sign-in stays quick."""


def test_saved_patients_are_stored_per_customer(client, as_):
    c = as_("customer")
    assert client.get("/api/v1/me/patients", headers=c).json() == {"patients": [], "hidden": [], "saved": False}
    body = {"patients": [{"id": "p1", "name": "Amma", "age": "70", "gender": "Female", "relationship": "Parent",
                          "notes": "Wheelchair"}], "hidden": ["old name"]}
    r = client.put("/api/v1/me/patients", headers=c, json=body)
    assert r.status_code == 200, r.text
    assert client.get("/api/v1/me/patients", headers=c).json() == {**body, "saved": True}
    assert client.get("/api/v1/me/export", headers=c).json()["savedPatients"][0]["name"] == "Amma"
    # Staff and drivers have no such list, and staff cannot read a customer's through /settings.
    assert client.get("/api/v1/me/patients", headers=as_("ops")).status_code == 403
    uid = client.get("/api/v1/auth/me", headers=c).json()["id"]
    for who in ("ops", "admin"):
        assert client.get(f"/api/v1/settings/user.{uid}.patients", headers=as_(who)).status_code == 404


def test_staff_presence_and_range_are_stored(client, as_):
    a = as_("ops")
    r = client.put("/api/v1/auth/me", headers=a, json={"presence": "AWAY"})
    assert r.status_code == 200 and r.json()["preferences"] == {"presence": "AWAY"}
    client.put("/api/v1/auth/me", headers=a, json={"dashboardRange": "30d"})
    assert client.get("/api/v1/auth/me", headers=a).json()["preferences"] == {"presence": "AWAY", "dashboardRange": "30d"}
    assert client.put("/api/v1/auth/me", headers=a, json={"presence": "BUSY"}).status_code == 422


def test_lists_are_compressed_and_preflight_is_remembered(client, as_):
    r = client.get("/api/v1/admin/users", headers={**as_("admin"), "Accept-Encoding": "gzip"})
    assert r.status_code == 200 and len(r.content) > 1000
    assert r.headers["content-encoding"] == "gzip" and r.json()
    pre = client.options("/api/v1/bookings", headers={"Origin": "http://localhost:5173",
                         "Access-Control-Request-Method": "GET", "Access-Control-Request-Headers": "authorization"})
    assert pre.headers["access-control-max-age"] == "7200"


def test_status_changes_keep_their_reason_in_the_audit_log(client, as_):
    a = as_("admin")
    users = client.get("/api/v1/admin/users", headers=a).json()["users"]
    uid = next(u["id"] for u in users if u["email"].startswith("supervisor"))
    r = client.put(f"/api/v1/admin/users/{uid}/status", headers=a, json={"accountStatus": "active", "reason": "Back from leave"})
    assert r.status_code == 200, r.text
    amb = client.get("/api/v1/admin/ambulances", headers=a).json()["ambulances"][0]
    r = client.put(f"/api/v1/admin/ambulances/{amb['id']}", headers=a,
                   json={"availability": "maintenance", "reason": "Brake service"})
    assert r.status_code == 200, r.text
    client.put(f"/api/v1/admin/ambulances/{amb['id']}", headers=a, json={"availability": "available"})
    log = client.get("/api/v1/admin/audit-logs", headers=a).text
    assert "Back from leave" in log and "Brake service" in log


def test_display_and_alert_settings_are_stored(client, as_):
    c = as_("customer")
    r = client.put("/api/v1/auth/me", headers=c, json={"largeText": True})
    assert r.status_code == 200, r.text
    client.put("/api/v1/auth/me", headers=c, json={"pushAlerts": False})
    prefs = client.get("/api/v1/me/customer-profile", headers=c).json()["preferences"]
    assert prefs == {"largeText": True, "pushAlerts": False}
    client.put("/api/v1/auth/me", headers=c, json={"largeText": False, "pushAlerts": True})
