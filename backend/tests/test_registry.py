import uuid

from .test_booking_flow import ok


def test_register_ambulance_and_driver_then_ops_sees_them(client, as_):
    reg = f"TS09AB{uuid.uuid4().hex[:4].upper()}"
    assert client.post("/api/v1/admin/ambulances", json={"registrationNumber": reg, "tier": "ALS"},
                       headers=as_("ops")).status_code == 403
    amb = ok(client.post("/api/v1/admin/ambulances", json={
        "registrationNumber": reg, "tier": "ALS", "baseLocation": "Madhapur", "baseCity": "Hyderabad",
        "hasOxygen": True, "vehicleCode": f"VEH-{reg[-4:]}"}, headers=as_("admin")))
    assert amb["verification"] == "pending" and amb["hasOxygen"] and amb["providerName"]
    assert client.post("/api/v1/admin/ambulances", json={"registrationNumber": reg.lower(), "tier": "BLS"},
                       headers=as_("admin")).status_code == 409

    email = f"drv-{uuid.uuid4().hex[:6]}@example.com"
    drv = ok(client.post("/api/v1/admin/drivers", json={
        "fullName": "Suresh Babu", "phone": "+91 90000 22222", "licenceNumber": "TS-DL-1", "ambulanceId": amb["id"],
        "email": email, "temporaryPassword": "Temp@12345"}, headers=as_("admin")))
    assert drv["ambulanceId"] == amb["id"] and drv["email"] == email and drv["completedTrips"] == 0

    # Verify both; the vehicle shows up for Operations with its driver
    ok(client.put(f"/api/v1/admin/ambulances/{amb['id']}", json={"verification": "verified", "availability": "available"},
                  headers=as_("admin")))
    ok(client.put(f"/api/v1/admin/drivers/{drv['id']}", json={"verification": "verified"}, headers=as_("admin")))
    d = ok(client.get("/api/v1/directory", headers=as_("ops")))
    assert any(v["vehicleNumber"] == reg for v in d["vehicles"])
    assert any(x["name"] == "Suresh Babu" and x["vehicleId"] == amb["id"] for x in d["drivers"])

    # The driver can sign in to the Driver app
    r = client.post("/api/v1/auth/login", json={"email": email, "password": "Temp@12345", "surface": "mobile"})
    assert r.status_code == 200, r.text and r.json()["user"]["role"] == "DRIVER"

    logs = ok(client.get("/api/v1/admin/audit-logs?entity=ambulance", headers=as_("admin")))["logs"]
    assert any(log["action"] == "AMBULANCE_REGISTERED" and log["actorName"] for log in logs)


def test_register_provider(client, as_):
    prv = ok(client.post("/api/v1/admin/providers", json={
        "name": "CarePlus Nursing", "providerType": "NURSING_AGENCY", "group": "nurse", "city": "Hyderabad"},
        headers=as_("admin")))
    assert prv["verification"] == "pending" and prv["careRequests"] == 0
    ok(client.put(f"/api/v1/admin/providers/{prv['uuid']}", json={"verification": "verified"}, headers=as_("admin")))
    names = [p["name"] for p in ok(client.get("/api/v1/directory", headers=as_("customer")))["providers"]]
    assert "CarePlus Nursing" in names
    assert isinstance(ok(client.get("/api/v1/admin/payments", headers=as_("admin")))["payments"], list)


def test_register_clinical_staff(client, as_):
    email = f"doc-{uuid.uuid4().hex[:6]}@example.com"
    doc = ok(client.post("/api/v1/admin/professionals", json={
        "fullName": "Dr. Kavya Rao", "professionalType": "doctor", "specialization": "Emergency medicine",
        "registrationNumber": "TSMC-1234", "email": email, "phone": "+91 90000 33333"}, headers=as_("admin")))
    assert doc["verification"] == "pending" and doc["email"] == email and doc["providerName"]
    assert client.post("/api/v1/admin/professionals", json={"fullName": "X Y", "professionalType": "nurse"},
                       headers=as_("ops")).status_code == 403
    ok(client.put(f"/api/v1/admin/professionals/{doc['id']}", json={"verification": "verified"}, headers=as_("admin")))
    rows = ok(client.get("/api/v1/admin/professionals", headers=as_("ops")))["professionals"]
    assert any(r["id"] == doc["id"] and r["verification"] == "verified" for r in rows)


def test_new_records_get_readable_codes(client, as_):
    d = ok(client.post("/api/v1/admin/drivers", json={"fullName": "Code Test", "phone": "+919800000999"},
                       headers=as_("admin")))
    assert d["id"].startswith("AF-DRV-") and len(d["id"]) <= 12
    a = ok(client.post("/api/v1/admin/ambulances", json={"registrationNumber": "TS09CODE1", "tier": "BLS"},
                       headers=as_("admin")))
    assert a["id"].startswith("AF-AMB-")
