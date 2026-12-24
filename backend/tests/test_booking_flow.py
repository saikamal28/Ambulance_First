from datetime import UTC, datetime, timedelta

TRANSPORT = {
    "serviceType": "ROAD", "requestedTier": "ALS", "priority": "HIGH", "isUrgent": True,
    "patient": {"name": "Ramesh Kumar", "age": 68, "gender": "Male", "conditionSummary": "Chest pain since morning",
                "mobility": "Stretcher Required", "breathingDifficulty": True},
    "pickup": {"address": "Plot 12, Road 3, Banjara Hills", "city": "Hyderabad", "landmark": "Near KBR Park",
               "lat": 17.4239, "lng": 78.4335, "contactPhone": "+91 98765 43210"},
    "destination": {"name": "Apollo Hospitals", "address": "Film Nagar, Jubilee Hills", "city": "Hyderabad",
                    "lat": 17.4156, "lng": 78.4125},
    "support": {"oxygenRequired": True, "oxygenMethod": "MASK", "paramedicRequired": True},
}


def patch(client, headers, b, changes, event=None):
    body = {"booking": changes, "baseRevision": b["revision"]}
    if event:
        body["event"] = event
    return client.patch(f"/api/v1/bookings/{b['id']}", json=body, headers=headers)


def ok(r):
    assert r.status_code in (200, 201), r.text
    return r.json()


def quote_for(version=1):
    return {"id": "client-side-id", "version": version, "status": "SENT", "tier": "ALS", "distanceKm": 3.2,
            "baseFare": 1500, "distanceFare": 400, "equipmentFare": 600, "subtotal": 2500, "taxPercent": 5,
            "taxAmount": 125, "total": 2625, "currency": "INR",
            "validUntil": (datetime.now(UTC) + timedelta(hours=2)).isoformat()}


