"""Place search and road distance.

Providers (AF_GEO_PROVIDER):
  google  Google Geocoding API for search, Routes API for road distance (AF_GOOGLE_MAPS_API_KEY, server key).
  osm     OpenStreetMap Nominatim for search, OSRM for road distance (AF_NOMINATIM_URL, AF_OSRM_URL).
          The public servers are fine for development; run your own or use Google for production traffic.
  off     No lookups: search returns nothing and distance is the straight-line estimate.

If road routing fails, distance falls back to the straight line x 1.3, marked STRAIGHT_LINE, so a booking
always gets a distance once both points have coordinates.
"""
from __future__ import annotations

import asyncio
import logging
import math
import time
from collections import OrderedDict
from typing import Any, Callable

import httpx

from ..config import get_settings

log = logging.getLogger("af.geo")

ROAD_FACTOR = 1.3          # straight line -> road estimate when routing is unavailable
FALLBACK_KMH = 40          # drive-time estimate for the straight-line fallback
_CACHE_SIZE = 500
_TTL = 6 * 3600


class _Cache:
    def __init__(self) -> None:
        self._d: OrderedDict[Any, tuple[float, Any]] = OrderedDict()

    def get(self, k):
        v = self._d.get(k)
        if v is None or v[0] < time.monotonic():
            self._d.pop(k, None)
            return None
        self._d.move_to_end(k)
        return v[1]

    def put(self, k, v) -> None:
        self._d[k] = (time.monotonic() + _TTL, v)
        self._d.move_to_end(k)
        while len(self._d) > _CACHE_SIZE:
            self._d.popitem(last=False)

    def clear(self) -> None:
        self._d.clear()


_search_cache = _Cache()
last_error: dict[str, str] = {}  # latest lookup failure, shown by GET /api/v1/geo/status
_route_cache = _Cache()


def clear_caches() -> None:
    _search_cache.clear()
    _route_cache.clear()


def straight_km(a_lat: float, a_lng: float, b_lat: float, b_lng: float) -> float:
    r = 6371.0
    dlat, dlng = math.radians(b_lat - a_lat), math.radians(b_lng - a_lng)
    h = math.sin(dlat / 2) ** 2 + math.cos(math.radians(a_lat)) * math.cos(math.radians(b_lat)) * math.sin(dlng / 2) ** 2
    return 2 * r * math.asin(math.sqrt(h))


def _client() -> httpx.AsyncClient:
    s = get_settings()
    return httpx.AsyncClient(timeout=s.geo_timeout_seconds, headers={"User-Agent": s.geo_user_agent},
                             trust_env=s.geo_use_system_proxy)


def proxy_in_use() -> str | None:
    """The proxy host map lookups go through, if the computer has one set (no user name or password)."""
    if not get_settings().geo_use_system_proxy:
        return None
    import urllib.request
    from urllib.parse import urlsplit
    p = urllib.request.getproxies()
    url = p.get("https") or p.get("http") or p.get("all")
    if not url:
        return None
    u = urlsplit(url if "://" in url else "http://" + url)
    return f"{u.hostname}:{u.port}" if u.port else (u.hostname or "?")


def hosts_in_use() -> dict[str, str]:
    from urllib.parse import urlsplit
    s = get_settings()
    return {k: urlsplit(v).hostname or v for k, v in
            (("search", s.nominatim_url), ("route", s.osrm_url), ("tiles", s.tile_url))}


# ------------------------------------------------------------------ search
def _city_of(addr: dict) -> str:
    for k in ("city", "town", "village", "municipality", "county", "state_district"):
        if addr.get(k):
            return addr[k]
    return ""


class Superseded(Exception):
    """The person typed more; this search's answer would be thrown away."""


_nominatim_lock = asyncio.Lock()
_nominatim_last = 0.0
NOMINATIM_GAP = 1.05  # the public server allows one request a second


