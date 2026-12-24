from functools import lru_cache

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

from .dburl import as_async_url, as_plain_dsn, normalise_ssl, split_ssl


class Settings(BaseSettings):
    """Runtime settings, read from AF_* environment variables or a .env file."""

    model_config = SettingsConfigDict(env_prefix="AF_", env_file=".env", extra="ignore")

    # development | staging | production. production refuses to start with development-only settings
    # (see production_problems below), so a missing line in the server's .env cannot go live unnoticed.
    environment: str = "development"

    database_url: str = Field(description="postgresql+asyncpg://user:pass@host:5432/db")
    jwt_secret: str = Field(min_length=32)
    jwt_issuer: str = "ambulance-first"
    access_token_minutes: int = 15
    # Password hashing: bcrypt cost (10 = OWASP minimum, about 4x faster sign-in than 12; stored hashes with another
    # cost are upgraded at the next sign-in) and how many hashes one worker runs at the same time.
    bcrypt_rounds: int = 10
    hash_concurrency: int = 2
    # Database connections per worker: pool_size kept open, up to db_max_overflow more under load.
    # Keep workers x (db_pool_size + db_max_overflow) + workers (realtime listener) below the server's max_connections.
    db_max_overflow: int = 5
    # Longest a single query may run (ms) before the database stops it.
    db_statement_timeout_ms: int = 15000
    # True when the API connects through PgBouncer in transaction mode (needed beyond a few servers).
    db_pgbouncer: bool = False
    # Behind PgBouncer (transaction mode) realtime LISTEN must reach PostgreSQL directly: its URL (else the main URL).
    db_listen_url: str = ""
    # Seconds the public, same-for-everyone answers are kept in memory (0 turns it off).
    public_cache_seconds: float = 5
    # API explorer pages (/docs, /redoc, /openapi.json). Turn off on the public production server: AF_API_DOCS=false.
    api_docs: bool = True
    refresh_token_days: int = 30
    cors_origins: list[str] = []
    # Development: also accept any http://localhost:<port> / 127.0.0.1 page (Flutter web, Vite, Live Server).
    # Set false in production and list the real origins in cors_origins.
    cors_allow_localhost: bool = True
    login_max_failures: int = 5
    login_lock_minutes: int = 15
    # Failed sign-ins allowed from one address per window before 429 (0 turns it off). Successful ones never count.
    login_ip_max_failures: int = 30
    login_ip_window_minutes: int = 10
    # af_system_settings key holding the af_providers id of Ambulance First's own fleet.
    house_provider_setting_key: str = "house_provider_id"
    db_pool_size: int = 10
    # SSL to PostgreSQL: disable | allow | prefer | require | verify-ca | verify-full (true/false also work).
    # Empty = whatever ?ssl= / ?sslmode= in database_url says, else the driver default (prefer).
    # A local server without SSL needs "disable".
    db_ssl: str = ""

    # Password reset e-mail
    # Where people open links from e-mails: the web dashboard's address as people reach it (it serves
    # /reset-password and /verify/<token> for everyone, including Customer, Driver and Provider app users).
    # Example: http://localhost:5173 (npm run dev) or https://dashboard.yourcompany.in
    dashboard_url: str = "http://localhost:5173"
    # Optional overrides; empty = dashboard_url + /reset-password and dashboard_url + /verify.
    password_reset_url: str = ""
    reset_token_minutes: int = 30
    # Document upload page for people being verified (doctors, nurses, providers): the dashboard serves /verify/<token>.
    verification_url: str = ""
    verification_link_days: int = 14
    reset_requests_per_hour: int = 3
    # smtp: send for real | console: print the e-mail (local dev only) | memory: keep in a list (tests)
    # | disabled: send nothing (the API still answers 202, so the apps behave the same)
    email_backend: str = "disabled"
    email_from: str = "Ambulance First <no-reply@example.com>"
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_username: str = ""
    smtp_password: str = ""
    smtp_starttls: bool = True
    smtp_ssl: bool = False                 # true for port 465 (implicit TLS); port 465 turns it on by itself

    # File uploads (verification documents). local: files under storage_dir | s3: an S3-compatible bucket
    storage_backend: str = "local"
    storage_dir: str = "./storage"
    s3_bucket: str = ""
    s3_region: str = ""
    s3_endpoint_url: str = ""          # leave empty for AWS; set for other S3-compatible stores
    upload_max_mb: int = 10

    # Online payment through Razorpay payment links. Empty key = online payment switched off (503).
    razorpay_key_id: str = ""
    razorpay_key_secret: str = ""
    razorpay_webhook_secret: str = ""
    razorpay_api_url: str = "https://api.razorpay.com/v1"
    payment_link_minutes: int = 60
    # Where Razorpay sends the customer after paying (optional), e.g. https://app.example.com/payment-done
    payment_callback_url: str = ""

    # Push notifications through Firebase Cloud Messaging (HTTP v1). Empty = push switched off.
    fcm_project_id: str = ""
    fcm_service_account_file: str = ""   # path to the Firebase service-account JSON on the server

    # Live driver GPS. With a Redis URL, fixes live in Redis (TTL + GEO index + pub/sub) and PostgreSQL gets a
    # throttled copy; empty = every fix goes to PostgreSQL as before. Example: redis://localhost:6379/0
    redis_url: str = ""
    live_location_ttl_seconds: int = 300     # a driver with no fix for this long drops off the live map
    # (the Driver app sends a fix every 120 s while on duty, so this allows two missed fixes)
    location_persist_seconds: int = 30       # at most one PostgreSQL write per driver in this window
    active_trip_cache_seconds: int = 10
    nearest_max_age_minutes: int = 5         # PostgreSQL fallback for nearest-ambulance search

    # Place search and pickup -> destination road distance (app/services/geo.py).
    # osm: OpenStreetMap Nominatim + OSRM (public servers are for development only; set your own URLs for production)
    # google: Google Geocoding + Routes API with google_maps_api_key (a server key, not the app's browser key)
    # off: no lookups; distance is the straight-line estimate
    geo_provider: str = "osm"
    google_maps_api_key: str = ""
    nominatim_url: str = "https://nominatim.openstreetmap.org"
    osrm_url: str = "https://router.project-osrm.org"
    geo_country: str = "in"                  # ISO country code to search in; empty = worldwide
    geo_user_agent: str = "AmbulanceFirst/1.0"  # Nominatim asks for an identifying User-Agent
    geo_timeout_seconds: float = 6.0
    geo_search_per_minute: int = 60          # per client IP, for the public search endpoint
    # Map tiles for the apps' map screens, served through /api/v1/geo/tiles. Any {z}/{x}/{y} PNG server works.
    tile_url: str = "https://tile.openstreetmap.org/{z}/{x}/{y}.png"
    # Use the computer's proxy settings (HTTPS_PROXY / Windows proxy) for map lookups. Set false if a stale
    # proxy setting breaks them.
    geo_use_system_proxy: bool = True

    @field_validator("nominatim_url", "osrm_url", "tile_url")
    @classmethod
    def _no_placeholder_hosts(cls, v: str, info):  # noqa: ANN001
        """README examples such as http://your-server:8080 are not real servers: keep the free public default."""
        defaults = {"nominatim_url": "https://nominatim.openstreetmap.org",
                    "osrm_url": "https://router.project-osrm.org",
                    "tile_url": "https://tile.openstreetmap.org/{z}/{x}/{y}.png"}
        v = (v or "").strip()
        if not v or any(p in v.lower() for p in ("your-server", "your_server", "example.com", "<", "changeme")):
            return defaults[info.field_name]
        return v

    @field_validator("dashboard_url", "password_reset_url", "verification_url")
    @classmethod
    def _no_placeholder_links(cls, v: str) -> str:
        """README examples (dashboard.example.com, your-server) are not real sites: fall back to dashboard_url."""
        v = (v or "").strip().rstrip("/")
        if any(p in v.lower() for p in ("example.com", "your-server", "your_server", "yourcompany", "<", "changeme")):
            return ""
        return v

    @property
    def dashboard_base(self) -> str:
        return self.dashboard_url or "http://localhost:5173"

    @property
    def reset_link_base(self) -> str:
        return self.password_reset_url or f"{self.dashboard_base}/reset-password"

    @property
    def verification_link_base(self) -> str:
        return self.verification_url or f"{self.dashboard_base}/verify"

    @field_validator("database_url")
    @classmethod
    def _async_driver(cls, v: str) -> str:
        """SQLAlchemy URL without ssl/sslmode in it; the SSL mode is passed separately (see db_ssl_mode)."""
        _, mode = split_ssl(v.strip())   # raises early on an unknown SSL value
        return as_async_url(v.strip())

    @field_validator("db_ssl")
    @classmethod
    def _ssl_mode(cls, v: str) -> str:
        return normalise_ssl(v) or ""

    @property
    def db_ssl_mode(self) -> str | None:
        """AF_DB_SSL if set, else ?ssl= / ?sslmode= from the URL, else None (driver default)."""
        return self.db_ssl or split_ssl(self.database_url)[1]

    @property
    def engine_url(self) -> str:
        """SQLAlchemy URL with the SSL setting taken out (it goes in connect_args instead)."""
        return split_ssl(self.database_url)[0]

    @property
    def listen_dsn(self) -> str:
        """Plain asyncpg DSN for the LISTEN connection used by realtime (SSL taken out, see db_ssl_mode)."""
        return as_plain_dsn(self.db_listen_url or self.engine_url)


