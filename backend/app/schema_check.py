"""Start-up check that the database has every migration this API needs.

Without it, a missing migration shows up later as a 500 on some request ("column ... does not exist").
The API refuses to start instead and names the file to run.
"""
import logging

from sqlalchemy import text

log = logging.getLogger("af.schema")

# (migration file, table, column) the API reads; one or more per migration is enough to tell it has run.
REQUIRED = [
    ("001_backend_support.sql", "af_user_credentials", "password_hash"),
    ("001_backend_support.sql", "af_refresh_tokens", "token_hash"),
    ("001_backend_support.sql", "af_service_requests", "workflow_status"),
    ("001_backend_support.sql", "af_ops_records", "kind"),
    ("002_connect_everything.sql", "af_refresh_tokens", "push_token"),
    ("002_connect_everything.sql", "af_documents", "verification_ref"),
    ("002_connect_everything.sql", "af_payments", "payment_link_url"),
    ("003_route_distance.sql", "af_service_requests", "route_distance_km"),
    ("004_clinician_refunds_payouts.sql", "af_care_requests", "selected_professional_id"),
    ("004_clinician_refunds_payouts.sql", "af_refunds", "approved_by"),
    ("005_provider_types_visit_fares.sql", "af_care_requests", "visit_hours"),
]


# Indexes the API runs without, but slowly at scale: a missing one is logged as a warning at start-up.
RECOMMENDED_INDEXES = [
    ("006_scale_indexes.sql", "idx_af_requests_created"),
    ("006_scale_indexes.sql", "idx_af_requests_customer_created"),
    ("006_scale_indexes.sql", "idx_af_requests_workflow_created"),
    ("006_scale_indexes.sql", "idx_af_trip_assignments_driver"),
    ("006_scale_indexes.sql", "idx_af_users_phone"),
    ("006_scale_indexes.sql", "idx_af_user_roles_role"),
]


class SchemaNotReady(RuntimeError):
    pass


async def check_schema(conn) -> None:
    rows = (await conn.execute(text("""
        SELECT table_name, column_name FROM information_schema.columns
        WHERE table_schema = current_schema()"""))).all()
    have = {(r[0], r[1]) for r in rows}
    missing: dict[str, list[str]] = {}
    for migration, table, column in REQUIRED:
        if (table, column) not in have:
            missing.setdefault(migration, []).append(f"{table}.{column}")
    if not missing:
        sos = (await conn.execute(text("""SELECT pg_get_constraintdef(oid) FROM pg_constraint
            WHERE conname = 'af_ops_records_kind_check'"""))).scalar()
        if sos is not None and "SOS" not in sos:
            missing["002_connect_everything.sql"] = ["af_ops_records kind SOS"]
    if missing:
        files = sorted(missing)
        lines = [f"  {f}: missing {', '.join(missing[f])}" for f in files]
        raise SchemaNotReady(
            "The database is missing migration(s) " + ", ".join(files) + ":\n" + "\n".join(lines) +
            "\nAsk the DB team to run them in order, as the database owner, for example:\n" +
            "\n".join(f"  psql -U postgres -d <database> -f migrations/{f}" for f in files) +
            "\nThen start the API again.")
    have_idx = {r[0] for r in await conn.execute(text(
        "SELECT indexname FROM pg_indexes WHERE schemaname = current_schema()"))}
    lacking = sorted({m for m, i in RECOMMENDED_INDEXES if i not in have_idx})
    if lacking:
        log.warning("Database indexes for large data are missing: run %s (safe on a live database). The API works "
                    "without them but slows down as bookings grow.", ", ".join(f"migrations/{m}" for m in lacking))
    denied = [f"{t}.{c}" for _m, t, c in REQUIRED if not (await conn.execute(
        text("SELECT has_column_privilege(current_user, :t, :c, 'SELECT') AND has_column_privilege(current_user, :t, :c, 'UPDATE')"), {"t": t, "c": c})).scalar()]
    if denied:
        raise SchemaNotReady(
            "The API's database user cannot read or update " + ", ".join(denied) + ". Re-run the latest migration "
            "as the database owner (its last section grants the af_backend role), then start the API again.")