async def _nominatim(path: str, params: dict, cancelled: Callable[[], bool] | None = None):
    """One request to Nominatim, spaced out so a busy booking screen never exceeds its usage policy."""
    global _nominatim_last
    s = get_settings()
    async with _nominatim_lock:
        if cancelled and cancelled():
            raise Superseded
        wait = _nominatim_last + NOMINATIM_GAP - time.monotonic()
        if wait > 0 and "openstreetmap.org" in s.nominatim_url:
            await asyncio.sleep(wait)
        try:
            async with _client() as c:
                r = await c.get(s.nominatim_url.rstrip("/") + path, params=params)
                r.raise_for_status()
                return r.json()
        finally:
            _nominatim_last = time.monotonic()


def _osm_place(x: dict) -> dict:
    addr = x.get("address") or {}
    return {"name": x.get("name") or (x.get("display_name") or "").split(",")[0],
            "address": x.get("display_name") or "", "city": _city_of(addr),
            "state": addr.get("state") or "", "pincode": addr.get("postcode") or "",
            "lat": float(x["lat"]), "lng": float(x["lon"])}


def _terms(q: str) -> list[str]:
    parts = [t.strip() for t in q.split(",")] if "," in q else q.split()
    return [t for t in parts if t and t.lower() not in ("india", "in")]


def relaxed_queries(q: str) -> list[str]:
    """Nominatim only returns places that match every word. People type what Google accepts, such as
    "Atmakur, Kurnool, Andhra Pradesh" where the map data now says Nandyal District, so the search is
    widened step by step: as typed, then the place with the last part (usually the state), then the place."""
    terms = _terms(q)
    out = [q]
    if len(terms) > 2:
        out.append(f"{terms[0]}, {terms[-1]}")
    if len(terms) > 1:
        out.append(terms[0])
    seen, uniq = set(), []
    for x in out:
        if x.lower() not in seen and len(x) >= 3:
            seen.add(x.lower())
            uniq.append(x)
    return uniq


async def _osm_query(query: str, limit: int, cancelled: Callable[[], bool] | None = None) -> list[dict]:
    s = get_settings()
    params = {"q": query, "format": "jsonv2", "addressdetails": 1, "limit": limit, "dedupe": 1}
    if s.geo_country:
        params["countrycodes"] = s.geo_country
    return [_osm_place(x) for x in await _nominatim("/search", params, cancelled)]


async def _search_osm(q: str, limit: int, cancelled: Callable[[], bool] | None = None) -> list[dict]:
    queries = relaxed_queries(q)
    out = await _osm_query(queries[0], limit, cancelled)
    if out or len(queries) == 1:
        return out
    # Nothing matched every word: widen, then put the places nearest the other words first
    # ("Atmakur, Kurnool" -> the Atmakurs nearest Kurnool).
    pool: list[dict] = []
    for query in queries[1:]:
        for hit in await _osm_query(query, 10, cancelled):
            if all(abs(hit["lat"] - o["lat"]) > 1e-4 or abs(hit["lng"] - o["lng"]) > 1e-4 for o in pool):
                pool.append(hit)
        if len(pool) >= limit:
            break
    terms = _terms(q)
    ref = None
    if len(terms) > 1 and pool:
        near = ", ".join(terms[1:])
        ref_hits = await _osm_query(near, 1, cancelled) or (
            await _osm_query(terms[1], 1, cancelled) if len(terms) > 2 else [])
        ref = ref_hits[0] if ref_hits else None
        if ref and ref.get("state") and ref["state"].lower() not in q.lower():
            for hit in await _osm_query(f"{terms[0]}, {ref['state']}", 10, cancelled):  # same-state places of that name
                if all(abs(hit["lat"] - o["lat"]) > 1e-4 or abs(hit["lng"] - o["lng"]) > 1e-4 for o in pool):
                    pool.append(hit)
    words = [t.lower() for t in terms[1:]]

    def key(h: dict):
        matched = -sum(w in h["address"].lower() for w in words)
        far = straight_km(h["lat"], h["lng"], ref["lat"], ref["lng"]) if ref else 0
        return (matched, far)
    return sorted(pool, key=key)[:limit]


