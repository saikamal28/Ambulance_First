"""Verification documents: the public upload page behind a verification link, and private reading for reviewers.

A verification application (af_ops_records kind VERIFICATION_APPLICATION, written by the Admin dashboard)
carries a link token. The person opens /verify/<token> on the dashboard; that page calls the public
endpoints here, which accept files only for that application's required documents while the link is valid.
Files go to private storage (services/storage.py) and a row in af_documents. Reviewers read them through
GET /api/v1/documents/{id}/file: never through a public URL.
"""
import json
import secrets
from datetime import UTC, date, datetime, timedelta
from uuid import UUID

from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncConnection

from ..config import get_settings
from ..db import get_conn
from ..deps import require_roles
from ..principal import Principal
from ..roles import Role
from ..services import email as mail
from ..services import fares
from ..services import storage
from ..services.bookings import NOTIFY_CHANNEL
from ..services.notifications import notify_users, staff_user_ids

router = APIRouter(prefix="/api/v1", tags=["documents"])
reviewers = require_roles(Role.ADMIN, Role.REGISTRAR, Role.SUPERVISOR, Role.OPERATOR)
uploaders = require_roles(Role.ADMIN, Role.REGISTRAR)

CLOSED = {"APPROVED", "APPROVED_WITH_RESTRICTIONS", "REJECTED", "SUSPENDED", "ARCHIVED"}
MAX_VERSIONS = 10


def _now_label() -> str:
    return datetime.now(UTC).isoformat().replace("+00:00", "Z")


def _expiry(label: str | None) -> date | None:
    """The dashboard writes link expiry as '21 Dec 2026' (or ISO)."""
    if not label:
        return None
    for fmt in ("%d %b %Y", "%Y-%m-%d"):
        try:
            return datetime.strptime(label[:11].strip(), fmt).date()
        except ValueError:
            continue
    return None


async def _application_by_token(conn: AsyncConnection, token: str, *, lock: bool = False) -> tuple[str, dict]:
    if len(token) < 8:
        raise HTTPException(404, "This link is not valid.")
    row = (await conn.execute(text("""SELECT record_id, data FROM af_ops_records WHERE kind = 'VERIFICATION_APPLICATION'
        AND (data->'link'->>'token' = :t OR data->>'linkToken' = :t) LIMIT 1""" + (" FOR UPDATE" if lock else "")),
        {"t": token})).first()
    if row is None:
        raise HTTPException(404, "This link is not valid.")
    app = dict(row.data)
    link = app.get("link") or {}
    if link.get("isRevoked"):
        raise HTTPException(410, "This link was withdrawn. Ask the Ambulance First team for a new one.")
    exp = _expiry(link.get("expiryTime"))
    if exp and exp < datetime.now(UTC).date():
        raise HTTPException(410, "This link has expired. Ask the Ambulance First team for a new one.")
    if app.get("status") in CLOSED:
        raise HTTPException(410, "This application is already closed.")
    return row.record_id, app


async def _save_app(conn: AsyncConnection, record_id: str, app: dict) -> None:
    await conn.execute(text("""UPDATE af_ops_records SET data = CAST(:d AS jsonb), updated_at = now()
        WHERE kind = 'VERIFICATION_APPLICATION' AND record_id = :i"""), {"d": json.dumps(app), "i": record_id})
    await conn.execute(text("SELECT pg_notify(:c, :p)"), {"c": NOTIFY_CHANNEL, "p": json.dumps(
        {"t": "ops", "kinds": ["VERIFICATION_APPLICATION"], "by": "verification-link"})})


def _public_view(record_id: str, app: dict) -> dict:
    link = app.get("link") or {}
    return {
        "applicationId": record_id, "status": app.get("status"), "subjectType": app.get("subjectType"),
        "subjectName": app.get("subjectName"), "recipientName": link.get("recipientName"),
        "targetSubject": link.get("targetSubject"), "expiresOn": link.get("expiryTime"),
        "submittedAt": app.get("submittedAt"),
        "documents": [{
            "id": d.get("id"), "label": d.get("label"), "category": d.get("category"), "status": d.get("status"),
            "rule": d.get("rule"), "ruleNote": d.get("ruleNote"), "hasExpiry": d.get("hasExpiry", False),
            "requiresIssuer": d.get("requiresIssuer", False), "requiresDocNumber": d.get("requiresDocNumber", False),
            "versions": len(d.get("versions") or []),
            "lastFileName": ((d.get("versions") or [{}])[-1] or {}).get("fileName"),
            "reviewerComment": ((d.get("versions") or [{}])[-1] or {}).get("reviewerComment"),
        } for d in app.get("documents") or []],
    }


