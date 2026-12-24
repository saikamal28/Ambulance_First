"""A doctor sets home visit hours; once verified they appear for customers and can be booked by name."""
import secrets
from datetime import date, timedelta

from .conftest import login
from .test_booking_flow import ok


def _new_doctor(client, as_, *, verified: bool):
    email = f"dr{secrets.token_hex(3)}@clinic.in"
    d = ok(client.post("/api/v1/admin/professionals", json={"fullName": "Dr. Nainisha Rao", "professionalType": "doctor",
                                                            "email": email, "specialization": "General medicine"},
                       headers=as_("admin")))
    temp = d["credentials"]["temporaryPassword"]
    t = login(client, email, temp, "mobile")["accessToken"]
    assert client.post("/api/v1/auth/change-password", json={"currentPassword": temp, "newPassword": "MyOwn#Pass2026"},
                       headers={"Authorization": f"Bearer {t}"}).status_code == 204
    h = {"Authorization": f"Bearer {login(client, email, 'MyOwn#Pass2026', 'mobile')['accessToken']}"}
    if verified:
        ok(client.put(f"/api/v1/admin/professionals/{d['id']}", json={"verification": "verified"}, headers=as_("admin")))
    return d, h


def _listed(client, as_, hid) -> dict | None:
    return next((c for c in ok(client.get("/api/v1/public/home-clinicians"))["clinicians"]
                 if c["id"] == hid), None)


SOON = date.today() + timedelta(days=5)          # visits must be in the future
SOON_LABEL = f"{SOON:%b} {SOON.day}"               # "Dec 16", as older apps wrote it
ALL_WEEK = {d: [{"start": "08:00", "end": "20:00"}] for d in ("mon", "tue", "wed", "thu", "fri", "sat", "sun")}


def test_unverified_doctor_is_not_listed_and_is_told_why(client, as_):
    d, h = _new_doctor(client, as_, verified=False)
    out = ok(client.put("/api/v1/providers/me/visit-hours", json={"slotMinutes": 60, "days": ALL_WEEK}, headers=h))
    assert out["visibleToCustomers"] is False and "verification" in out["reason"]
    assert _listed(client, as_, d["id"]) is None


def test_verified_doctor_with_hours_is_listed_and_bookable(client, as_, db):
    d, h = _new_doctor(client, as_, verified=True)
    assert _listed(client, as_, d["id"]) is None                       # no hours yet
    bad = client.put("/api/v1/providers/me/visit-hours", json={"days": {"mon": [{"start": "12:00", "end": "09:00"}]}},
                     headers=h)
    assert bad.status_code == 422
    out = ok(client.put("/api/v1/providers/me/visit-hours", json={"slotMinutes": 60, "days": ALL_WEEK}, headers=h))
    assert out["visibleToCustomers"] is False and "fare" in out["reason"]   # no fare yet: customers must see a price
    assert _listed(client, as_, d["id"]) is None
    out = ok(client.put("/api/v1/providers/me/visit-hours", json={"slotMinutes": 60, "days": ALL_WEEK, "feeRupees": 900},
                        headers=h))
    assert out["visibleToCustomers"] is True and out["availability"] == "available"
    assert out["feeRupees"] == 900 and out["extraHourRupees"] == 450       # extra hour defaults to half
    assert ok(client.get("/api/v1/providers/me/visit-hours", headers=h))["days"]["mon"] == [{"start": "08:00", "end": "20:00"}]

    c = _listed(client, as_, d["id"])
    assert c and c["name"] == "Dr. Nainisha Rao" and c["city"]
    days = sorted(c["slots"])
    assert len(days) >= 6 and c["slots"][days[-1]][0] == "08:00 AM" and c["slots"][days[-1]][-1] == "07:00 PM"

    # The customer books that doctor by name; the visit goes to the doctor's provider
    day = days[-1]
    b = ok(client.post("/api/v1/bookings", json={"booking": {
        "serviceType": "HOME_CARE", "requestedTier": "UNSURE", "priority": "MEDIUM", "isUrgent": False,
        "patient": {"name": "Ravi", "age": 60, "gender": "Male"},
        "pickup": {"address": "Plot 3, Banjara Hills", "city": "Hyderabad"},
        "care": {"category": "HOME_SERVICE", "serviceName": "Doctor home visit", "routing": "CUSTOMER_SELECTED",
                 "providerGroup": "doctor", "providerId": d["id"], "providerResponse": "PENDING", "visitDate": day,
                 "visitSlot": c["slots"][day][0]}}}, headers=as_("customer")))
    assert db(f"""SELECT cr.selected_provider_id = h.provider_id FROM af_care_requests cr, af_healthcare_professionals h
                  WHERE cr.request_id = '{b['id']}' AND h.id = '{d['id']}'""") == ["t"]
    assert any(x["id"] == b["id"] for x in ok(client.get("/api/v1/bookings", headers=h))["bookings"])

    # Marked unavailable: off the list
    ok(client.put(f"/api/v1/admin/professionals/{d['id']}", json={"availability": "unavailable"}, headers=as_("admin")))
    assert _listed(client, as_, d["id"]) is None