async def _search_google(q: str, limit: int) -> list[dict]:
    s = get_settings()
    params = {"address": q, "key": s.google_maps_api_key}
    if s.geo_country:
        params["components"] = f"country:{s.geo_country.upper()}"
    async with _client() as c:
        r = await c.get("https://maps.googleapis.com/maps/api/geocode/json", params=params)
        r.raise_for_status()
        body = r.json()
    if body.get("status") not in ("OK", "ZERO_RESULTS"):
        raise RuntimeError(f"Google geocoding: {body.get('status')} {body.get('error_message', '')}")
    out = []
    for x in body.get("results", [])[:limit]:
        comps = {t: comp for comp in x.get("address_components", []) for t in comp.get("types", [])}
        get = lambda t: (comps.get(t) or {}).get("long_name", "")  # noqa: E731
        loc = x["geometry"]["location"]
        out.append({"name": (x.get("formatted_address") or "").split(",")[0],
                    "address": x.get("formatted_address") or "",
                    "city": get("locality") or get("administrative_area_level_3") or get("administrative_area_level_2"),
                    "state": get("administrative_area_level_1"), "pincode": get("postal_code"),
                    "lat": float(loc["lat"]), "lng": float(loc["lng"])})
    return out


def explain(error: Exception | str) -> str:
    """A plain-words reason for a failed lookup, for logs, the status page and the apps."""
    text = str(error)
    if "getaddrinfo" in text or "Name or service not known" in text or "nodename nor servname" in text \
            or "Temporary failure in name resolution" in text:
        if (proxy := proxy_in_use()):
            return (f"The backend goes through the proxy {proxy}, and that name cannot be found. Remove the proxy "
                    "setting (HTTPS_PROXY / HTTP_PROXY, or Windows proxy settings) or set "
                    "AF_GEO_USE_SYSTEM_PROXY=false in backend/.env, then restart the backend.")
        return ("The backend computer cannot look up internet addresses (DNS). Check its internet connection, "
                "VPN or Tailscale DNS settings, then restart the backend.")
    if "ConnectError" in text or "ConnectTimeout" in text or "ReadTimeout" in text or "timed out" in text.lower():
        return "The backend computer cannot reach the map service. Check its internet connection, firewall or VPN."
    if "403" in text or "429" in text:
        return "The free map service refused the request (too many requests). Wait a minute and try again."
    return "The map service is not answering right now."


async def search_detailed(q: str, limit: int = 5, cancelled: Callable[[], bool] | None = None) -> tuple[list[dict], str | None]:
    """(places, problem): problem is a plain-words reason when the lookup failed, else None."""
    q = " ".join((q or "").split())
    if len(q) < 3:
        return [], None
    s = get_settings()
    key = (s.geo_provider, q.lower(), limit)
    if (hit := _search_cache.get(key)) is not None:
        return hit, None
    try:
        if s.geo_provider == "google" and s.google_maps_api_key:
            out = await _search_google(q, limit)
        elif s.geo_provider == "osm":
            out = await _search_osm(q, limit, cancelled)
        else:
            return [], None
    except Superseded:
        return [], None
    except Exception as e:  # noqa: BLE001 - a lookup failure must never break a booking
        why = explain(f"{type(e).__name__}: {e}") + f" (server: {hosts_in_use()['search']})"
        log.warning("place search failed for %r: %s (%s)", q, e, why)
        last_error["search"] = f"{type(e).__name__}: {e}"
        return [], why
    last_error.pop("search", None)
    _search_cache.put(key, out)
    return out, None


async def search(q: str, limit: int = 5, cancelled: Callable[[], bool] | None = None) -> list[dict]:
    """Places matching the typed text, best first. Empty when the provider is off or fails."""
    return (await search_detailed(q, limit, cancelled))[0]


