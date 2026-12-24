"""Place search and pickup -> destination distance for the booking screens.

No sign-in needed: a customer picks the pickup and destination as a guest, before the account step.
Rate-limited per client IP so the public endpoints cannot be used to drain the map provider's quota."""
import time
from collections import defaultdict, deque

from fastapi import APIRouter, HTTPException, Path, Query, Request, Response

from ..config import get_settings
from ..services import geo

router = APIRouter(prefix="/api/v1/geo", tags=["geo"])

_hits: dict[str, deque] = defaultdict(deque)


def _limit(request: Request) -> None:
    ip = request.client.host if request.client else "?"
    now, window = time.monotonic(), _hits[ip]
    while window and window[0] < now - 60:
        window.popleft()
    if len(window) >= get_settings().geo_search_per_minute:
        raise HTTPException(429, "Too many place lookups; try again in a minute")
    window.append(now)


_latest: dict[str, int] = defaultdict(int)


@router.get("/search")
async def search(request: Request, q: str = Query(min_length=1, max_length=200), limit: int = Query(default=5, ge=1, le=10),
                 client: str = Query(default="", max_length=40, description="Random id per search box (latest wins)")):
    """Places matching the typed text, best first: name, address, city, state, pincode, lat, lng.
    Search-as-you-type: when the same client asks again, its older searches stop (latest wins)."""
    _limit(request)
    ip = (request.client.host if request.client else "?") + ":" + client
    _latest[ip] += 1
    mine = _latest[ip]
    places, problem = await geo.search_detailed(q, limit, cancelled=lambda: _latest[ip] != mine)
    return {"provider": get_settings().geo_provider, "places": places, "superseded": _latest[ip] != mine,
            "problem": problem}


@router.get("/route")
async def route(request: Request, fromLat: float = Query(ge=-90, le=90), fromLng: float = Query(ge=-180, le=180),
                toLat: float = Query(ge=-90, le=90), toLng: float = Query(ge=-180, le=180),
                geometry: bool = Query(default=False, description="Also return the road line as points [[lat, lng]]")):
    """Road distance (km) and drive time (minutes) between two points; source GOOGLE, OSRM or STRAIGHT_LINE.
    With geometry=true also `points`, the road to draw on a map (the customer's live trip map)."""
    _limit(request)
    return await geo.route(fromLat, fromLng, toLat, toLng, geometry)


@router.get("/reverse")
async def reverse(request: Request, lat: float = Query(ge=-90, le=90), lng: float = Query(ge=-180, le=180)):
    """The address at a point, for "Use my location": name, address, city, state, pincode, lat, lng (or null)."""
    _limit(request)
    return {"place": await geo.reverse(lat, lng)}


@router.get("/status")
async def status(request: Request):
    """Open in a browser to check the map services from this server: one live search and one route."""
    _limit(request)
    s = get_settings()
    geo.last_error.clear()
    geo.clear_caches()
    places = await geo.search("Charminar, Hyderabad", 1)
    r = await geo.route(17.4572, 78.3707, 17.3616, 78.4747)
    t = await geo.tile(5, 22, 14)
    return {"provider": s.geo_provider, "servers": geo.hosts_in_use(), "proxy": geo.proxy_in_use(), "tiles": {"ok": t is not None, "error": geo.last_error.get("tiles")},
            "search": {"ok": bool(places), "example": places[0]["address"] if places else None,
                       "error": geo.last_error.get("search")},
            "route": {"ok": r["source"] != "STRAIGHT_LINE", "source": r["source"], "distanceKm": r["distanceKm"],
                      "error": geo.last_error.get("route")},
            "hint": next((geo.explain(e) for e in (geo.last_error.get(k) for k in ("search", "route", "tiles")) if e),
                         "All map services are reachable.")}


_tile_hits: dict[str, deque] = defaultdict(deque)


@router.get("/tiles/{z}/{x}/{y}.png", response_class=Response)
async def tile(request: Request, z: int = Path(ge=0, le=19), x: int = Path(ge=0), y: int = Path(ge=0)):
    """Map tiles for the apps' map screens, fetched by the server (with an identifying User-Agent, as
    tile.openstreetmap.org requires) and cached, so browsers never hit tile-server blocks or CORS."""
    if x >= 2 ** z or y >= 2 ** z:
        raise HTTPException(404, "No such tile")
    ip = request.client.host if request.client else "?"
    now, window = time.monotonic(), _tile_hits[ip]
    while window and window[0] < now - 60:
        window.popleft()
    if len(window) >= 600:
        raise HTTPException(429, "Too many map tiles; try again in a minute")
    window.append(now)
    data = await geo.tile(z, x, y)
    if data is None:
        raise HTTPException(502, "The map tile server did not answer")
    return Response(content=data, media_type="image/png",
                    headers={"Cache-Control": "public, max-age=604800"})
