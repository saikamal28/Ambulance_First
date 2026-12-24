"""Outgoing e-mail. Configure with AF_EMAIL_BACKEND and AF_SMTP_* (see .env.example)."""
import asyncio
import logging
import smtplib
import ssl
from email.message import EmailMessage

from ..config import get_settings

log = logging.getLogger("af.email")
# The "memory" backend appends here; tests read it.
OUTBOX: list[EmailMessage] = []


def _build(to: str, subject: str, text_body: str, html_body: str | None) -> EmailMessage:
    msg = EmailMessage()
    s = get_settings()
    sender = s.email_from
    if "example.com" in sender.lower() and "@" in s.smtp_username:
        sender = f"Ambulance First <{s.smtp_username}>"   # placeholder From: use the SMTP account's own address
    msg["From"] = sender
    msg["To"] = to
    msg["Subject"] = subject
    msg.set_content(text_body)
    if html_body:
        msg.add_alternative(html_body, subtype="html")
    return msg


def _send_smtp(msg: EmailMessage) -> None:
    s = get_settings()
    if not s.smtp_host:
        raise RuntimeError("AF_SMTP_HOST is empty")
    ctx = ssl.create_default_context()
    if s.smtp_ssl or s.smtp_port == 465:          # implicit TLS (port 465)
        smtp = smtplib.SMTP_SSL(s.smtp_host, s.smtp_port, timeout=20, context=ctx)
    else:
        smtp = smtplib.SMTP(s.smtp_host, s.smtp_port, timeout=20)
    with smtp:
        if s.smtp_starttls and not (s.smtp_ssl or s.smtp_port == 465):
            smtp.starttls(context=ctx)
        if s.smtp_username:
            smtp.login(s.smtp_username, s.smtp_password)
        smtp.send_message(msg)


async def send_email(to: str, subject: str, text_body: str, html_body: str | None = None, *,
                     raise_errors: bool = False) -> None:
    backend = get_settings().email_backend
    msg = _build(to, subject, text_body, html_body)
    try:
        if backend == "smtp":
            await asyncio.to_thread(_send_smtp, msg)
        elif backend == "console":
            print(f"--- e-mail to {to}: {subject}\n{text_body}\n---", flush=True)
        elif backend == "memory":
            OUTBOX.append(msg)
        else:
            log.warning("AF_EMAIL_BACKEND=%s: e-mail '%s' was not sent", backend, subject)
    except Exception:  # a mail outage must not break the API call that triggered it
        log.exception("sending e-mail '%s' failed", subject)
        if raise_errors:
            raise


def password_reset_email(name: str, link: str, minutes: int) -> tuple[str, str, str]:
    subject = "Reset your Ambulance First password"
    text_body = (
        f"Hello {name},\n\n"
        f"We received a request to reset the password for your Ambulance First account.\n"
        f"Open this link to choose a new password. It works once and expires in {minutes} minutes:\n\n"
        f"{link}\n\n"
        f"If you did not ask for this, ignore this e-mail; your password stays the same.\n\n"
        f"Ambulance First"
    )
    html_body = (
        f"<p>Hello {_esc(name)},</p>"
        f"<p>We received a request to reset the password for your Ambulance First account.</p>"
        f'<p><a href="{_esc(link)}" style="display:inline-block;padding:12px 20px;background:#087F5B;color:#fff;'
        f'border-radius:10px;text-decoration:none;font-weight:600">Choose a new password</a></p>'
        f"<p>The link works once and expires in {minutes} minutes.</p>"
        f"<p>If you did not ask for this, ignore this e-mail; your password stays the same.</p>"
        f"<p>Ambulance First</p>"
    )
    return subject, text_body, html_body


def verification_link_email(name: str, link: str, what: str, expires_on: str) -> tuple[str, str, str]:
    subject = "Upload your documents for Ambulance First"
    text_body = (
        f"Hello {name},\n\n"
        f"Ambulance First has registered you as a {what}. To complete your verification, upload your documents "
        f"(identity, registration certificates and the others listed on the page) here:\n\n"
        f"{link}\n\n"
        f"The link is only for you and works until {expires_on}. You can upload from your phone; PDF or photos are fine.\n"
        f"Our team reviews each document and contacts you if anything needs correcting.\n\n"
        f"Ambulance First"
    )
    html_body = (
        f"<p>Hello {_esc(name)},</p>"
        f"<p>Ambulance First has registered you as a {_esc(what)}. To complete your verification, upload your "
        f"documents (identity, registration certificates and the others listed on the page).</p>"
        f'<p><a href="{_esc(link)}" style="display:inline-block;padding:12px 20px;background:#087F5B;color:#fff;'
        f'border-radius:10px;text-decoration:none;font-weight:600">Upload my documents</a></p>'
        f"<p>The link is only for you and works until {_esc(expires_on)}. PDF or photos are fine.</p>"
        f"<p>Our team reviews each document and contacts you if anything needs correcting.</p>"
        f"<p>Ambulance First</p>"
    )
    return subject, text_body, html_body


def _esc(v: str) -> str:
    return v.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace('"', "&quot;")