# ------------------------------------------------------------------ route
async def _route_osrm(a: tuple[float, float], b: tuple[float, float],
                      geometry: bool = False) -> tuple[float, int, list[list[float]] | None]:
    s = get_settings()
    url = f"{s.osrm_url.rstrip('/')}/route/v1/driving/{a[1]},{a[0]};{b[1]},{b[0]}"
    params = {"overview": "full", "geometries": "geojson"} if geometry else {"overview": "false"}
    async with _client() as c:
        r = await c.get(url, params=params)
        r.raise_for_status()
        body = r.json()
    if body.get("code") != "Ok" or not body.get("routes"):
        raise RuntimeError(f"OSRM: {body.get('code')}")
    route = body["routes"][0]
    points = None
    if geometry:
        coords = (route.get("geometry") or {}).get("coordinates") or []
        points = [[round(lat, 6), round(lng, 6)] for lng, lat in coords]
    return route["distance"] / 1000.0, round(route["duration"] / 60), points


def decode_polyline(encoded: str) -> list[list[float]]:
    """Google's encoded polyline format -> [[lat, lng], ...]."""
    points, index, lat, lng = [], 0, 0, 0
    while index < len(encoded):
        for which in (0, 1):
            shift = result = 0
            while True:
                byte = ord(encoded[index]) - 63
                index += 1
                result |= (byte & 0x1F) << shift
                shift += 5
                if byte < 0x20:
                    break
            delta = ~(result >> 1) if result & 1 else result >> 1
            if which == 0:
                lat += delta
            else:
                lng += delta
        points.append([round(lat / 1e5, 6), round(lng / 1e5, 6)])
    return points


async def _route_google(a: tuple[float, float], b: tuple[float, float],
                        geometry: bool = False) -> tuple[float, int, list[list[float]] | None]:
    s = get_settings()
    body = {"origin": {"location": {"latLng": {"latitude": a[0], "longitude": a[1]}}},
            "destination": {"location": {"latLng": {"latitude": b[0], "longitude": b[1]}}},
            "travelMode": "DRIVE"}
    mask = "routes.distanceMeters,routes.duration" + (",routes.polyline.encodedPolyline" if geometry else "")
    async with _client() as c:
        r = await c.post("https://routes.googleapis.com/directions/v2:computeRoutes", json=body,
                         headers={"X-Goog-Api-Key": s.google_maps_api_key, "X-Goog-FieldMask": mask})
        r.raise_for_status()
        routes = r.json().get("routes") or []
    if not routes:
        raise RuntimeError("Google Routes: no route")
    seconds = int(str(routes[0].get("duration", "0s")).rstrip("s") or 0)
    points = None
    if geometry:
        points = decode_polyline((routes[0].get("polyline") or {}).get("encodedPolyline") or "")
    return routes[0]["distanceMeters"] / 1000.0, round(seconds / 60), points


async def route(a_lat: float, a_lng: float, b_lat: float, b_lng: float, geometry: bool = False) -> dict:
    """Road distance and drive time. Never raises: falls back to the straight-line estimate.
    With geometry, also `points`: the road line as [[lat, lng], ...] (the customer's live trip map draws it);
    the straight-line fallback gives just the two ends."""
    s = get_settings()
    a, b = (round(a_lat, 5), round(a_lng, 5)), (round(b_lat, 5), round(b_lng, 5))
    key = (s.geo_provider, a, b, geometry)
    if (hit := _route_cache.get(key)) is not None:
        return hit
    out = None
    try:
        if s.geo_provider == "google" and s.google_maps_api_key:
            km, mins, points = await _route_google(a, b, geometry)
            out = {"distanceKm": round(km, 1), "durationMinutes": mins, "source": "GOOGLE"}
        elif s.geo_provider == "osm":
            km, mins, points = await _route_osrm(a, b, geometry)
            out = {"distanceKm": round(km, 1), "durationMinutes": mins, "source": "OSRM"}
        if out is not None and geometry:
            out["points"] = points or [list(a), list(b)]
    except Exception as e:  # noqa: BLE001
        log.warning("road routing failed %s -> %s: %s", a, b, e)
        last_error["route"] = f"{type(e).__name__}: {e}"
        out = None
    if out is None:
        km = straight_km(*a, *b) * ROAD_FACTOR
        out = {"distanceKm": round(km, 1), "durationMinutes": round(km / FALLBACK_KMH * 60), "source": "STRAIGHT_LINE"}
        if geometry:
            out["points"] = [list(a), list(b)]
        return out  # not cached, so routing is tried again next time
    _route_cache.put(key, out)
    return out