def test_transport_booking_end_to_end(client, as_, db):
    # Customer creates
    b = ok(client.post("/api/v1/bookings", json={"booking": TRANSPORT}, headers=as_("customer")))
    assert b["status"] == "NEW" and b["reference"].startswith("AF-") and b["revision"] == 1
    assert b["customer"]["id"] == "CUS-1001" and b["intakeSource"] == "CUSTOMER_APP"
    assert b["patient"]["age"] == 68 and b["support"]["oxygenMethod"] == "MASK"
    assert b["events"][0]["type"] == "BOOKING_CREATED"

    # Ops cannot be skipped by the customer
    r = patch(client, as_("customer"), b, {"status": "QUOTE_SENT"})
    assert r.status_code == 403

    # Ops verifies and quotes
    b = ok(patch(client, as_("ops"), b, {"status": "READY_FOR_QUOTE"}))
    b = ok(patch(client, as_("ops"), b, {"status": "QUOTE_SENT", "confirmedTier": "ALS", "quote": quote_for()},
                 {"type": "QUOTE_SENT"}))
    assert b["quote"]["total"] == 2625 and b["quote"]["status"] == "SENT" and b["quote"]["id"] != "client-side-id"
    assert db(f"SELECT request_status, workflow_status FROM af_service_requests WHERE id = '{b['id']}'") == ["quoted|QUOTE_SENT"]

    # A driver may not touch the quote even if they could see the booking
    assert patch(client, as_("driver"), b, {"quote": {"total": 1}}).status_code == 404

    # Stale revision is refused
    stale = dict(b, revision=b["revision"] - 1)
    r = patch(client, as_("customer"), stale, {"status": "CUSTOMER_ACCEPTED"})
    assert r.status_code == 409 and r.json()["detail"]["code"] == "REVISION_CONFLICT"

    # Customer accepts
    b = ok(patch(client, as_("customer"), b, {"status": "CUSTOMER_ACCEPTED",
                                              "quote": {"status": "ACCEPTED", "decision": "ACCEPTED"}},
                 {"type": "QUOTE_ACCEPTED"}))
    assert b["quote"]["decision"] == "ACCEPTED"
    assert db(f"SELECT b.booking_status, b.accepted_quotation_id IS NOT NULL FROM af_bookings b WHERE request_id = '{b['id']}'") == ["confirmed|t"]

    # Operators allocate (supervisors too)
    alloc = {"vehicleId": "VEH-049", "vehicleNumber": "DEMO-049", "tier": "ALS", "driverId": "AF-DRV-049",
             "driverName": "Liam Scott", "allocatedAt": datetime.now(UTC).isoformat(), "allocatedBy": "x",
             "crewName": "Sarah Jenkins (Paramedic)"}
    b = ok(patch(client, as_("ops"), b, {"status": "ALLOCATED", "allocation": alloc}))
    assert b["allocation"]["driverId"] == "AF-DRV-049" and b["allocation"]["vehicleNumber"] == "DEMO-049"
    assert b["allocation"]["allocatedBy"] not in ("x", None)  # the server stamps who allocated

    # Only the allocated driver sees it, without the patient's name
    mine = ok(client.get("/api/v1/bookings", headers=as_("driver")))["bookings"]
    assert [x["id"] for x in mine] == [b["id"]]
    assert mine[0]["patient"]["name"] == "(hidden)" and "quote" not in mine[0]
    assert ok(client.get("/api/v1/bookings", headers=as_("driver2")))["bookings"] == []

    # Driver accepts and runs the trip
    d = mine[0]
    d = ok(patch(client, as_("driver"), d, {"status": "DRIVER_ASSIGNED",
                                            "allocation": {"driverResponse": "ACCEPTED"}, "trip": {"stage": "DISPATCHED"}}))
    assert d["allocation"]["driverResponse"] == "ACCEPTED" and d["trip"]["stage"] == "DISPATCHED"
    assert db("SELECT availability_status FROM af_drivers WHERE driver_code = 'AF-DRV-049'") == ["on_trip"]

    r = client.post("/api/v1/drivers/me/location", json={"lat": 17.42, "lng": 78.44, "speedKmh": 32},
                    headers=as_("driver"))
    assert r.status_code == 202 and r.json()["bookingId"] == d["id"]

    for status, stage in [("EN_ROUTE_PICKUP", "EN_ROUTE_PICKUP"), ("EN_ROUTE_PICKUP", "AT_PICKUP"),
                          ("PATIENT_ON_BOARD", "PATIENT_ON_BOARD"), ("PATIENT_ON_BOARD", "IN_TRANSIT"),
                          ("ARRIVED_DESTINATION", "ARRIVED_DESTINATION"), ("COMPLETED", "HANDOVER_COMPLETE")]:
        d = ok(patch(client, as_("driver"), d, {"status": status, "trip": {"stage": stage}}))
        if stage == "IN_TRANSIT":  # sent again without a change (older apps did, with every GPS fix): nothing is added
            again = ok(patch(client, as_("driver"), d, {"trip": {"stage": stage}}, {"type": f"TRIP_{stage}"}))
            assert again["revision"] == d["revision"] and len(again["events"]) == len(d["events"])
    assert d["status"] == "COMPLETED" and d["trip"]["lastLocation"]["lat"] == 17.42
    assert [m["label"] for m in d["trip"]["milestones"]][-1] == "HANDOVER_COMPLETE"
    assert db(f"SELECT request_status FROM af_service_requests WHERE id = '{d['id']}'") == ["completed"]
    assert db("SELECT availability_status FROM af_drivers WHERE driver_code = 'AF-DRV-049'") == ["available"]
    assert db("SELECT availability_status FROM af_ambulances WHERE vehicle_code = 'VEH-049'") == ["available"]
    assert db(f"""SELECT trip_status, arrived_at_destination_at IS NOT NULL FROM af_trips t JOIN af_bookings b
                  ON b.id = t.booking_id WHERE b.request_id = '{d['id']}'""") == ["completed|t"]

    # Completed bookings are final
    assert patch(client, as_("ops"), d, {"status": "CANCELLED"}).status_code == 403

    # Customer sees the whole story; Admin sees it without personal details
    full = ok(client.get(f"/api/v1/bookings/{d['id']}", headers=as_("customer")))
    assert full["patient"]["name"] == "Ramesh Kumar"
    types = [e["type"] for e in full["events"]]
    assert "QUOTE_ACCEPTED" in types and "BOOKING_CREATED" in types
    adm = ok(client.get(f"/api/v1/bookings/{d['id']}", headers=as_("admin")))
    assert adm["patient"]["name"] == "(hidden)" and adm["pickup"]["address"] == "" and adm["customer"]["phone"] == ""