async def _subject(conn: AsyncConnection, app: dict, doc: dict) -> dict:
    """af_documents needs exactly one of provider / driver / ambulance (the DB team's rule)."""
    kind, ref = app.get("subjectType"), str(app.get("subjectId") or "")
    is_driver_doc = kind == "Driver" or str(doc.get("label", "")).startswith("[Driver]")
    if kind == "Ambulance" and not is_driver_doc:
        aid = (await conn.execute(text("SELECT id FROM af_ambulances WHERE vehicle_code = :r OR id::text = :r LIMIT 1"),
                                  {"r": ref})).scalar()
        if aid:
            return {"ambulance_id": aid}
    if is_driver_doc:
        if kind == "Ambulance":  # combined ambulance + driver application: the driver on that vehicle
            did = (await conn.execute(text("""SELECT da.driver_id FROM af_driver_ambulance_assignments da
                JOIN af_ambulances a ON a.id = da.ambulance_id WHERE (a.vehicle_code = :r OR a.id::text = :r)
                AND da.unassigned_at IS NULL LIMIT 1"""), {"r": ref})).scalar()
        else:
            did = (await conn.execute(text("SELECT id FROM af_drivers WHERE driver_code = :r OR id::text = :r LIMIT 1"),
                                      {"r": ref})).scalar()
        if did:
            return {"driver_id": did}
    if kind == "Provider":
        pid = (await conn.execute(text("SELECT id FROM af_providers WHERE id::text = :r OR provider_code = :r LIMIT 1"),
                                  {"r": ref})).scalar()
        if pid:
            return {"provider_id": pid}
    if kind in fares.SUBJECT_TYPES:
        row = (await conn.execute(text("SELECT id, provider_id FROM af_healthcare_professionals WHERE id::text = :r"),
                                  {"r": ref})).first()
        if row:
            return {"provider_id": row.provider_id, "professional_id": row.id}
    raise HTTPException(409, "This application is not linked to a driver, ambulance or professional record yet. "
                             "Ask the Ambulance First team to check it.")


async def _store_upload(conn: AsyncConnection, record_id: str, app: dict, document_id: str, file: UploadFile,
                        uploaded_by: UUID | None, meta: dict) -> dict:
    doc = next((d for d in app.get("documents") or [] if d.get("id") == document_id), None)
    if doc is None:
        raise HTTPException(404, "That document is not part of this application.")
    if len(doc.get("versions") or []) >= MAX_VERSIONS:
        raise HTTPException(409, "Too many uploads for this document. Ask the Ambulance First team.")
    limit = get_settings().upload_max_mb * 1024 * 1024
    data = await file.read(limit + 1)
    if not data:
        raise HTTPException(422, "The file is empty.")
    if len(data) > limit:
        raise HTTPException(413, f"The file is larger than {get_settings().upload_max_mb} MB.")
    ctype = storage.sniff_type(data, file.content_type)
    if ctype is None:
        raise HTTPException(415, "Upload a PDF or a photo (JPG, PNG, WEBP or HEIC).")
    subject = await _subject(conn, app, doc)
    expiry = None
    if meta.get("expiryDate"):
        try:
            expiry = date.fromisoformat(meta["expiryDate"])
        except ValueError:
            raise HTTPException(422, "Expiry date must look like 2027-03-31.") from None
    key = storage.new_key("verification", ctype)
    await storage.put(key, data, ctype)
    doc_row = (await conn.execute(text("""
        INSERT INTO af_documents (provider_id, driver_id, ambulance_id, professional_id, document_type, original_filename,
            storage_key, mime_type, file_size_bytes, uploaded_by, verification_status, verification_ref, requirement_key,
            document_number, issuer, expiry_date)
        VALUES (:pr, :dr, :am, :pf, :t, :fn, :k, :mt, :sz, :u, 'pending', :ref, :rk, :dn, :is, :ex) RETURNING id"""),
        {"pr": subject.get("provider_id"), "dr": subject.get("driver_id"), "am": subject.get("ambulance_id"),
         "pf": subject.get("professional_id"), "t": (doc.get("requirementKey") or doc.get("label") or "document")[:100],
         "fn": (file.filename or "upload")[:255], "k": key, "mt": ctype, "sz": len(data), "u": uploaded_by,
         "ref": record_id, "rk": doc.get("requirementKey"), "dn": meta.get("documentNumber"), "is": meta.get("issuer"),
         "ex": expiry})).scalar_one()
    versions = list(doc.get("versions") or [])
    versions.append({k: v for k, v in {
        "versionNumber": len(versions) + 1, "fileName": file.filename or "upload", "fileSizeMb": round(len(data) / 1048576, 2),
        "fileUrl": f"/api/v1/documents/{doc_row}/file", "documentId": str(doc_row), "mimeType": ctype,
        "uploadedAt": _now_label(), "documentNumber": meta.get("documentNumber"), "issuer": meta.get("issuer"),
        "issueDate": meta.get("issueDate"), "expiryDate": meta.get("expiryDate"), "applicability": "Applicable",
    }.items() if v is not None})
    doc.update({"versions": versions, "status": "Uploaded (pending review)"})
    if meta.get("expiryDate"):
        doc["expiryDate"] = meta["expiryDate"]
    link = app.setdefault("link", {})
    if link.get("status") not in ("Submitted",):
        link["status"] = "In progress"
    link.setdefault("openedTime", _now_label())
    app["lastUpdatedAt"] = _now_label()
    await _save_app(conn, record_id, app)
    return {"documentId": str(doc_row), "version": versions[-1]}


