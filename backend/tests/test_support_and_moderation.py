"""Operations side of support tickets, fleet-wide review moderation, and the production settings guard."""
from app.config import Settings, production_problems

from .test_booking_flow import ok


def _ticket(client, h, subject="Ambulance was late"):
    r = client.post("/api/v1/me/support-tickets", json={"subject": subject, "description": "Waited 40 minutes",
                                                        "category": "service", "priority": "high"}, headers=h)
    assert r.status_code == 201, r.text
    return r.json()


def test_staff_ticket_workflow(client, as_, db):
    t = _ticket(client, as_("customer"))
    # Operations is notified of the new ticket
    assert db(f"SELECT count(*) FROM af_notifications WHERE related_entity_id = '{t['id']}' "
              "AND notification_type = 'SUPPORT_TICKET'")[0] != "0"
    # Staff list: filters and contact details (never in the customer's own view)
    active = ok(client.get("/api/v1/support-tickets?status=active", headers=as_("ops")))["tickets"]
    row = next(x for x in active if x["id"] == t["id"])
    assert row["customerPhone"] is not None or row["customerEmail"]
    assert "customerPhone" not in t
    assert all(x["id"] != t["id"] for x in ok(client.get("/api/v1/support-tickets?status=done",
                                                         headers=as_("ops")))["tickets"])
    # Take it on, then resolve: the customer is notified and sees Resolved
    r = client.patch(f"/api/v1/support-tickets/{t['id']}", json={"assignToMe": True, "status": "in_progress"},
                     headers=as_("ops"))
    assert r.status_code == 200, r.text
    assert r.json()["status"] == "in_progress" and r.json()["assignedTo"]
    mine = ok(client.get("/api/v1/support-tickets?mine=true", headers=as_("ops")))["tickets"]
    assert any(x["id"] == t["id"] for x in mine)
    r = client.patch(f"/api/v1/support-tickets/{t['id']}", json={"status": "resolved", "note": "Refund issued"},
                     headers=as_("ops"))
    assert r.json()["status"] == "resolved" and r.json()["resolvedAt"]
    assert db(f"SELECT count(*) FROM af_notifications WHERE related_entity_id = '{t['id']}' "
              "AND notification_type = 'SUPPORT_RESOLVED'") == ["1"]
    # A customer reply re-opens it; history records every change
    rep = client.post(f"/api/v1/me/support-tickets/{t['id']}/messages", json={"message": "Not received yet"},
                      headers=as_("customer"))
    assert rep.json()["status"] == "reopened" and rep.json()["resolvedAt"] is None
    assert int(db(f"SELECT count(*) FROM af_support_ticket_history WHERE ticket_id = '{t['id']}'")[0]) >= 4
    # Customers, drivers and providers cannot use the staff endpoints
    for who in ("customer", "driver", "doctor"):
        assert client.get("/api/v1/support-tickets", headers=as_(who)).status_code == 403
        assert client.patch(f"/api/v1/support-tickets/{t['id']}", json={"status": "closed"},
                            headers=as_(who)).status_code == 403
    assert client.patch(f"/api/v1/support-tickets/{t['id']}", json={"status": "bogus"},
                        headers=as_("ops")).status_code == 422
    assert client.patch(f"/api/v1/support-tickets/{t['id']}", json={}, headers=as_("ops")).status_code == 422


def test_staff_reply_notifies_customer(client, as_, db):
    t = _ticket(client, as_("customer"), "Invoice copy")
    client.post(f"/api/v1/me/support-tickets/{t['id']}/messages", json={"message": "Sent to your e-mail"},
                headers=as_("supervisor"))
    assert db(f"SELECT count(*) FROM af_notifications n JOIN af_users u ON u.id = n.user_id "
              f"WHERE n.related_entity_id = '{t['id']}' AND n.notification_type = 'SUPPORT_REPLY' "
              "AND u.email = 'customer@ambulancefirst.com'") == ["1"]
    # Another customer's ticket stays private
    assert client.post(f"/api/v1/me/support-tickets/{t['id']}/messages", json={"message": "x"},
                       headers=as_("driver")).status_code == 404


def test_fleet_review_list_is_staff_only(client, as_):
    r = ok(client.get("/api/v1/reviews?limit=50", headers=as_("ops")))
    assert isinstance(r["reviews"], list)
    for x in r["reviews"]:
        assert {"id", "rating", "bookingReference", "createdAt"} <= set(x)
    low = ok(client.get("/api/v1/reviews?maxRating=2", headers=as_("admin")))["reviews"]
    assert all(x["rating"] <= 2 for x in low)
    assert client.get("/api/v1/reviews", headers=as_("customer")).status_code == 403
    assert client.get("/api/v1/reviews", headers=as_("driver")).status_code == 403


def _settings(**kw):
    base = dict(database_url="postgresql://u:p@db.internal:5432/af", jwt_secret="x" * 40, _env_file=None)
    return Settings(**{**base, **kw})


def test_production_guard():
    assert production_problems(_settings()) == ([], [])  # development: no checks
    errors, _ = production_problems(_settings(environment="production"))
    text = " ".join(errors)
    assert "AF_CORS_ALLOW_LOCALHOST" in text and "AF_API_DOCS" in text and "AF_DASHBOARD_URL" in text
    errors, warnings = production_problems(_settings(
        environment="production", cors_allow_localhost=False, api_docs=False, email_backend="smtp",
        smtp_host="smtp.mail.in", dashboard_url="https://dash.ambulancefirst.in", storage_backend="s3",
        s3_bucket="af-docs", cors_origins=["https://dash.ambulancefirst.in"], redis_url="redis://r:6379/0"))
    assert errors == []
    assert any("OSM" in w or "osm" in w for w in warnings)