def test_driver_decline_returns_booking_to_allocation(client, as_, db):
    b = ok(client.post("/api/v1/bookings", json={"booking": TRANSPORT}, headers=as_("customer")))
    b = ok(patch(client, as_("ops"), b, {"status": "QUOTE_SENT", "quote": quote_for()}))
    b = ok(patch(client, as_("customer"), b, {"status": "CUSTOMER_ACCEPTED", "quote": {"status": "ACCEPTED", "decision": "ACCEPTED"}}))
    alloc = {"vehicleId": "VEH-072", "vehicleNumber": "DEMO-072", "tier": "BLS", "driverId": "AF-DRV-072",
             "driverName": "Maya Patel", "allocatedAt": datetime.now(UTC).isoformat(), "allocatedBy": "x"}
    b = ok(patch(client, as_("supervisor"), b, {"status": "ALLOCATED", "allocation": alloc}))
    d = ok(client.get(f"/api/v1/bookings/{b['id']}", headers=as_("driver2")))
    d = ok(patch(client, as_("driver2"), d, {"status": "ALLOCATION_PENDING", "allocation": {"driverResponse": "DECLINED"}},
                 {"type": "DRIVER_DECLINED", "note": "Vehicle low on fuel"}))
    assert d["allocation"]["driverResponse"] == "DECLINED"
    assert ok(client.get("/api/v1/bookings", headers=as_("driver2")))["bookings"] == []
    assert db(f"""SELECT ta.assignment_status, ta.decline_reason FROM af_trip_assignments ta JOIN af_bookings b
                  ON b.id = ta.booking_id WHERE b.request_id = '{b['id']}'""") == ["rejected|Vehicle low on fuel"]
    # Supervisor reallocates to another crew
    s = ok(client.get(f"/api/v1/bookings/{b['id']}", headers=as_("supervisor")))
    alloc2 = dict(alloc, vehicleId="VEH-108", vehicleNumber="DEMO-108", tier="ALS", driverId="AF-DRV-108", driverName="Arjun Rao")
    s = ok(patch(client, as_("supervisor"), s, {"status": "ALLOCATED", "allocation": alloc2}))
    assert s["allocation"]["driverId"] == "AF-DRV-108" and "driverResponse" not in s["allocation"]


def test_customer_cancellation_goes_through_operations(client, as_, db):
    b = ok(client.post("/api/v1/bookings", json={"booking": TRANSPORT}, headers=as_("customer")))
    assert patch(client, as_("customer"), b, {"status": "CANCELLED"}).status_code == 403
    b = ok(patch(client, as_("customer"), b, {"cancellationReason": "Patient feeling better"},
                 {"type": "CANCELLATION_REQUESTED"}))
    assert b["status"] == "NEW"
    assert db("SELECT data->>'category', data->>'status' FROM af_ops_records "
              f"WHERE kind = 'EXCEPTION' AND request_id = '{b['id']}'") == ["CUSTOMER_CANCELLATION|OPEN"]
    b = ok(patch(client, as_("ops"), b, {"status": "CANCELLED"}))
    assert db(f"SELECT request_status, cancelled_by IS NOT NULL FROM af_service_requests WHERE id = '{b['id']}'") == ["cancelled|t"]


def test_ops_phone_intake_creates_customer(client, as_, db):
    body = dict(TRANSPORT, customer={"name": "Walk-in Caller", "phone": "+91 91234 56789"},
                caller={"name": "Walk-in Caller", "phone": "+91 91234 56789", "relationship": "Son"})
    b = ok(client.post("/api/v1/bookings", json={"booking": body}, headers=as_("ops")))
    assert b["intakeSource"] == "PHONE_CALL" and b["customer"]["name"] == "Walk-in Caller"
    assert b["caller"]["relationship"] == "Son"
    assert db("SELECT account_status FROM af_users WHERE phone = '+91 91234 56789'") == ["pending"]


def test_invalid_contract_is_rejected(client, as_):
    bad = dict(TRANSPORT, patient={"name": "X", "age": -3, "gender": "Unknown"})
    r = client.post("/api/v1/bookings", json={"booking": bad}, headers=as_("customer"))
    assert r.status_code == 422 and r.json()["detail"]["code"] == "CONTRACT_INVALID"


def test_home_care_pool_flow(client, as_, db):
    care = {"serviceType": "HOME_CARE", "requestedTier": "UNSURE", "priority": "MEDIUM", "isUrgent": False,
            "patient": {"name": "Lakshmi Devi", "age": 74, "gender": "Female"},
            "pickup": {"address": "Flat 402, Lake View Apts", "city": "Hyderabad", "landmark": "Jubilee Hills"},
            "care": {"category": "HOME_SERVICE", "serviceName": "Wound dressing", "routing": "PROVIDER_POOL",
                     "providerGroup": "nurse", "providerResponse": "PENDING", "visitDate": (datetime.now(UTC) + timedelta(days=5)).date().isoformat(),
                     "visitSlot": "10:00-12:00"}}
    b = ok(client.post("/api/v1/bookings", json={"booking": care}, headers=as_("customer")))
    assert b["status"] == "CARE_OFFERED" and b["serviceLine"] == "HOME_CARE"

    # nurse sees it, redacted until accepted; the doctor does not
    seen = ok(client.get("/api/v1/bookings", headers=as_("nurse")))["bookings"]
    offer = next(x for x in seen if x["id"] == b["id"])
    assert offer["patient"]["name"] == "(hidden)" and offer["pickup"]["address"] == "Jubilee Hills"
    assert all(x["id"] != b["id"] for x in ok(client.get("/api/v1/bookings", headers=as_("doctor")))["bookings"])

    # the nurse cannot rewrite the patient, but can accept
    assert patch(client, as_("nurse"), offer, {"patient": {"name": "Someone"}}).status_code == 403
    acc = ok(patch(client, as_("nurse"), offer, {"status": "CARE_SCHEDULED",
                                                 "care": {"providerResponse": "ACCEPTED", "visitSlot": "10:30-11:30"}}))
    assert acc["patient"]["name"] == "Lakshmi Devi"
    assert acc["care"]["providerId"] == "nurse-sunita-mathew" and acc["care"]["visitSlot"] == "10:30-11:30"
    assert db(f"SELECT booking_status FROM af_bookings WHERE request_id = '{b['id']}'") == ["assigned"]
    cust = ok(client.get(f"/api/v1/bookings/{b['id']}", headers=as_("customer")))
    assert cust["status"] == "CARE_SCHEDULED" and cust["care"]["providerName"].startswith("Nurse Sunita")