def test_visit_hours_need_a_clinician(client, as_):
    assert client.get("/api/v1/providers/me/visit-hours", headers=as_("customer")).status_code == 403


def _home_visit(when):
    return {"booking": {
        "serviceType": "HOME_CARE", "requestedTier": "UNSURE", "priority": "MEDIUM", "isUrgent": False,
        "scheduledAt": when,
        "patient": {"name": "Ravi", "age": 60, "gender": "Male"},
        "pickup": {"address": "Plot 3, Banjara Hills", "city": "Hyderabad"},
        "care": {"category": "HOME_SERVICE", "serviceName": "Doctor home visit", "routing": "PROVIDER_POOL",
                 "providerGroup": "doctor", "providerResponse": "PENDING", "visitSlot": "10:00 AM"}}}


def test_visit_time_iso_and_old_slot_labels_are_saved_in_india_time(client, as_, db):
    """Older Customer app builds sent the slot label ("Dec 16 at 10:00 AM") as scheduledAt, which gave a 500."""
    for when in (f"{SOON}T10:00:00+05:30", f"{SOON_LABEL} at 10:00 AM"):
        b = ok(client.post("/api/v1/bookings", json=_home_visit(when), headers=as_("customer")))
        got = db(f"SELECT to_char(scheduled_for AT TIME ZONE 'Asia/Kolkata', 'MM-DD HH24:MI') FROM af_service_requests "
                 f"WHERE id = '{b['id']}'")
        assert got == [f"{SOON:%m-%d} 10:00"], (when, got)


def test_unreadable_visit_time_is_a_422_not_a_500(client, as_):
    r = client.post("/api/v1/bookings", json=_home_visit("Morning (8 AM – 12 PM)"), headers=as_("customer"))
    assert r.status_code == 422 and "INVALID_DATETIME" in r.text


def test_old_visit_date_label_is_read(client, as_, db):
    body = _home_visit(f"{SOON}T10:00:00+05:30")
    body["booking"]["care"]["visitDate"] = SOON_LABEL
    b = ok(client.post("/api/v1/bookings", json=body, headers=as_("customer")))
    assert ok(client.get(f"/api/v1/bookings/{b['id']}", headers=as_("customer")))["care"]["visitDate"] == SOON.isoformat()


def test_visit_fee_is_listed_and_put_on_the_booking(client, as_):
    d, h = _new_doctor(client, as_, verified=True)
    ok(client.put("/api/v1/providers/me/visit-hours", json={"slotMinutes": 60, "feeRupees": 700, "days": ALL_WEEK},
                  headers=h))
    c = _listed(client, as_, d["id"])
    assert c["feeRupees"] == 700
    body = _home_visit(f"{SOON}T10:00:00+05:30")
    body["booking"]["care"] |= {"routing": "CUSTOMER_SELECTED", "providerId": d["id"]}
    b = ok(client.post("/api/v1/bookings", json=body, headers=as_("customer")))
    got = ok(client.get(f"/api/v1/bookings/{b['id']}", headers=h))
    assert got["care"]["fee"] == 700
