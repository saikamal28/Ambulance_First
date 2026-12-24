# Ambulance First Driver Maps – MapLibre Implementation

## Selected stack

The driver frontend follows the selected architecture:

- Flutter: Paramedic / Driver mobile application.
- MapLibre Flutter: in-app map rendering.
- OpenFreeMap Liberty: initial map style and tiles.
- Geolocator: device GPS.
- OSRM: development road-route geometry and ETA.
- WebSocket: optional live GPS transport to the Python FastAPI backend.
- GPS target: approximately one update every 1–3 seconds during an active trip.

Backend responsibilities (not implemented by this Flutter frontend):

- Python FastAPI: authentication, trip APIs, GPS validation and routing gateway.
- Redis Pub/Sub and Redis GEO: latest-location cache and live event distribution.
- PostgreSQL + PostGIS: trip records, checkpoints and selected GPS history.
- React JS: Operations dispatch dashboard and live ambulance markers.
- AWS / DigitalOcean: backend and service hosting.

Twilio belongs to the backend notification/communications layer, not the map renderer. Selenium, Java and Playwright are testing tools, not runtime frontend dependencies.

## Frontend changes in this archive

- Active Trip map uses MapLibre instead of Google Maps.
- Current driver, pickup and destination markers are rendered as map annotations.
- OSRM route geometry is drawn as a road-following polyline.
- Existing trip stage, assignment, local persistence and voice-guidance workflows are retained.
- GPS position stream distance filter is set to 5 metres.
- DriverState GPS refresh default is 2 seconds.
- Added optional authenticated WebSocket GPS publishing. It is disabled unless both `DRIVER_WS_URL` and `DRIVER_AUTH_TOKEN` are supplied at build/run time.
- WebSocket messages contain driver ID, trip ID, latitude, longitude, heading/speed/accuracy placeholders and UTC observation timestamp.
- Local/demo mode continues to operate without a backend URL or token.

## Configure the FastAPI WebSocket

Example:

```bash
flutter run \
  --dart-define=DRIVER_WS_URL=wss://api.example.com/ws/driver/location \
  --dart-define=DRIVER_AUTH_TOKEN=YOUR_SHORT_LIVED_ACCESS_TOKEN
```

The backend endpoint must:
1. Accept a Bearer token during the WebSocket handshake.
2. Derive driver identity from the verified token, not from the payload.
3. Validate that the driver is assigned to the supplied active trip.
4. Validate coordinate ranges and reject stale/out-of-order observations.
5. Update Redis current-location state and publish a location event.
6. Persist sampled GPS history/checkpoints to PostgreSQL/PostGIS according to retention policy.
7. Fan out authorized updates to the Operations Dashboard.

Bearer-token WebSocket authentication is supported on native Flutter targets. Browser WebSocket APIs cannot set an `Authorization` handshake header; the web client reports this limitation rather than opening an unauthenticated connection.

Frontend event contract:

```json
{
  "event": "driver.location",
  "driver_id": "authenticated-driver-id",
  "trip_id": "assigned-trip-id",
  "latitude": 17.385,
  "longitude": 78.4867,
  "heading": null,
  "speed_mps": null,
  "accuracy_m": null,
  "recorded_at": "2026-11-24T10:00:00.000Z"
}
```

`driver_id` is included for routing/diagnostics, but the backend must treat the authenticated identity as authoritative.

## Routing

The current frontend retains the existing OSRM development integration. The public OSRM demo server is not a production service commitment. For production, route requests should go through an authenticated FastAPI routing endpoint, which calls a self-hosted or managed OSRM/Valhalla service. The backend API contract must be agreed before switching the client.

MapLibre is a renderer, not a routing engine or complete turn-by-turn navigation engine. The current screen shows road route geometry, distance, duration and existing voice guidance. Production turn instructions, route snapping, off-route detection and automatic rerouting still require implementation.

## Map tiles and licensing

The initial style is `https://tiles.openfreemap.org/styles/liberty`. Confirm the provider's current fair-use, attribution, caching, availability and commercial-use terms before production. Keep required OpenStreetMap attribution visible. Do not rely on public demo tile/routing endpoints as production infrastructure.

## Security and operational notes

- Do not commit access tokens or production credentials.
- Use HTTPS/WSS in production.
- The included build-time token is a development integration hook. For production, obtain and refresh short-lived tokens through the app's secure authentication flow and store credentials using an approved secure-storage mechanism.
- Background GPS requires platform-specific foreground/background location implementation, clear user disclosure, battery management and app-store policy review.
- WebSocket publishing is optional; without configured URL/token, the app remains in local/demo mode.
- GPS cadence is a target, not a guarantee. OS scheduling, device settings, network quality and battery restrictions affect actual delivery.
- Redis Pub/Sub is ephemeral; PostgreSQL/PostGIS and latest-location cache must support recovery after reconnect.

## References

- MapLibre Flutter: https://maplibre.org/flutter-maplibre/docs/
- MapLibre Flutter package: https://pub.dev/packages/maplibre
- MapLibre usage: https://maplibre.org/flutter-maplibre/docs/getting-started/usage/
- MapLibre platform setup: https://maplibre.org/flutter-maplibre/docs/getting-started/platforms/
- MapLibre annotations: https://maplibre.org/flutter-maplibre/docs/annotations/
- OpenFreeMap: https://openfreemap.org/
- OSRM HTTP API: https://project-osrm.org/docs/v5.24.0/api/
- Geolocator: https://pub.dev/packages/geolocator
- WebSocket Channel: https://pub.dev/packages/web_socket_channel
- PostgreSQL: https://www.postgresql.org/docs/
- PostGIS: https://postgis.net/documentation/
- Redis Pub/Sub: https://redis.io/docs/latest/develop/interact/pubsub/
- Redis GEO: https://redis.io/docs/latest/develop/data-types/geospatial/
- FastAPI WebSockets: https://fastapi.tiangolo.com/advanced/websockets/