async def _fare_view(conn: AsyncConnection, app: dict) -> dict:
    """Home Care providers confirm their per-visit fare on the upload page."""
    if app.get("subjectType") not in fares.SUBJECT_TYPES:
        return {"asksFare": False}
    first, extra = fares.fares_of(await fares.profile(conn, str(app.get("subjectId") or "")))
    return {"asksFare": True, "firstHourRupees": first, "extraHourRupees": extra}


class FareIn(BaseModel):
    firstHourRupees: int = Field(ge=0, le=fares.MAX_RUPEES)
    extraHourRupees: int | None = Field(default=None, ge=0, le=fares.MAX_RUPEES)


@router.get("/public/verification/{token}")
async def open_link(token: str, conn: AsyncConnection = Depends(get_conn, scope="function")):
    record_id, app = await _application_by_token(conn, token, lock=True)
    link = app.setdefault("link", {})
    if not link.get("openedTime"):
        link["openedTime"] = _now_label()
        if link.get("status") in (None, "Not sent", "Sent", "Link shared", "Sent (mock delivery)"):
            link["status"] = "Opened"
        await _save_app(conn, record_id, app)
        await conn.commit()
    return _public_view(record_id, app) | await _fare_view(conn, app)


@router.put("/public/verification/{token}/fare")
async def set_fare_by_link(token: str, body: FareIn, conn: AsyncConnection = Depends(get_conn, scope="function")):
    """The provider's estimated pay per visit: first hour, then each extra hour."""
    record_id, app = await _application_by_token(conn, token, lock=True)
    if app.get("subjectType") not in fares.SUBJECT_TYPES:
        raise HTTPException(409, "This link is not for a Home Care provider.")
    hid = str(app.get("subjectId") or "")
    if not (await conn.execute(text("SELECT 1 FROM af_healthcare_professionals WHERE id::text = :h"), {"h": hid})).first():
        raise HTTPException(409, "This application is not linked to a provider record yet.")
    await fares.set_fares(conn, hid, body.firstHourRupees, body.extraHourRupees, None)
    app.setdefault("history", []).insert(0, {"id": f"H-{secrets.token_hex(4)}", "timestamp": _now_label(),
        "actor": app.get("subjectName") or "Applicant", "actorRole": "Applicant", "action": "Visit fare set",
        "newValue": f"Rs {body.firstHourRupees} first hour, Rs {fares.extra_hour(body.firstHourRupees, body.extraHourRupees)} each extra hour"})
    await _save_app(conn, record_id, app)
    await conn.commit()
    return _public_view(record_id, app) | await _fare_view(conn, app)


