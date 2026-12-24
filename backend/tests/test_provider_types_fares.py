"""All six Home Care provider types are paid per visit: first-hour fare + extra-hour fare (migration 005)."""
import secrets

from .conftest import login
from .test_booking_flow import ok, patch
from .test_connected import PDF
from .test_verification_links import _app
from .test_visit_hours import ALL_WEEK

TYPES = ["doctor", "nurse", "lab_technician", "caregiver", "dietitian", "equipment_delivery"]
GROUPS = {"doctor": "doctor", "nurse": "nurse", "lab_technician": "lab", "caregiver": "attendant",
          "dietitian": "dietitian", "equipment_delivery": "equipment_delivery"}


def _provider(client, as_, ptype: str, name: str, first: int | None = None, extra: int | None = None):
    email = f"p{secrets.token_hex(4)}@care.in"
    body = {"fullName": name, "professionalType": ptype, "email": email}
    if first is not None:
        body["firstHourRupees"] = first
    if extra is not None:
        body["extraHourRupees"] = extra
    d = ok(client.post("/api/v1/admin/professionals", json=body, headers=as_("admin")))
    temp = d["credentials"]["temporaryPassword"]
    t = login(client, email, temp, "mobile")["accessToken"]
    assert client.post("/api/v1/auth/change-password", json={"currentPassword": temp, "newPassword": "MyOwn#Pass2026"},
                       headers={"Authorization": f"Bearer {t}"}).status_code == 204
    h = {"Authorization": f"Bearer {login(client, email, 'MyOwn#Pass2026', 'mobile')['accessToken']}"}
    ok(client.put(f"/api/v1/admin/professionals/{d['id']}", json={"verification": "verified"}, headers=as_("admin")))
    ok(client.put("/api/v1/providers/me/visit-hours", json={"slotMinutes": 60, "days": ALL_WEEK}, headers=h))
    return d, h




def test_admin_registers_all_six_types_with_fares(client, as_):
    made = {t: _provider(client, as_, t, f"Test {t} {secrets.token_hex(2)}", first=300 + i * 100)[0]
            for i, t in enumerate(TYPES)}
    for t, d in made.items():
        assert d["professionalType"] == t and d["firstHourRupees"] is not None
    assert made["doctor"]["extraHourRupees"] == 150   # not given: half of 300
    listed = {c["id"]: c for c in ok(client.get("/api/v1/public/home-clinicians"))["clinicians"]}
    for t, d in made.items():
        c = listed[d["id"]]
        assert c["group"] == GROUPS[t] and c["firstHourRupees"] == d["firstHourRupees"] and c["name"] == d["fullName"]
    fares = [c["firstHourRupees"] for c in ok(client.get("/api/v1/public/home-clinicians"))["clinicians"]]
    assert fares == sorted(fares)                      # cheapest first
    # A type the database does not know is refused
    assert client.post("/api/v1/admin/professionals", json={"fullName": "X Y", "professionalType": "astrologer"},
                       headers=as_("admin")).status_code == 422


