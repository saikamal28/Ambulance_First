from tests.conftest import login


def _register(client, email):
    r = client.post("/api/v1/auth/register", json={"fullName": "Del Test", "email": email, "phone": "+91 9000000999",
                                                   "password": "Delete-Me-2026"})
    assert r.status_code == 201, r.text
    return {"Authorization": f"Bearer {r.json()['accessToken']}"}


def test_customer_can_export_and_delete_own_account(client):
    h = _register(client, "deleteme@example.com")
    client.post("/api/v1/me/addresses", headers=h, json={"label": "Home", "line1": "1 Test Road", "city": "Hyderabad"})
    out = client.get("/api/v1/me/export", headers=h)
    assert out.status_code == 200 and out.json()["account"]["email"] == "deleteme@example.com"
    assert client.post("/api/v1/me/delete-account", headers=h, json={"password": "wrong", "confirm": "DELETE"}).status_code == 401
    assert client.post("/api/v1/me/delete-account", headers=h, json={"password": "Delete-Me-2026", "confirm": "no"}).status_code == 422
    r = client.post("/api/v1/me/delete-account", headers=h, json={"password": "Delete-Me-2026", "confirm": "DELETE"})
    assert r.status_code == 200 and r.json()["status"] == "DELETED"
    assert client.get("/api/v1/me/export", headers=h).status_code == 401  # session ended at once
    r = client.post("/api/v1/auth/login", json={"email": "deleteme@example.com", "password": "Delete-Me-2026", "surface": "mobile"})
    assert r.status_code == 401
    # the e-mail is free again
    _register(client, "deleteme@example.com")


def test_driver_deletion_is_a_request_for_the_team(client, db):
    tok = login(client, "driver@ambulancefirst.com", "Driver@123", "mobile")["accessToken"]
    h = {"Authorization": f"Bearer {tok}"}
    r = client.post("/api/v1/me/delete-account", headers=h, json={"password": "Driver@123", "confirm": "DELETE"})
    assert r.status_code == 200 and r.json()["status"] == "REQUESTED"
    assert client.get("/api/v1/auth/me", headers=h).status_code == 200  # still active until an admin closes it
    n = db("SELECT count(*) FROM af_ops_records WHERE kind = 'EXCEPTION' AND data->>'category' = 'ACCOUNT_DELETION'")
    assert int(n[0]) >= 1


def test_staff_cannot_self_delete(client):
    tok = login(client, "ops@ambulancefirst.com", "Ops@123", "dashboard")["accessToken"]
    r = client.post("/api/v1/me/delete-account", headers={"Authorization": f"Bearer {tok}"},
                    json={"password": "Ops@123", "confirm": "DELETE"})
    assert r.status_code == 403
