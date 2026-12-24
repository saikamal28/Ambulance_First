from tests.conftest import login


def test_login_returns_role_and_subject(client):
    out = login(client, "driver@ambulancefirst.com", "Driver@123", "mobile")
    assert out["user"]["role"] == "DRIVER"
    assert out["user"]["subjectId"] == "AF-DRV-049"
    assert out["tokenType"] == "Bearer" and out["expiresIn"] > 0


def test_registrar_and_provider_roles(client):
    assert login(client, "registrar@ambulancefirst.com", "Admin@123", "dashboard")["user"]["role"] == "REGISTRAR"
    nurse = login(client, "nurse@ambulancefirst.com", "Provider@123", "mobile")["user"]
    assert nurse["role"] == "PROVIDER" and nurse["providerRole"] == "nurse" and nurse["subjectId"] == "nurse-sunita-mathew"


def test_wrong_password_and_unknown_email_look_the_same(client):
    a = client.post("/api/v1/auth/login", json={"email": "ops@ambulancefirst.com", "password": "nope", "surface": "dashboard"})
    b = client.post("/api/v1/auth/login", json={"email": "ghost@ambulancefirst.com", "password": "nope", "surface": "dashboard"})
    assert a.status_code == b.status_code == 401
    assert a.json() == b.json()


def test_wrong_surface_is_refused_with_a_hint(client):
    r = client.post("/api/v1/auth/login", json={"email": "ops@ambulancefirst.com", "password": "Ops@123", "surface": "mobile"})
    assert r.status_code == 403
    assert r.json()["detail"]["code"] == "WRONG_SURFACE"


def test_lockout_after_repeated_failures(client):
    body = {"email": "lahari@ambulancefirst.com", "password": "wrong", "surface": "dashboard"}
    for _ in range(5):
        assert client.post("/api/v1/auth/login", json=body).status_code == 401
    good = {**body, "password": "Ops@123"}
    assert client.post("/api/v1/auth/login", json=good).status_code == 401  # locked even with the right password


def test_refresh_rotates_and_reuse_ends_all_sessions(client):
    first = login(client, "arjun.driver@ambulancefirst.com", "Driver@123", "mobile")
    r = client.post("/api/v1/auth/refresh", json={"refreshToken": first["refreshToken"]})
    assert r.status_code == 200
    second = r.json()
    assert second["refreshToken"] != first["refreshToken"]
    # replaying the old token is treated as theft: both tokens die
    assert client.post("/api/v1/auth/refresh", json={"refreshToken": first["refreshToken"]}).status_code == 401
    assert client.post("/api/v1/auth/refresh", json={"refreshToken": second["refreshToken"]}).status_code == 401


def test_register_customer_then_me(client):
    r = client.post("/api/v1/auth/register", json={"fullName": "Kavya Reddy", "email": "Kavya@Example.com",
                                                   "phone": "+91 90000 11111", "password": "Str0ngPass!"})
    assert r.status_code == 201, r.text
    me = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {r.json()['accessToken']}"})
    assert me.json()["email"] == "kavya@example.com" and me.json()["role"] == "CUSTOMER"
    dup = client.post("/api/v1/auth/register", json={"fullName": "Kavya R", "email": "kavya@example.com",
                                                     "phone": "+91 90000 11111", "password": "Str0ngPass!"})
    assert dup.status_code == 409


def test_requests_without_token_are_rejected(client):
    assert client.get("/api/v1/bookings").status_code == 401
    assert client.get("/api/v1/bookings", headers={"Authorization": "Bearer junk"}).status_code == 401


def _forget_failures(throttle):
    if throttle.live_location.configured():
        import redis
        from app.config import get_settings
        redis.from_url(get_settings().redis_url).delete("af:loginfail:testclient")


def test_many_failed_sign_ins_from_one_address_get_429(client, monkeypatch):
    from app.config import get_settings
    from app.services import throttle
    monkeypatch.setattr(get_settings(), "login_ip_max_failures", 3)
    monkeypatch.setattr(throttle, "_local", {})
    _forget_failures(throttle)
    for i in range(3):  # different accounts each time: per-account lockout never trips
        r = client.post("/api/v1/auth/login", json={"email": f"guess{i}@ambulancefirst.com", "password": "x", "surface": "mobile"})
        assert r.status_code == 401
    r = client.post("/api/v1/auth/login", json={"email": "driver@ambulancefirst.com", "password": "Driver@123", "surface": "mobile"})
    assert r.status_code == 429 and r.json()["detail"]["code"] == "TOO_MANY_ATTEMPTS" and int(r.headers["Retry-After"]) > 0
    monkeypatch.setattr(throttle, "_local", {})
    _forget_failures(throttle)
