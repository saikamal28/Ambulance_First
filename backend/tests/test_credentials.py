"""Accounts that an admin creates: one-time password shown once and e-mailed, forced change at first sign-in,
reset / resend credentials."""
import secrets

from app.services.email import OUTBOX
from tests.conftest import login
from tests.test_booking_flow import ok


def _email(tag: str) -> str:
    return f"{tag}.{secrets.token_hex(3)}@example.com"


def _first_sign_in(client, email: str, password: str, surface: str) -> dict:
    """Sign in with the one-time password, prove the API is locked, change it, sign in again."""
    s = login(client, email, password, surface)
    assert s["user"]["mustChangePassword"] is True
    h = {"Authorization": f"Bearer {s['accessToken']}"}
    r = client.get("/api/v1/bookings", headers=h)
    assert r.status_code == 403 and r.json()["detail"]["code"] == "PASSWORD_CHANGE_REQUIRED"
    assert ok(client.get("/api/v1/auth/me", headers=h))["mustChangePassword"] is True
    same = client.post("/api/v1/auth/change-password", json={"currentPassword": password, "newPassword": password},
                       headers=h)
    assert same.status_code == 400
    assert client.post("/api/v1/auth/change-password", json={"currentPassword": password, "newPassword": "MyOwn#Pass2026"},
                       headers=h).status_code == 204
    s2 = login(client, email, "MyOwn#Pass2026", surface)
    assert s2["user"]["mustChangePassword"] is False
    assert client.post("/api/v1/auth/login", json={"email": email, "password": password, "surface": surface}).status_code == 401
    return s2


def test_operator_gets_one_time_password_and_must_change_it(client, as_):
    email = _email("operator")
    before = len(OUTBOX)
    out = ok(client.post("/api/v1/admin/users", json={"fullName": "Neha Rao", "email": email, "role": "OPERATOR"},
                         headers=as_("admin")))
    cred = out["credentials"]
    assert cred["email"] == email and cred["emailed"] is True and cred["signInAt"].endswith("/staff/sign-in")
    assert len(OUTBOX) == before + 1 and cred["temporaryPassword"] in OUTBOX[-1].get_body(("plain",)).get_content()
    s = _first_sign_in(client, email, cred["temporaryPassword"], "dashboard")
    assert client.get("/api/v1/bookings", headers={"Authorization": f"Bearer {s['accessToken']}"}).status_code == 200


def test_driver_registration_creates_driver_app_login(client, as_):
    email = _email("driver")
    d = ok(client.post("/api/v1/admin/drivers", json={"fullName": "Ravi Teja", "phone": "+919800000111", "email": email},
                       headers=as_("admin")))
    assert d["email"] == email and d["userId"] and d["credentials"]["signInAt"] == "the Ambulance First mobile app"
    s = _first_sign_in(client, email, d["credentials"]["temporaryPassword"], "mobile")
    assert s["user"]["role"] == "DRIVER" and s["user"]["subjectId"] == d["id"]
    # listing never shows a password
    listed = next(x for x in ok(client.get("/api/v1/admin/drivers", headers=as_("admin")))["drivers"] if x["id"] == d["id"])
    assert "credentials" not in listed


def test_existing_driver_without_login_gets_one(client, as_):
    d = ok(client.post("/api/v1/admin/drivers", json={"fullName": "Kiran Das", "phone": "+919800000222"},
                       headers=as_("admin")))
    assert d["email"] is None and "credentials" not in d
    email = _email("kiran")
    d2 = ok(client.put(f"/api/v1/admin/drivers/{d['id']}", json={"email": email}, headers=as_("admin")))
    assert d2["email"] == email and d2["credentials"]["temporaryPassword"]
    login(client, email, d2["credentials"]["temporaryPassword"], "mobile")


def test_clinician_gets_provider_app_login(client, as_):
    email = _email("doctor")
    pro = ok(client.post("/api/v1/admin/professionals", json={"fullName": "Dr. Asha Menon", "professionalType": "doctor",
                                                              "email": email, "phone": "+919800000333"},
                         headers=as_("admin")))
    s = _first_sign_in(client, email, pro["credentials"]["temporaryPassword"], "mobile")
    assert s["user"]["role"] == "PROVIDER" and s["user"]["providerRole"] == "doctor"


def test_reset_credentials(client, as_):
    email = _email("reset")
    d = ok(client.post("/api/v1/admin/drivers", json={"fullName": "Sanjay P", "phone": "+919800000444", "email": email},
                       headers=as_("admin")))
    first = d["credentials"]["temporaryPassword"]
    s = _first_sign_in(client, email, first, "mobile")
    out = ok(client.post(f"/api/v1/admin/users/{d['userId']}/reset-credentials", headers=as_("admin")))["credentials"]
    assert out["temporaryPassword"] != first and out["emailed"] is True
    # old sessions end, the old password stops working, the new one must be changed
    assert client.post("/api/v1/auth/refresh", json={"refreshToken": s["refreshToken"]}).status_code == 401
    assert client.post("/api/v1/auth/login", json={"email": email, "password": "MyOwn#Pass2026",
                                                   "surface": "mobile"}).status_code == 401
    _first_sign_in(client, email, out["temporaryPassword"], "mobile")
    me = ok(client.get("/api/v1/auth/me", headers=as_("admin")))
    assert client.post(f"/api/v1/admin/users/{me['id']}/reset-credentials", headers=as_("admin")).status_code == 409
    assert client.post(f"/api/v1/admin/users/{d['userId']}/reset-credentials", headers=as_("ops")).status_code == 403
