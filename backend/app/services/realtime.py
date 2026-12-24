"""Realtime fan-out over WebSockets, driven by PostgreSQL LISTEN/NOTIFY.

Writers call pg_notify('af_events', {...}) inside their transaction, so a message is only sent after the
change is committed. Every API process LISTENs on its own connection and pushes to its own sockets, so
this works with several uvicorn workers or servers.

Driver GPS is the exception when AF_REDIS_URL is set: fixes are published on the Redis channel af:locations
(see live_location.py) so they never touch PostgreSQL, and each process subscribes to it here.
"""
import asyncio
import contextlib
import json
import logging
from collections.abc import Iterable
from uuid import UUID

import asyncpg
from fastapi import WebSocket
from sqlalchemy import text

from ..config import get_settings
from ..db import engine
from ..dburl import connect_args
from ..principal import Principal
from ..roles import STAFF_ROLES
from . import contract as C
from . import live_location, push
from .bookings import NOTIFY_CHANNEL, load_one

log = logging.getLogger("af.realtime")

LISTEN_CHECK_SECONDS = 5
SEND_SECONDS = 5
ACCOUNT_CHECK_SECONDS = 60


class Client:
    """One open socket with its own outgoing messages, so a phone that lost its signal holds up nobody else.
    A newer position of the same ambulance (or a newer copy of the same booking) replaces one still waiting."""

    def __init__(self, hub: "Hub", ws: WebSocket, p: Principal) -> None:
        self.ws, self.p = ws, p
        self._hub = hub
        self._waiting: dict[object, str] = {}
        self._wake = asyncio.Event()
        self._task = asyncio.create_task(self._run())

    def put(self, text: str, key: object = None) -> None:
        self._waiting[key or object()] = text
        self._wake.set()

    async def _run(self) -> None:
        try:
            while True:
                await self._wake.wait()
                self._wake.clear()
                batch, self._waiting = self._waiting, {}
                for message in batch.values():
                    async with asyncio.timeout(SEND_SECONDS):
                        await self.ws.send_text(message)
        except asyncio.CancelledError:
            raise
        except Exception:  # gone, or not reading for SEND_SECONDS
            await self._hub.drop(self)

    def stop(self) -> None:
        if self._task is not asyncio.current_task():
            self._task.cancel()


def _text(data: dict) -> str:
    return json.dumps(data, separators=(",", ":"), ensure_ascii=False)


