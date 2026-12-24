import asyncio

from fastapi import APIRouter, HTTPException, WebSocket, WebSocketDisconnect

from ..db import engine
from ..deps import principal_from_token
from ..services.realtime import hub

router = APIRouter(tags=["realtime"])


@router.websocket("/api/v1/realtime")
async def realtime(ws: WebSocket):
    """Live updates. Connect with ?token=<access token> (browsers cannot set headers on a WebSocket).

    Server -> client: {"type": "hello"}, {"type": "booking.changed", "booking": {...}} (already filtered and
    redacted for the role), {"type": "location", "driverId", "bookingId", "lat", "lng", ...}, {"type": "pong"}.
    Client -> server: {"type": "ping"}. Reconnect with a fresh token when the socket closes with code 4401.
    """
    token = ws.query_params.get("token", "")
    try:
        async with engine().connect() as conn:
            p = await principal_from_token(conn, token)
    except HTTPException:
        await ws.close(code=4401)
        return
    if p.must_change_password:
        await ws.close(code=4403)   # change the one-time password first
        return
    await ws.accept()
    hub.add(ws, p)
    try:
        await ws.send_json({"type": "hello", "user": p.public()})
        while True:
            msg = await asyncio.wait_for(ws.receive_json(), timeout=120)
            if isinstance(msg, dict) and msg.get("type") == "ping":
                await ws.send_json({"type": "pong"})
    except (WebSocketDisconnect, asyncio.TimeoutError, ValueError, KeyError, RuntimeError):  # gone, silent or not JSON
        pass
    finally:
        hub.remove(ws)
