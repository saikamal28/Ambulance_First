"""Users never see internal errors: an unexpected failure returns a short message with a reference, no stack trace,
and the API explorer can be switched off for production. Errors from the apps are accepted and rate-limited."""
from fastapi.testclient import TestClient


def test_unexpected_error_is_hidden_and_logged(client, caplog):
    from app.main import create_app
    app = create_app()

    @app.get("/boom")
    async def boom():
        raise RuntimeError("secret detail: password=hunter2 at /srv/app/x.py line 42")

    # No "with": the app's start-up (database, realtime) is not needed and already runs in the shared client.
    r = TestClient(app, raise_server_exceptions=False).get("/boom")
    assert r.status_code == 500
    body = r.json()["detail"]
    assert body["code"] == "SERVER_ERROR" and len(body["reference"]) == 10
    assert "hunter2" not in r.text and "Traceback" not in r.text and "x.py" not in r.text
    assert any(body["reference"] in rec.getMessage() for rec in caplog.records)  # the team can find it in the log


def test_api_docs_can_be_switched_off(client, monkeypatch):
    from app.config import get_settings
    from app.main import create_app
    monkeypatch.setenv("AF_API_DOCS", "false")
    get_settings.cache_clear()
    try:
        c = TestClient(create_app())
        assert c.get("/docs").status_code == 404 and c.get("/openapi.json").status_code == 404
    finally:
        monkeypatch.delenv("AF_API_DOCS")
        get_settings.cache_clear()


def test_client_errors_are_accepted_and_limited(client, caplog):
    body = {"app": "dashboard", "message": "TypeError: x is undefined", "url": "/ops/dashboard", "platform": "web"}
    codes = [client.post("/api/v1/public/client-errors", json=body).status_code for _ in range(25)]
    assert set(codes) == {204}  # always quiet for the app; only the first 20 a minute reach the log
    logged = [r for r in caplog.records if r.name == "af.client"]
    assert 1 <= len(logged) <= 20
    assert client.post("/api/v1/public/client-errors", json={**body, "message": "x" * 5000}).status_code == 422