class Hub:
    def __init__(self) -> None:
        self._clients: dict[WebSocket, Client] = {}
        # Who gets what, so one GPS fix does not have to look at every open socket.
        self._staff: set[Client] = set()
        self._by_user: dict[str, set[Client]] = {}
        self._by_driver: dict[str, set[Client]] = {}
        self._listener: asyncpg.Connection | None = None
        self._bookings: asyncio.Queue[str] = asyncio.Queue()
        self._bookings_waiting: set[str] = set()
        self._tasks: list[asyncio.Task] = []

    async def start(self) -> None:
        await self._listen()   # the first time a failure stops start-up, so a wrong setting is seen at once
        self._tasks = [asyncio.create_task(t) for t in (self._keep_listening(), self._run_bookings(), self._check_accounts())]
        if live_location.configured():
            await live_location.client().ping()   # fail at start-up, not on the first GPS fix
            self._tasks.append(asyncio.create_task(self._run_redis()))

    async def _listen(self) -> None:
        s = get_settings()
        conn = await asyncpg.connect(s.listen_dsn, timeout=15, **connect_args(s.db_ssl_mode))
        await conn.add_listener(NOTIFY_CHANNEL, self._on_notify)
        self._listener = conn

    async def _keep_listening(self) -> None:
        """The LISTEN connection is the only one every live update depends on. If the database restarts, the laptop
        sleeps or a router drops it, open a new one; otherwise GPS and booking updates stop until the API restarts."""
        while True:
            await asyncio.sleep(LISTEN_CHECK_SECONDS)
            conn = self._listener
            try:
                if conn is None or conn.is_closed():
                    raise ConnectionError("closed")
                await conn.execute("SELECT 1", timeout=10)
                continue
            except asyncio.CancelledError:
                raise
            except Exception as e:
                log.warning("live update connection to the database was lost (%s); reconnecting", e or type(e).__name__)
            self._listener = None
            if conn is not None and not conn.is_closed():
                conn.terminate()
            try:
                await self._listen()
            except asyncio.CancelledError:
                raise
            except Exception as e:
                log.warning("could not reconnect for live updates yet: %s", e or type(e).__name__)
                continue
            log.warning("live updates are running again")
            # What was sent meanwhile is gone. Closing the sockets makes every app reload and connect again.
            await asyncio.gather(*(self.drop(c, 1012) for c in list(self._clients.values())))

    async def _check_accounts(self) -> None:
        """An open socket outlives the sign-in that opened it: close it when the account is switched off."""
        while True:
            await asyncio.sleep(ACCOUNT_CHECK_SECONDS)
            try:
                clients = list(self._clients.values())
                if not clients:
                    continue
                async with engine().connect() as conn:
                    active = set((await conn.execute(
                        text("SELECT id FROM af_users WHERE id = ANY(:ids) AND account_status = 'active'"),
                        {"ids": list({c.p.user_id for c in clients})})).scalars())
                await asyncio.gather(*(self.drop(c, 4401) for c in clients if c.p.user_id not in active))
            except asyncio.CancelledError:
                raise
            except Exception:
                log.exception("could not check the accounts of open sockets")

    async def drop(self, client: Client, code: int = 1011) -> None:
        self.remove(client.ws)
        with contextlib.suppress(Exception):
            await asyncio.wait_for(client.ws.close(code=code), SEND_SECONDS)

    async def stop(self) -> None:
        for task in self._tasks:
            task.cancel()
        await asyncio.gather(*self._tasks, return_exceptions=True)
        for ws in list(self._clients):
            self.remove(ws)
        if self._listener:
            await self._listener.close()
        await live_location.close()

    async def _run_redis(self) -> None:
        """Forward live GPS published on Redis; reconnect after Redis restarts."""
        while True:
            try:
                pubsub = live_location.client().pubsub(ignore_subscribe_messages=True)
                await pubsub.subscribe(live_location.CHANNEL)
                async for item in pubsub.listen():
                    if item.get("type") == "message":
                        self._on_message(item["data"])
            except asyncio.CancelledError:
                raise
            except Exception:
                log.exception("redis subscription lost; retrying in 2 s")
                await asyncio.sleep(2)

    def _on_notify(self, _conn, _pid, _channel, payload: str) -> None:
        self._on_message(payload)

    def _on_message(self, payload: str) -> None:
        try:
            self._dispatch(json.loads(payload))
        except Exception:  # never let one bad message stop the live updates
            log.exception("realtime dispatch failed")

    def add(self, ws: WebSocket, p: Principal) -> None:
        client = self._clients[ws] = Client(self, ws, p)
        if p.role in STAFF_ROLES:
            self._staff.add(client)
        self._by_user.setdefault(str(p.user_id), set()).add(client)
        if p.driver_id:
            self._by_driver.setdefault(str(p.driver_id), set()).add(client)

    def remove(self, ws: WebSocket) -> None:
        client = self._clients.pop(ws, None)
        if client is None:
            return
        client.stop()
        self._staff.discard(client)
        for index, key in ((self._by_user, str(client.p.user_id)), (self._by_driver, str(client.p.driver_id))):
            if key in index:
                index[key].discard(client)
                if not index[key]:
                    del index[key]

    def _dispatch(self, msg: dict) -> None:
        kind = msg.get("t")
        if kind == "notification" and msg.get("ids") and push.configured():
            asyncio.create_task(self._push(msg["ids"]))
        if not self._clients:
            return
        user = lambda key: self._by_user.get(str(msg.get(key)), set())  # noqa: E731
        driver = self._by_driver.get(str(msg.get("driver")), set())
        if kind == "booking":
            if msg["id"] not in self._bookings_waiting:  # the copy still to be read will have this change too
                self._bookings_waiting.add(msg["id"])
                self._bookings.put_nowait(msg["id"])
        elif kind == "location":
            data = _text({"type": "location", **msg["data"]})
            for c in self._staff | user("customer") | driver:
                c.put(data, ("location", msg.get("driver")))
        elif kind == "review":
            self._put(self._staff | driver, {"type": "review.created", **msg["data"]})
        elif kind == "ops":
            self._put(self._staff, {"type": "ops.changed", "kinds": msg.get("kinds", []), "by": msg.get("by")})
        elif kind == "notification":
            for uid in set(msg.get("users") or []):
                self._put(self._by_user.get(str(uid), set()), {"type": "notification"})
        elif kind == "setting":
            self._put(self._clients.values(), {"type": "setting.changed", "key": msg.get("key")})

    @staticmethod
    def _put(clients: Iterable[Client], data: dict) -> None:
        body = _text(data)
        for c in clients:
            c.put(body)

    async def _run_bookings(self) -> None:
        """Changed bookings are read once and sent to everyone who may see them. This has its own loop, so reading
        from the database does not delay live GPS."""
        while True:
            rid = await self._bookings.get()
            self._bookings_waiting.discard(rid)
            try:
                await self._send_booking(UUID(rid))
            except Exception:
                log.exception("could not send the changed booking %s", rid)

    async def _send_booking(self, rid: UUID) -> None:
        if not self._clients:
            return
        async with engine().connect() as conn:
            loaded = await load_one(conn, rid)
        if loaded is None:
            return
        booking, ctx = loaded
        views: dict[tuple, str] = {}
        for c in list(self._clients.values()):
            if not ctx.visible_to(c.p):
                continue
            accepted = ctx.provider_accepted(c.p)
            if (c.p.role, accepted) not in views:
                views[c.p.role, accepted] = _text({"type": "booking.changed", "booking": C.project_for(
                    c.p.role, booking, provider_accepted=accepted)})
            c.put(views[c.p.role, accepted], ("booking", rid))

    async def _push(self, ids: list[str]) -> None:
        try:
            await push.push_notifications(ids)
        except Exception:
            log.exception("push failed")


hub = Hub()
