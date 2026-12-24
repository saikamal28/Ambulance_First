"""Push notifications through Firebase Cloud Messaging (HTTP v1).

Every in-app notification (af_notifications) is also pushed to the person's signed-in phones, so a
driver hears about a new trip with the app closed. The phone's FCM token is kept on its sign-in session
(af_refresh_tokens.push_token, migration 002); signing out stops pushes to that phone.

Sending happens after the transaction commits: notifications.py announces the new rows with pg_notify
and the realtime listener calls `push_notifications`. Several API workers all hear that message, so each
row is claimed once (delivery_status 'sent' -> 'delivered') and only the worker that claimed it sends.

Switched off (nothing is sent, nothing fails) until AF_FCM_PROJECT_ID and AF_FCM_SERVICE_ACCOUNT_FILE are set.
"""
import asyncio
import logging
import time

import httpx
from sqlalchemy import text

from ..config import get_settings
from ..db import engine

log = logging.getLogger("af.push")
_SCOPE = "https://www.googleapis.com/auth/firebase.messaging"
_token: tuple[str, float] | None = None
_lock = asyncio.Lock()


def configured() -> bool:
    s = get_settings()
    return bool(s.fcm_project_id and s.fcm_service_account_file)


async def _access_token() -> str:
    global _token
    async with _lock:
        if _token and _token[1] - 60 > time.time():
            return _token[0]
        from google.auth.transport.requests import Request
        from google.oauth2 import service_account

        creds = service_account.Credentials.from_service_account_file(get_settings().fcm_service_account_file,
                                                                      scopes=[_SCOPE])
        await asyncio.to_thread(creds.refresh, Request())
        _token = (creds.token, creds.expiry.timestamp() if creds.expiry else time.time() + 1800)
        return _token[0]


def _message(token: str, title: str, body: str, data: dict[str, str]) -> dict:
    return {"message": {
        "token": token,
        "notification": {"title": title, "body": body},
        "data": data,
        "android": {"priority": "high", "notification": {"channel_id": "af_alerts", "sound": "default"}},
        "apns": {"headers": {"apns-priority": "10"}, "payload": {"aps": {"sound": "default"}}},
    }}


async def send(tokens: list[tuple[str, str]], title: str, body: str, data: dict[str, str]) -> list[str]:
    """Send to (session id, token) pairs. Returns the session ids whose token FCM says is dead."""
    if not configured() or not tokens:
        return []
    url = f"https://fcm.googleapis.com/v1/projects/{get_settings().fcm_project_id}/messages:send"
    dead: list[str] = []
    try:
        bearer = await _access_token()
    except Exception:
        log.exception("FCM credentials could not be loaded")
        return []
    async with httpx.AsyncClient(timeout=10) as client:
        for session_id, token in tokens:
            try:
                r = await client.post(url, json=_message(token, title, body, data),
                                      headers={"Authorization": f"Bearer {bearer}"})
                if r.status_code == 404 or (r.status_code == 400 and "UNREGISTERED" in r.text):
                    dead.append(session_id)
                elif r.status_code >= 300:
                    log.warning("FCM answered %s: %s", r.status_code, r.text[:300])
            except httpx.HTTPError as e:
                log.warning("FCM send failed: %s", e)
    return dead


async def push_notifications(ids: list[str]) -> None:
    """Claim these af_notifications rows and push them. Called by the realtime listener after commit."""
    if not configured() or not ids:
        return
    async with engine().connect() as conn:
        rows = (await conn.execute(text("""
            UPDATE af_notifications SET delivery_status = 'delivered'
            WHERE id = ANY(CAST(:ids AS uuid[])) AND delivery_status = 'sent'
            RETURNING id, user_id, title, message, notification_type, related_entity_type, related_entity_id"""),
            {"ids": ids})).mappings().all()
        if not rows:
            await conn.commit()
            return
        users = list({r["user_id"] for r in rows})
        sessions = (await conn.execute(text("""
            SELECT id, user_id, push_token FROM af_refresh_tokens
            WHERE user_id = ANY(:u) AND token_type = 'refresh' AND push_token IS NOT NULL
              AND revoked_at IS NULL AND expires_at > now()
              AND NOT EXISTS (SELECT 1 FROM af_system_settings s WHERE s.setting_key = 'user.' || user_id || '.preferences'
                              AND s.setting_value->>'pushAlerts' = 'false')"""), {"u": users})).all()
        await conn.commit()
    by_user: dict = {}
    for sid, uid, tok in sessions:
        by_user.setdefault(uid, []).append((str(sid), tok))
    dead: list[str] = []
    for r in rows:
        data = {"type": r["notification_type"], "notificationId": str(r["id"])}
        if r["related_entity_id"]:
            data["entityType"] = r["related_entity_type"] or ""
            data["entityId"] = str(r["related_entity_id"])
        dead += await send(by_user.get(r["user_id"], []), r["title"], r["message"], data)
    if dead:
        async with engine().connect() as conn:
            await conn.execute(text("UPDATE af_refresh_tokens SET push_token = NULL WHERE id = ANY(CAST(:s AS uuid[]))"),
                               {"s": dead})
            await conn.commit()
