"""Private file storage for uploaded documents.

Files are never served from a public path: the API reads them back only for a signed-in reviewer
(GET /api/v1/documents/{id}/file). Two backends, chosen with AF_STORAGE_BACKEND:

- local: files under AF_STORAGE_DIR on the API server (back this folder up with the database);
- s3: an S3-compatible bucket (AF_S3_BUCKET, AF_S3_REGION, AF_S3_ENDPOINT_URL), using the server's
  normal AWS credentials (environment or instance role). The bucket must not be public.
"""
import asyncio
import secrets
from datetime import UTC, datetime
from pathlib import Path

from ..config import get_settings

ALLOWED_TYPES = {
    "application/pdf": ".pdf",
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
    "image/heic": ".heic",
}


class StorageError(Exception):
    pass


def new_key(folder: str, content_type: str) -> str:
    """documents/2026/12/<random>.pdf: never derived from the person's name or file name."""
    now = datetime.now(UTC)
    return f"{folder}/{now:%Y/%m}/{secrets.token_urlsafe(18)}{ALLOWED_TYPES.get(content_type, '')}"


def _local_path(key: str) -> Path:
    root = Path(get_settings().storage_dir).resolve()
    path = (root / key).resolve()
    if root not in path.parents:
        raise StorageError("Bad storage key")
    return path


def _s3():
    import boto3  # imported only when the s3 backend is used

    s = get_settings()
    return boto3.client("s3", region_name=s.s3_region or None, endpoint_url=s.s3_endpoint_url or None)


async def put(key: str, data: bytes, content_type: str) -> None:
    s = get_settings()
    if s.storage_backend == "s3":
        if not s.s3_bucket:
            raise StorageError("AF_S3_BUCKET is not set")
        await asyncio.to_thread(_s3().put_object, Bucket=s.s3_bucket, Key=key, Body=data, ContentType=content_type,
                                ServerSideEncryption="AES256")
        return
    path = _local_path(key)
    path.parent.mkdir(parents=True, exist_ok=True)
    await asyncio.to_thread(path.write_bytes, data)


async def get(key: str) -> bytes:
    s = get_settings()
    if s.storage_backend == "s3":
        obj = await asyncio.to_thread(_s3().get_object, Bucket=s.s3_bucket, Key=key)
        return await asyncio.to_thread(obj["Body"].read)
    path = _local_path(key)
    if not path.is_file():
        raise StorageError("File not found in storage")
    return await asyncio.to_thread(path.read_bytes)


def sniff_type(data: bytes, claimed: str | None) -> str | None:
    """Trust the bytes, not the browser's label."""
    if data.startswith(b"%PDF"):
        return "application/pdf"
    if data[:3] == b"\xff\xd8\xff":
        return "image/jpeg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    if data[4:12] in (b"ftypheic", b"ftypheix", b"ftypmif1", b"ftyphevc"):
        return "image/heic"
    return None