def test_directory_by_role(client, as_):
    staff = ok(client.get("/api/v1/directory", headers=as_("ops")))
    assert {v["id"] for v in staff["vehicles"]} >= {"VEH-049", "VEH-072", "VEH-108"}
    assert any(d["id"] == "AF-DRV-049" and d["vehicleId"] == "VEH-049" for d in staff["drivers"])
    cust = ok(client.get("/api/v1/directory", headers=as_("customer")))
    assert "drivers" not in cust and any(p["id"] == "nurse-sunita-mathew" for p in cust["providers"])


def test_pool_decline_keeps_offer_open_for_others(client, as_, db):
    care = {"serviceType": "HOME_CARE", "patient": {"name": "Asha", "age": 60, "gender": "Female"},
            "pickup": {"address": "H.No 5", "city": "Hyderabad"},
            "care": {"category": "HOME_SERVICE", "serviceName": "Injection", "routing": "PROVIDER_POOL",
                     "providerGroup": "nurse", "providerResponse": "PENDING"}}
    b = ok(client.post("/api/v1/bookings", json={"booking": care}, headers=as_("customer")))
    offer = ok(client.get(f"/api/v1/bookings/{b['id']}", headers=as_("nurse")))
    ok(patch(client, as_("nurse"), offer, {"care": {"providerResponse": "DECLINED", "providerDeclineReason": "Too far"}},
             {"type": "PROVIDER_DECLINED", "note": "Too far"}))
    assert db(f"SELECT provider_response FROM af_care_requests WHERE request_id = '{b['id']}'") == ["PENDING"]
    after = ok(client.get(f"/api/v1/bookings/{b['id']}", headers=as_("ops")))
    assert after["status"] == "CARE_OFFERED" and after["events"][-1]["type"] == "PROVIDER_DECLINED"


def test_quote_with_paise_is_rounded_not_refused(client, as_):
    b = ok(client.post("/api/v1/bookings", json={"booking": TRANSPORT}, headers=as_("customer")))
    b = ok(patch(client, as_("ops"), b, {"status": "READY_FOR_QUOTE"}))
    q = dict(quote_for(), distanceKm=248.9, distanceFare=6222.5, subtotal=7722.5, taxPercent=3, taxAmount=232, total=7954.5)
    b = ok(patch(client, as_("ops"), b, {"status": "QUOTE_SENT", "quote": q}, {"type": "QUOTE_SENT"}))
    assert b["status"] == "QUOTE_SENT" and b["quote"]["total"] in (7954, 7955)
    c = ok(client.get(f"/api/v1/bookings/{b['id']}", headers=as_("customer")))
    assert c["quote"]["status"] == "SENT"


def test_accepted_quote_cannot_be_sent_again(client, as_):
    b = ok(client.post("/api/v1/bookings", json={"booking": TRANSPORT}, headers=as_("customer")))
    b = ok(patch(client, as_("ops"), b, {"status": "QUOTE_SENT", "quote": quote_for()}))
    b = ok(patch(client, as_("customer"), b, {"status": "CUSTOMER_ACCEPTED", "quote": {"status": "ACCEPTED", "decision": "ACCEPTED"}}))
    r = patch(client, as_("ops"), b, {"status": "QUOTE_SENT", "quote": quote_for(version=2)})
    assert r.status_code == 409 and r.json()["detail"]["code"] == "QUOTE_ALREADY_ACCEPTED"
    r = patch(client, as_("ops"), b, {"quote": quote_for(version=2)})
    assert r.status_code == 409