@router.post("/public/verification/{token}/documents", status_code=201)
async def upload_by_link(token: str, documentId: str = Form(...), file: UploadFile = File(...),
                         documentNumber: str | None = Form(default=None, max_length=100),
                         issuer: str | None = Form(default=None, max_length=150),
                         issueDate: str | None = Form(default=None, max_length=10),
                         expiryDate: str | None = Form(default=None, max_length=10),
                         conn: AsyncConnection = Depends(get_conn, scope="function")):
    record_id, app = await _application_by_token(conn, token, lock=True)
    out = await _store_upload(conn, record_id, app, documentId, file, None,
                              {"documentNumber": documentNumber, "issuer": issuer, "issueDate": issueDate,
                               "expiryDate": expiryDate})
    await conn.commit()
    return out | {"application": _public_view(record_id, app) | await _fare_view(conn, app)}


@router.post("/public/verification/{token}/submit")
async def submit_by_link(token: str, conn: AsyncConnection = Depends(get_conn, scope="function")):
    """The person says they are done. Every required document needs at least one file."""
    record_id, app = await _application_by_token(conn, token, lock=True)
    missing = [d.get("label") for d in app.get("documents") or []
               if d.get("rule") == "Required" and not d.get("versions")]
    if missing:
        raise HTTPException(409, {"code": "DOCUMENTS_MISSING", "message": "Upload every required document first.",
                                  "missing": missing})
    fare = await _fare_view(conn, app)
    if fare["asksFare"] and fare.get("firstHourRupees") is None:
        raise HTTPException(409, {"code": "FARE_MISSING", "message": "Enter your estimated fare for the first hour of a visit first."})
    app["status"] = "RESUBMITTED" if app.get("status") == "CORRECTION_REQUIRED" else "SUBMITTED"
    app["submittedAt"] = _now_label()
    app["lastUpdatedAt"] = app["submittedAt"]
    app.setdefault("link", {})["status"] = "Submitted"
    await _save_app(conn, record_id, app)
    await notify_users(conn, await staff_user_ids(conn, ("admin", "registrar")), "VERIFICATION_SUBMITTED",
                       f"Documents submitted: {app.get('subjectName') or record_id}",
                       f"{app.get('subjectName') or 'An applicant'} uploaded their documents. Review application {record_id}.")
    await conn.commit()
    return _public_view(record_id, app) | fare


@router.post("/verification/{application_id}/documents", status_code=201)
async def upload_by_staff(application_id: str, documentId: str = Form(...), file: UploadFile = File(...),
                          documentNumber: str | None = Form(default=None, max_length=100),
                          issuer: str | None = Form(default=None, max_length=150),
                          issueDate: str | None = Form(default=None, max_length=10),
                          expiryDate: str | None = Form(default=None, max_length=10),
                          p: Principal = Depends(uploaders), conn: AsyncConnection = Depends(get_conn, scope="function")):
    """Admin adds a document someone sent by e-mail or brought in person."""
    row = (await conn.execute(text("""SELECT record_id, data FROM af_ops_records WHERE kind = 'VERIFICATION_APPLICATION'
        AND record_id = :i FOR UPDATE"""), {"i": application_id})).first()
    if row is None:
        raise HTTPException(404, "Application not found")
    app = dict(row.data)
    out = await _store_upload(conn, row.record_id, app, documentId, file, p.user_id,
                              {"documentNumber": documentNumber, "issuer": issuer, "issueDate": issueDate,
                               "expiryDate": expiryDate})
    await conn.commit()
    return out


class SendLinkIn(BaseModel):
    email: EmailStr | None = None          # otherwise the address on the person's record
    actor: str | None = Field(default=None, max_length=150)


async def _recipient(conn: AsyncConnection, app: dict) -> tuple[str | None, str]:
    """(e-mail, name) of the person being verified, from their record."""
    kind, ref = app.get("subjectType"), str(app.get("subjectId") or "")
    if kind in fares.SUBJECT_TYPES:
        row = (await conn.execute(text("""SELECT u.email, h.full_name FROM af_healthcare_professionals h
            LEFT JOIN af_users u ON u.id = h.user_id WHERE h.id::text = :r"""), {"r": ref})).first()
        if row:
            return row.email, row.full_name
    if kind == "Provider":
        row = (await conn.execute(text("""SELECT contact_email, COALESCE(contact_name, provider_name) AS n FROM af_providers
            WHERE id::text = :r OR provider_code = :r LIMIT 1"""), {"r": ref})).first()
        if row:
            return row.contact_email, row.n
    if kind == "Driver":
        row = (await conn.execute(text("""SELECT u.email, d.full_name FROM af_drivers d LEFT JOIN af_users u ON u.id = d.user_id
            WHERE d.id::text = :r OR d.driver_code = :r LIMIT 1"""), {"r": ref})).first()
        if row:
            return row.email, row.full_name
    return None, str(app.get("subjectName") or "")