def _queries(place: dict) -> list[str]:
    """What to search for a typed place, most specific first. The city is often the form's default
    (the pickup city), so the address is also tried on its own."""
    name, addr, city = (place.get(k) or "" for k in ("name", "address", "city"))
    tries = [addr, ", ".join(x for x in (name, city) if x), name]
    out: list[str] = []
    for q in tries:
        q = " ".join(q.replace(",", ", ").split()).strip(", ")
        if len(q) >= 3 and q.lower() not in (x.lower() for x in out):
            out.append(q)
    return out


async def locate(place: dict) -> dict | None:
    """Coordinates for a typed place with none (phone bookings, addresses not picked from the list):
    the best search hit, trying the address alone and with the city."""
    for q in _queries(place):
        hits = await search(q, 1)
        if hits:
            return hits[0]
    return None


async def _reverse_osm(lat: float, lng: float) -> dict | None:
    x = await _nominatim("/reverse", {"lat": lat, "lon": lng, "format": "jsonv2", "addressdetails": 1, "zoom": 18})
    if not x or x.get("error"):
        return None
    return _osm_place(x) | {"lat": lat, "lng": lng}


async def _reverse_google(lat: float, lng: float) -> dict | None:
    s = get_settings()
    async with _client() as c:
        r = await c.get("https://maps.googleapis.com/maps/api/geocode/json",
                        params={"latlng": f"{lat},{lng}", "key": s.google_maps_api_key})
        r.raise_for_status()
        results = r.json().get("results") or []
    if not results:
        return None
    x = results[0]
    comps = {t: comp for comp in x.get("address_components", []) for t in comp.get("types", [])}
    get = lambda t: (comps.get(t) or {}).get("long_name", "")  # noqa: E731
    return {"name": (x.get("formatted_address") or "").split(",")[0], "address": x.get("formatted_address") or "",
            "city": get("locality") or get("administrative_area_level_3") or get("administrative_area_level_2"),
            "state": get("administrative_area_level_1"), "pincode": get("postal_code"), "lat": lat, "lng": lng}


async def reverse(lat: float, lng: float) -> dict | None:
    """The street address at a point ("Use my location"). None when the provider is off or fails."""
    s = get_settings()
    key = ("rev", s.geo_provider, round(lat, 5), round(lng, 5))
    if (hit := _search_cache.get(key)) is not None:
        return hit
    try:
        if s.geo_provider == "google" and s.google_maps_api_key:
            out = await _reverse_google(lat, lng)
        elif s.geo_provider == "osm":
            out = await _reverse_osm(lat, lng)
        else:
            return None
    except Exception as e:  # noqa: BLE001
        log.warning("reverse lookup failed for %s,%s: %s", lat, lng, e)
        return None
    if out:
        _search_cache.put(key, out)
    return out


_tiles: OrderedDict[tuple, bytes] = OrderedDict()
_TILE_CACHE = 1500  # about 30 MB of PNGs


async def tile(z: int, x: int, y: int) -> bytes | None:
    """One map tile from AF_TILE_URL, cached in memory. None when the tile server fails."""
    key = (z, x, y)
    if (hit := _tiles.get(key)) is not None:
        _tiles.move_to_end(key)
        return hit
    url = get_settings().tile_url.format(z=z, x=x, y=y)
    try:
        async with _client() as c:
            r = await c.get(url)
            r.raise_for_status()
            data = r.content
    except Exception as e:  # noqa: BLE001
        log.warning("map tile %s failed: %s", url, e)
        last_error["tiles"] = f"{type(e).__name__}: {e}"
        return None
    _tiles[key] = data
    while len(_tiles) > _TILE_CACHE:
        _tiles.popitem(last=False)
    return data