def production_problems(s: Settings) -> tuple[list[str], list[str]]:
    """(errors, warnings) for AF_ENVIRONMENT=production. Errors stop the API at start-up; warnings are logged."""
    errors: list[str] = []
    warnings: list[str] = []
    if s.environment.strip().lower() != "production":
        return errors, warnings
    if s.cors_allow_localhost:
        errors.append("AF_CORS_ALLOW_LOCALHOST must be false: any page on localhost could call the API.")
    if not s.cors_origins:
        warnings.append("AF_CORS_ORIGINS is empty: only same-origin pages (dashboard served with the API) can call it.")
    if any(o.startswith("http://") and "localhost" not in o and "127.0.0.1" not in o for o in s.cors_origins):
        warnings.append("AF_CORS_ORIGINS lists a plain http:// origin; use https:// in production.")
    if s.api_docs:
        errors.append("AF_API_DOCS must be false on the production server.")
    if s.email_backend in ("console", "memory"):
        errors.append(f"AF_EMAIL_BACKEND={s.email_backend} is for development; use smtp (or disabled).")
    elif s.email_backend == "disabled":
        warnings.append("AF_EMAIL_BACKEND=disabled: password-reset and credential e-mails are not sent.")
    if s.email_backend == "smtp" and not s.smtp_host:
        errors.append("AF_EMAIL_BACKEND=smtp needs AF_SMTP_HOST.")
    for name in ("dashboard_url", "password_reset_url", "verification_url"):
        v = getattr(s, name)
        if v and ("localhost" in v or "127.0.0.1" in v or v.startswith("http://")):
            errors.append(f"AF_{name.upper()}={v} is not a public https:// address; links in e-mails would not open.")
    if not s.dashboard_url:
        errors.append("AF_DASHBOARD_URL must be your public dashboard address (used in e-mail links).")
    if s.storage_backend == "s3" and not s.s3_bucket:
        errors.append("AF_STORAGE_BACKEND=s3 needs AF_S3_BUCKET.")
    if s.storage_backend == "local":
        warnings.append("AF_STORAGE_BACKEND=local: every API server must share AF_STORAGE_DIR (or use s3).")
    if s.razorpay_key_id and not s.razorpay_webhook_secret:
        errors.append("AF_RAZORPAY_WEBHOOK_SECRET is required when Razorpay is switched on.")
    if s.geo_provider == "osm" and ("openstreetmap.org" in s.nominatim_url or "project-osrm.org" in s.osrm_url):
        warnings.append("AF_GEO_PROVIDER=osm uses the free public OSM servers, which forbid production traffic: "
                        "set AF_NOMINATIM_URL/AF_OSRM_URL to your own servers or use AF_GEO_PROVIDER=google.")
    if "tile.openstreetmap.org" in s.tile_url:
        warnings.append("AF_TILE_URL is the public OSM tile server, which forbids heavy app use: use a tile provider.")
    if not s.redis_url:
        warnings.append("AF_REDIS_URL is empty: live GPS and the sign-in throttle stay per worker.")
    if s.access_token_minutes > 60:
        warnings.append("AF_ACCESS_TOKEN_MINUTES above 60 keeps stolen tokens valid for long.")
    return errors, warnings


@lru_cache
def get_settings() -> Settings:
    return Settings()  # type: ignore[call-arg]
