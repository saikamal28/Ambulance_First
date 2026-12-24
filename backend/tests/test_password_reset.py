import re

from app.services.email import OUTBOX
from tests.conftest import login


def _link_token() -> str:
    body = OUTBOX[-1].get_body(preferencelist=("plain",)).get_content()
    m = re.search(r"https://dash\.test/reset-password\?token=([\w-]+)", body)
    assert m, body
    return m.group(1)


def test_forgot_and_reset_password(client):
    OUTBOX.clear()
    r = client.post("/api/v1/auth/forgot-password", json={"email": "Dietitian@AmbulanceFirst.com"})
    assert r.status_code == 202
    assert len(OUTBOX) == 1 and OUTBOX[0]["To"] == "dietitian@ambulancefirst.com"
    token = _link_token()

    check = client.get("/api/v1/auth/reset-password/check", params={"token": token}).json()
    assert check == {"valid": True, "email": "di***@ambulancefirst.com"}

    old_session = login(client, "dietitian@ambulancefirst.com", "Provider@123", "mobile")
    assert client.post("/api/v1/auth/reset-password", json={"token": token, "newPassword": "NewPass#2026"}).status_code == 204

    # old password and old sessions are gone, new password works, link is single-use
    bad = client.post("/api/v1/auth/login", json={"email": "dietitian@ambulancefirst.com", "password": "Provider@123",
                                                  "surface": "mobile"})
    assert bad.status_code == 401
    assert client.post("/api/v1/auth/refresh", json={"refreshToken": old_session["refreshToken"]}).status_code == 401
    login(client, "dietitian@ambulancefirst.com", "NewPass#2026", "mobile")
    again = client.post("/api/v1/auth/reset-password", json={"token": token, "newPassword": "Another#2026"})
    assert again.status_code == 400 and again.json()["detail"]["code"] == "RESET_LINK_INVALID"
    assert client.get("/api/v1/auth/reset-password/check", params={"token": token}).json() == {"valid": False}


def test_unknown_email_gets_same_answer_and_no_mail(client):
    OUTBOX.clear()
    known = client.post("/api/v1/auth/forgot-password", json={"email": "attendant@ambulancefirst.com"})
    unknown = client.post("/api/v1/auth/forgot-password", json={"email": "nobody@ambulancefirst.com"})
    assert known.status_code == unknown.status_code == 202
    assert known.json() == unknown.json()
    assert [m["To"] for m in OUTBOX] == ["attendant@ambulancefirst.com"]


def test_reset_requests_are_rate_limited(client):
    OUTBOX.clear()
    for _ in range(5):
        assert client.post("/api/v1/auth/forgot-password", json={"email": "equipment@ambulancefirst.com"}).status_code == 202
    assert len(OUTBOX) == 3


def test_phone_booked_customer_claims_account_by_reset(client, as_):
    # Operations books for someone by phone, with their e-mail; that creates a pending account with no password
    from tests.test_booking_flow import TRANSPORT
    body = dict(TRANSPORT, customer={"name": "Farah Ali", "phone": "+91 95555 00000", "email": "farah@example.com"})
    assert client.post("/api/v1/bookings", json={"booking": body}, headers=as_("ops")).status_code == 201

    # Registering with that e-mail points them to "Forgot password"
    r = client.post("/api/v1/auth/register", json={"fullName": "Farah Ali", "email": "farah@example.com",
                                                   "phone": "+91 95555 00000", "password": "Farah#2026"})
    assert r.status_code == 409 and r.json()["detail"]["code"] == "ACCOUNT_NEEDS_PASSWORD"

    OUTBOX.clear()
    client.post("/api/v1/auth/forgot-password", json={"email": "farah@example.com"})
    assert client.post("/api/v1/auth/reset-password", json={"token": _link_token(), "newPassword": "Farah#2026"}).status_code == 204
    me = login(client, "farah@example.com", "Farah#2026", "mobile")
    mine = client.get("/api/v1/bookings", headers={"Authorization": f"Bearer {me['accessToken']}"}).json()["bookings"]
    assert len(mine) == 1 and mine[0]["customer"]["name"] == "Farah Ali"


def test_reset_links_and_sessions_do_not_mix(client):
    """Both live in af_refresh_tokens; each endpoint only accepts its own token_type."""
    OUTBOX.clear()
    client.post("/api/v1/auth/forgot-password", json={"email": "rehab@ambulancefirst.com"})
    token = _link_token()
    assert client.post("/api/v1/auth/refresh", json={"refreshToken": token}).status_code == 401
    session = login(client, "rehab@ambulancefirst.com", "Provider@123", "mobile")
    assert client.get("/api/v1/auth/reset-password/check",
                      params={"token": session["refreshToken"]}).json() == {"valid": False}
    # signing out does not use up the e-mailed link
    client.post("/api/v1/auth/logout", json={"refreshToken": token})
    assert client.get("/api/v1/auth/reset-password/check", params={"token": token}).json()["valid"] is True
