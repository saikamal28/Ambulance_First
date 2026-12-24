"""Document upload links are e-mailed to doctors and providers; e-mail links never use placeholder hosts."""
import re
import secrets
from datetime import UTC, datetime, timedelta

from app.config import Settings
from app.services.email import OUTBOX

from .test_booking_flow import ok
from .test_connected import PDF


def _app(subject_type: str, subject_id: str, name: str) -> dict:
    return {"id": "APP-T-" + secrets.token_hex(3), "subjectType": subject_type, "subjectId": subject_id,
            "subjectName": name, "status": "DRAFT",
            "link": {"token": "tok_" + secrets.token_hex(4), "status": "Not sent", "recipientName": name,
                     "expiryTime": (datetime.now(UTC) + timedelta(days=7)).strftime("%d %b %Y")},
            "documents": [{"id": "id1", "label": "Photo identity", "rule": "Required", "status": "Not uploaded",
                           "versions": []}],
            "history": []}


def _mailed_link() -> str:
    body = OUTBOX[-1].get_body(preferencelist=("plain",)).get_content()
    return re.search(r"https?://\S+/verify/(\S+)", body).group(0)


def test_doctor_gets_upload_link_by_email_and_uploads(client, as_, db):
    email = f"doc{secrets.token_hex(3)}@clinic.in"
    doc = ok(client.post("/api/v1/admin/professionals", json={"fullName": "Dr. Nainisha Rao", "professionalType": "doctor",
                                                               "email": email}, headers=as_("admin")))
    app = _app("Doctor", doc["id"], doc["fullName"])
    ok(client.post("/api/v1/ops/records", json={"records": [{"kind": "VERIFICATION_APPLICATION", "id": app["id"],
                                                             "data": app}]}, headers=as_("admin")))
    OUTBOX.clear()
    out = ok(client.post(f"/api/v1/admin/verification/{app['id']}/send-link", json={"actor": "Admin Name"},
                         headers=as_("admin")))
    assert out["emailed"] is True and out["to"] == email
    assert len(OUTBOX) == 1 and OUTBOX[0]["To"] == email and "Upload your documents" in OUTBOX[0]["Subject"]
    url = _mailed_link()
    assert url == out["url"] and "/verify/lnk_" in url and app["link"]["token"] not in url   # placeholder replaced
    token = url.rsplit("/", 1)[1]
    assert len(token) > 30

    # A reminder keeps the same link; customers and drivers may not send links
    again = ok(client.post(f"/api/v1/admin/verification/{app['id']}/send-link", json={}, headers=as_("admin")))
    assert again["url"] == url and again["link"]["attemptsCount"] == 2
    assert client.post(f"/api/v1/admin/verification/{app['id']}/send-link", json={}, headers=as_("customer")).status_code == 403

    view = ok(client.get(f"/api/v1/public/verification/{token}"))
    assert view["subjectName"] == "Dr. Nainisha Rao"
    up = client.post(f"/api/v1/public/verification/{token}/documents", data={"documentId": "id1"},
                     files={"file": ("aadhaar.pdf", PDF, "application/pdf")})
    assert up.status_code == 201, up.text
    saved = next(x["data"] for x in ok(client.get("/api/v1/ops/records?kind=VERIFICATION_APPLICATION",
                                                  headers=as_("admin")))["records"] if x["id"] == app["id"])
    assert saved["link"]["status"] in ("Opened", "In progress") and saved["documents"][0]["versions"]
    assert saved["history"][0]["action"] == "Verification Link E-mailed"
    assert db(f"SELECT count(*) FROM af_documents WHERE verification_ref = '{app['id']}' AND professional_id IS NOT NULL") == ["1"]


def test_care_provider_gets_upload_link(client, as_, db):
    email = f"centre{secrets.token_hex(3)}@rehab.in"
    prov = ok(client.post("/api/v1/admin/providers", json={"name": "Sunrise Rehab", "providerType": "REHABILITATION_CENTRE",
                                                           "group": "rehabilitation", "contactEmail": email},
                          headers=as_("admin")))
    app = _app("Provider", prov["uuid"], "Sunrise Rehab")
    ok(client.post("/api/v1/ops/records", json={"records": [{"kind": "VERIFICATION_APPLICATION", "id": app["id"],
                                                             "data": app}]}, headers=as_("admin")))
    OUTBOX.clear()
    out = ok(client.post(f"/api/v1/admin/verification/{app['id']}/send-link", json={}, headers=as_("admin")))
    assert out["to"] == email and OUTBOX[-1]["To"] == email
    token = _mailed_link().rsplit("/", 1)[1]
    up = client.post(f"/api/v1/public/verification/{token}/documents", data={"documentId": "id1"},
                     files={"file": ("pan.pdf", PDF, "application/pdf")})
    assert up.status_code == 201, up.text
    assert db(f"SELECT count(*) FROM af_documents WHERE verification_ref = '{app['id']}' AND provider_id IS NOT NULL") == ["1"]


def test_no_email_on_record_is_explained(client, as_):
    doc = ok(client.post("/api/v1/admin/professionals", json={"fullName": "Nurse Without Mail", "professionalType": "nurse"},
                         headers=as_("admin")))
    app = _app("Nurse", doc["id"], doc["fullName"])
    ok(client.post("/api/v1/ops/records", json={"records": [{"kind": "VERIFICATION_APPLICATION", "id": app["id"],
                                                             "data": app}]}, headers=as_("admin")))
    r = client.post(f"/api/v1/admin/verification/{app['id']}/send-link", json={}, headers=as_("admin"))
    assert r.status_code == 422 and "e-mail" in r.text


def test_placeholder_link_hosts_are_ignored():
    s = Settings(database_url="postgresql://u:p@h/db", jwt_secret="x" * 40,
                 password_reset_url="https://dashboard.example.com/reset-password", dashboard_url="http://192.168.1.20:5173/")
    assert s.reset_link_base == "http://192.168.1.20:5173/reset-password"
    assert s.verification_link_base == "http://192.168.1.20:5173/verify"
    s = Settings(database_url="postgresql://u:p@h/db", jwt_secret="x" * 40, dashboard_url="https://dashboard.example.com",
                 password_reset_url="")
    assert s.reset_link_base == "http://localhost:5173/reset-password"


def test_email_test_endpoint(client, as_):
    out = ok(client.post("/api/v1/admin/email/test", json={"to": "me@clinic.in"}, headers=as_("admin")))
    assert out["sent"] is True and out["resetLink"].endswith("/reset-password")
    assert client.post("/api/v1/admin/email/test", json={"to": "me@clinic.in"}, headers=as_("ops")).status_code == 403