@router.post("/admin/verification/{application_id}/send-link")
async def send_link(application_id: str, body: SendLinkIn, p: Principal = Depends(uploaders),
                    conn: AsyncConnection = Depends(get_conn, scope="function")):
    """E-mails the person their document upload link. A link the server made before is kept (so a reminder
    opens the same page); otherwise a new unguessable token replaces the dashboard's placeholder."""
    row = (await conn.execute(text("""SELECT record_id, data FROM af_ops_records WHERE kind = 'VERIFICATION_APPLICATION'
        AND record_id = :i FOR UPDATE"""), {"i": application_id})).first()
    if row is None:
        raise HTTPException(404, "Application not found. Wait a moment and try again.")
    app = dict(row.data)
    if app.get("status") in CLOSED:
        raise HTTPException(409, "This application is already closed.")
    found, name = await _recipient(conn, app)
    to = str(body.email or found or "").strip()
    if not to:
        raise HTTPException(422, {"code": "NO_EMAIL", "message": "This person has no e-mail address on record. "
                                  "Add one, or copy the link and share it yourself."})
    s = get_settings()
    link = app.setdefault("link", {})
    expiry = _expiry(link.get("expiryTime"))
    reuse = (str(link.get("token") or "").startswith("lnk_") and not link.get("isRevoked")
             and (expiry is None or expiry >= datetime.now(UTC).date()))
    if not reuse:
        link["token"] = "lnk_" + secrets.token_urlsafe(24)
        link["isRevoked"] = False
        link["expiryTime"] = (datetime.now(UTC).date() + timedelta(days=s.verification_link_days)).strftime("%d %b %Y")
    app["linkToken"] = link["token"]
    url = f"{s.verification_link_base}/{link['token']}"
    emailed = s.email_backend not in ("", "disabled")
    now = _now_label()
    link.update({"channel": "Email", "recipientEmail": to, "recipientName": link.get("recipientName") or name,
                 "sentTime": now, "attemptsCount": int(link.get("attemptsCount") or 0) + 1})
    if link.get("status") in (None, "", "Not sent", "Revoked", "Expired", "Link shared", "Sent (mock delivery)", "Sent"):
        link["status"] = "Sent" if emailed else "Link shared"
    app.setdefault("history", []).insert(0, {
        "id": f"H-{secrets.token_hex(4)}", "timestamp": now, "actor": body.actor or "Admin", "actorRole": "Admin",
        "action": "Verification Link E-mailed" if emailed else "Verification Link Created (e-mail is off)",
        "newValue": to})
    app["lastUpdatedAt"] = now
    await _save_app(conn, row.record_id, app)
    await conn.commit()
    what = {"Doctor": "doctor", "Nurse": "nurse", "Provider": "care provider", "Driver": "driver"}.get(
        str(app.get("subjectType")), "partner")
    subject, text_body, html_body = mail.verification_link_email(name or "there", url, what, link["expiryTime"])
    await mail.send_email(to, subject, text_body, html_body)
    return {"emailed": emailed, "to": to, "url": url, "link": link}


@router.get("/documents/{document_id}/file")
async def read_document(document_id: UUID, _: Principal = Depends(reviewers), conn: AsyncConnection = Depends(get_conn, scope="function")):
    """Reviewers only. Sent with no-store so the browser does not keep a copy."""
    row = (await conn.execute(text("SELECT storage_key, mime_type, original_filename FROM af_documents WHERE id = :i"),
                              {"i": document_id})).first()
    if row is None:
        raise HTTPException(404, "Document not found")
    try:
        data = await storage.get(row.storage_key)
    except storage.StorageError as e:
        raise HTTPException(404, str(e)) from None
    safe = "".join(c for c in (row.original_filename or "document") if c.isalnum() or c in "._- ")[:120] or "document"
    return Response(data, media_type=row.mime_type or "application/octet-stream", headers={
        "Content-Disposition": f'inline; filename="{safe}"', "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff"})
