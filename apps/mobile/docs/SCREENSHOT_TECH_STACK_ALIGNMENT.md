# Technology selection from the supplied architecture screenshot

## Technologies used in the Driver frontend

| Screenshot item | Decision for this frontend | Reason |
|---|---|---|
| Flutter | Use | Existing Driver application is Flutter. |
| Mapbox | Do not use in this build | MapLibre was selected instead. |
| MapLibre GL | Use | Renders the in-app driver map. |
| WebSocket / MQTT | Use WebSocket | Driver GPS events are streamed to FastAPI. MQTT can be evaluated later if the backend standardizes on a broker. |
| Python FastAPI | Integrate by API | Backend service; the frontend only calls its REST/WebSocket contract. |
| Redis GEO / Pub/Sub | Backend only | Stores latest live positions and distributes events. No Redis credentials or client belong in Flutter. |
| PostgreSQL / PostGIS | Backend only | Persists trip data, checkpoints and spatial records. |
| React JS | Not in Driver frontend | Used for the separate Operations Dispatch Dashboard. |
| Google Maps API | Not used | Replaced by MapLibre + OpenFreeMap + OSRM development routing. |
| Twilio | Not used in map frontend | Backend communication/notification service. |
| Selenium / Java / Playwright | Not runtime dependencies | Used for test automation. |
| AWS / DigitalOcean | Not frontend libraries | Hosting targets for backend and supporting services. |
| Supabase | Not added | The selected backend direction is FastAPI + PostgreSQL/PostGIS. |

## Data flow

Flutter Driver App
-> device GPS (Geolocator)
-> authenticated WebSocket
-> Python FastAPI
-> Redis latest-location cache + Pub/Sub
-> React Operations Dashboard

FastAPI also writes approved trip events, checkpoints and sampled location history to PostgreSQL/PostGIS.

The Flutter archive includes the MapLibre map and an optional WebSocket publisher. It does not include the FastAPI server, Redis server, PostgreSQL database or React dashboard.
