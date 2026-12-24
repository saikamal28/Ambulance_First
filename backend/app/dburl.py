"""One place that turns AF_DATABASE_URL into what SQLAlchemy and plain asyncpg each need.

People copy PostgreSQL URLs from many tools, so the SSL setting arrives as `?ssl=...` (asyncpg/SQLAlchemy),
`?sslmode=...` (libpq, psql, pgAdmin) or not at all. SQLAlchemy and asyncpg read those differently, and a
value one of them does not understand can be sent to the server as a setting or ignored, which shows up as
"connection was closed in the middle of operation" on servers that do not speak SSL. So: take the SSL value
out of the URL, normalise it, and hand it to both drivers as the `ssl=` connect argument.
"""
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

SSL_MODES = ("disable", "allow", "prefer", "require", "verify-ca", "verify-full")
_ALIASES = {"false": "disable", "0": "disable", "off": "disable", "no": "disable", "none": "disable",
            "true": "require", "1": "require", "on": "require", "yes": "require"}
_SSL_KEYS = ("ssl", "sslmode")


def normalise_ssl(value: str | None) -> str | None:
    """'false', 'off', 'disable' -> 'disable'; 'true' -> 'require'; libpq modes kept; empty -> None (driver default)."""
    v = (value or "").strip().lower().replace("_", "-")
    if not v:
        return None
    v = _ALIASES.get(v, v)
    if v not in SSL_MODES:
        raise ValueError(f"Unknown SSL setting {value!r}: use one of {', '.join(SSL_MODES)}")
    return v


def split_ssl(url: str) -> tuple[str, str | None]:
    """Return (url without ssl/sslmode in its query, normalised SSL mode from the URL or None)."""
    parts = urlsplit(url)
    mode = None
    kept = []
    for k, v in parse_qsl(parts.query, keep_blank_values=True):
        if k.lower() in _SSL_KEYS:
            mode = normalise_ssl(v) or mode
        else:
            kept.append((k, v))
    return urlunsplit(parts._replace(query=urlencode(kept))), mode


def as_async_url(url: str) -> str:
    """postgres:// and postgresql:// -> postgresql+asyncpg:// (SQLAlchemy needs the driver name)."""
    for prefix in ("postgresql://", "postgres://"):
        if url.startswith(prefix):
            return "postgresql+asyncpg://" + url[len(prefix):]
    return url


def as_plain_dsn(url: str) -> str:
    """Any of the above -> postgresql:// for asyncpg.connect()."""
    return "postgresql://" + url.split("://", 1)[1]


def connect_args(mode: str | None) -> dict:
    return {"ssl": mode} if mode else {}