def test_fare_on_upload_page_is_required_before_submit(client, as_):
    email = f"lab{secrets.token_hex(3)}@care.in"
    d = ok(client.post("/api/v1/admin/professionals", json={"fullName": "Kiran Lab", "professionalType": "lab_technician",
                                                            "email": email}, headers=as_("admin")))
    assert d["firstHourRupees"] is None
    app = _app("Lab Technician", d["id"], d["fullName"])
    ok(client.post("/api/v1/ops/records", json={"records": [{"kind": "VERIFICATION_APPLICATION", "id": app["id"],
                                                             "data": app}]}, headers=as_("admin")))
    token = app["link"]["token"]
    view = ok(client.get(f"/api/v1/public/verification/{token}"))
    assert view["asksFare"] is True and view["firstHourRupees"] is None
    up = client.post(f"/api/v1/public/verification/{token}/documents", data={"documentId": "id1"},
                     files={"file": ("id.pdf", PDF, "application/pdf")})
    assert up.status_code == 201, up.text
    r = client.post(f"/api/v1/public/verification/{token}/submit")
    assert r.status_code == 409 and r.json()["detail"]["code"] == "FARE_MISSING"
    assert client.put(f"/api/v1/public/verification/{token}/fare", json={"firstHourRupees": -5}).status_code == 422
    out = ok(client.put(f"/api/v1/public/verification/{token}/fare", json={"firstHourRupees": 350, "extraHourRupees": 120}))
    assert out["firstHourRupees"] == 350 and out["extraHourRupees"] == 120
    assert ok(client.post(f"/api/v1/public/verification/{token}/submit"))["status"] == "SUBMITTED"
    pro = next(p for p in ok(client.get("/api/v1/admin/professionals", headers=as_("admin")))["professionals"]
               if p["id"] == d["id"])
    assert pro["firstHourRupees"] == 350 and pro["extraHourRupees"] == 120
    # A link for an ambulance does not take a fare
    amb = _app("Ambulance", "AMB-X", "Ambulance X")
    ok(client.post("/api/v1/ops/records", json={"records": [{"kind": "VERIFICATION_APPLICATION", "id": amb["id"],
                                                             "data": amb}]}, headers=as_("admin")))
    assert client.put(f"/api/v1/public/verification/{amb['link']['token']}/fare",
                      json={"firstHourRupees": 1}).status_code == 409


def test_booked_hours_set_the_fare_and_admin_can_change_it(client, as_):
    d, h = _provider(client, as_, "caregiver", "Sunita Attendant", first=300, extra=150)
    c = next(x for x in ok(client.get("/api/v1/public/home-clinicians"))["clinicians"] if x["id"] == d["id"])
    day = sorted(c["slots"])[-1]
    b = ok(client.post("/api/v1/bookings", json={"booking": {
        "serviceType": "HOME_CARE", "requestedTier": "UNSURE", "priority": "MEDIUM", "isUrgent": False,
        "patient": {"name": "Lakshmi", "age": 81, "gender": "Female"},
        "pickup": {"address": "Flat 4, Road 1", "city": "Hyderabad"},
        "care": {"category": "HOME_SERVICE", "serviceName": "Trained Attendant at Home", "routing": "CUSTOMER_SELECTED",
                 "providerGroup": "attendant", "providerId": d["id"], "providerResponse": "PENDING",
                 "visitDate": day, "visitSlot": c["slots"][day][0], "visitHours": 4}}}, headers=as_("customer")))
    assert b["care"]["visitHours"] == 4 and b["care"]["fee"] == 300 + 3 * 150
    assert b["care"]["clinicianType"] == "caregiver"
    # The customer cannot change the fee afterwards
    r = patch(client, as_("customer"), b, {"care": {"fee": 10}})
    assert r.status_code in (403, 409, 422)
    # Admin changes the fare and the contact phone
    ok(client.put(f"/api/v1/admin/professionals/{d['id']}", json={"firstHourRupees": 400, "phone": "+91 90000 00001"},
                  headers=as_("admin")))
    pro = next(p for p in ok(client.get("/api/v1/admin/professionals", headers=as_("admin")))["professionals"]
               if p["id"] == d["id"])
    assert pro["firstHourRupees"] == 400 and pro["extraHourRupees"] == 150 and pro["phone"] == "+91 90000 00001"
    # The provider's own visit-hours save without a fare keeps it
    ok(client.put("/api/v1/providers/me/visit-hours", json={"slotMinutes": 60, "days": ALL_WEEK}, headers=h))
    assert ok(client.get("/api/v1/providers/me/visit-hours", headers=h))["feeRupees"] == 400


def test_admin_updates_operator_phone(client, as_):
    users = ok(client.get("/api/v1/admin/users", headers=as_("admin")))["users"]
    op = next(u for u in users if "OPERATOR" in (u.get("roles") or [u.get("role")]))
    ok(client.put(f"/api/v1/admin/users/{op['id']}/contact", json={"phone": "+91 98480 00000"}, headers=as_("admin")))
    assert client.put(f"/api/v1/admin/users/{op['id']}/contact", json={"phone": "1"}, headers=as_("ops")).status_code == 403
