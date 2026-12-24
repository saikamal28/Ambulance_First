# Driver frontend update based on the supplied architecture image

## Included in this frontend

1. Flutter Driver/Paramedic application.
2. MapLibre GL in-app map.
3. Device GPS using Geolocator.
4. Road route display using the existing OSRM development service.
5. Optional WebSocket location publisher for Python FastAPI.
6. Approximate 2-second refresh target and 5-metre GPS stream distance filter.
7. Existing driver trip stages, active assignment, voice guidance and local demo persistence retained.

## Correct placement of the remaining screenshot technologies

- Python FastAPI: backend APIs and authenticated WebSocket endpoint.
- Redis GEO: backend-side latest location lookup.
- Redis Pub/Sub: backend-side location event distribution.
- PostgreSQL/PostGIS: backend-side trip, checkpoint and selected location-history persistence.
- React JS: Operations Dispatch Dashboard, not the Flutter Driver frontend.
- Twilio: backend communications/notifications, not map display.
- Selenium/Java/Playwright: test automation.
- AWS/DigitalOcean: hosting.
- Supabase: not introduced in this frontend; the current architecture direction is FastAPI + PostgreSQL/PostGIS.

## Important scope boundary

This ZIP updates the Flutter frontend only. It does not create or deploy FastAPI, Redis, PostgreSQL/PostGIS, React Operations, MQTT broker, or cloud infrastructure. The WebSocket client remains disabled unless the URL and token are supplied at runtime. The server must implement and secure the event contract documented in `MAPLIBRE_IMPLEMENTATION.md`.
