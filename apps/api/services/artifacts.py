"""Private media storage using the official S3 SDK and a persistent artifact index."""

from __future__ import annotations

import hashlib
import mimetypes
import sqlite3
import shutil
import tempfile
from pathlib import Path

from fastapi.responses import FileResponse, RedirectResponse


class ArtifactStore:
    def __init__(
        self, root: Path, *, bucket: str | None = None, client=None, prefix: str = "vellum"
    ):
        self.root = root.resolve()
        self.root.mkdir(parents=True, exist_ok=True)
        self.bucket = bucket
        self.client = client
        self.prefix = prefix.strip("/")
        self.index = self.root / "artifacts.db"
        with sqlite3.connect(self.index) as conn:
            conn.execute("""CREATE TABLE IF NOT EXISTS artifacts (
                path TEXT PRIMARY KEY, object_key TEXT NOT NULL, digest TEXT NOT NULL
            )""")

    def _relative(self, path: Path) -> str:
        return path.resolve().relative_to(self.root).as_posix()

    def _object_key(self, path: Path) -> str | None:
        with sqlite3.connect(self.index) as conn:
            row = conn.execute(
                "SELECT object_key FROM artifacts WHERE path = ?", (self._relative(path),)
            ).fetchone()
        return row[0] if row else None

    def publish(self, path: Path) -> None:
        if self.client is None:
            return
        relative = self._relative(path)
        with path.open("rb") as source:
            digest = hashlib.file_digest(source, "sha256").hexdigest()
        key = f"{self.prefix}/{relative}/{digest}"
        if self._object_key(path) == key:
            return
        self.client.upload_file(
            str(path),
            self.bucket,
            key,
            ExtraArgs={
                "ContentType": mimetypes.guess_type(path.name)[0] or "application/octet-stream",
                "CacheControl": "private, no-store" if self.prefix.startswith("accounts/") else "private, max-age=3600",
            },
        )
        with sqlite3.connect(self.index) as conn:
            conn.execute(
                "INSERT INTO artifacts VALUES (?, ?, ?) ON CONFLICT(path) DO UPDATE SET object_key=excluded.object_key, digest=excluded.digest",
                (relative, key, digest),
            )

    def publish_document(self, document_id: str) -> None:
        if self.client is None:
            return
        directory = self.root / "documents" / document_id
        self._relative(directory)
        for path in directory.rglob("*"):
            if path.is_file():
                self.publish(path)

    def forget_document(self, document_id: str) -> None:
        directory = self.root / "documents" / document_id
        prefix = self._relative(directory) + "/"
        with sqlite3.connect(self.index) as conn:
            conn.execute("DELETE FROM artifacts WHERE substr(path, 1, ?) = ?", (len(prefix), prefix))
        if directory.is_dir():
            shutil.rmtree(directory)

    def restore(self, path: Path) -> Path:
        self._relative(path)
        if path.exists() or self.client is None:
            return path
        key = self._object_key(path)
        if key is None:
            return path
        path.parent.mkdir(parents=True, exist_ok=True)
        with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as temp:
            temp_path = Path(temp.name)
        try:
            self.client.download_file(self.bucket, key, str(temp_path))
            temp_path.replace(path)
        finally:
            temp_path.unlink(missing_ok=True)
        return path

    def available(self, path: Path) -> bool:
        return path.is_file() or (self.client is not None and self._object_key(path) is not None)

    def find_panel(self, document_id: str, chapter_index: int, filename: str) -> Path | None:
        if self.client is None or Path(filename).name != filename:
            return None
        prefix = f"documents/{document_id}/comics/ch{chapter_index:02d}_"
        # Bound the indexed range to this chapter. Treat all input as literal text.
        with sqlite3.connect(self.index) as conn:
            rows = conn.execute(
                "SELECT path FROM artifacts WHERE path >= ? AND path < ? ORDER BY path DESC",
                (prefix, prefix[:-1] + chr(ord("_") + 1)),
            )
            for (relative,) in rows:
                variant, _, name = relative[len(prefix):].partition("/")
                if variant and name == filename:
                    return self.root / relative
        return None

    def response(self, path: Path, *, media_type: str, headers: dict | None = None):
        self._relative(path)
        if self.client is None:
            return FileResponse(path, media_type=media_type, headers=headers)
        if path.exists():
            self.publish(path)
        key = self._object_key(path)
        if key is None:
            raise FileNotFoundError(path.name)
        url = self.client.generate_presigned_url(
            "get_object", Params={"Bucket": self.bucket, "Key": key}, ExpiresIn=300
        )
        return RedirectResponse(
            url, status_code=307, headers={"Cache-Control": "private, no-store"}
        )


def build_artifact_store(settings):
    if settings.artifact_backend == "local":
        return ArtifactStore(settings.storage_dir)
    if not settings.s3_bucket:
        raise ValueError("S3_BUCKET is required for S3 artifact storage")
    import boto3
    from botocore.config import Config

    client = boto3.client(
        "s3",
        endpoint_url=settings.s3_endpoint_url,
        region_name=settings.s3_region,
        aws_access_key_id=settings.s3_access_key_id,
        aws_secret_access_key=settings.s3_secret_access_key,
        aws_session_token=settings.s3_session_token,
        config=Config(
            signature_version="s3v4",
            retries={"mode": "standard", "max_attempts": 3},
            connect_timeout=5,
            read_timeout=30,
        ),
    )
    return ArtifactStore(
        settings.storage_dir, bucket=settings.s3_bucket, client=client, prefix=settings.s3_prefix
    )
