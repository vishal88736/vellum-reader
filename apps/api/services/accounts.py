"""Google identities, expiring sessions and versioned per-reader storage."""

import hashlib
import json
import re
import secrets
import sqlite3
import tempfile
import threading
import time
import zipfile
from pathlib import Path
from types import SimpleNamespace

from fastapi import Depends, HTTPException, Request, Response
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field
from starlette.datastructures import State


class Login(BaseModel):
    credential: str = Field(min_length=1, max_length=8192)


class Reader(BaseModel):
    model_config = ConfigDict(extra="forbid")
    hiddenSamples: list[str] = Field(default_factory=list)
    vaultItems: list[dict] = Field(default_factory=list)
    streakDays: int = Field(default=0, ge=0)
    lastReadDate: str | None = None
    readingHistory: dict[str, dict] = Field(default_factory=dict)
    progressByDoc: dict[str, dict] = Field(default_factory=dict)
    typography: dict | None = None
    targetLanguage: str | None = None
    activeDocId: str | None = None
    activeBlockId: str | None = None


class Update(BaseModel):
    revision: int = Field(ge=0)
    reader: Reader


def verify(credential, audience):
    from google.auth.exceptions import GoogleAuthError
    from google.auth.transport.requests import Request as GoogleRequest
    from google.oauth2.id_token import verify_oauth2_token

    try:
        claims = verify_oauth2_token(credential, GoogleRequest(), audience=audience)
    except (ValueError, GoogleAuthError) as exc:
        raise HTTPException(401, "Invalid Google credential") from exc
    if not claims.get("sub") or claims.get("email_verified") is not True:
        raise HTTPException(401, "Verified Google account required")
    return claims


def digest(value):
    return hashlib.sha256(value.encode()).hexdigest()


def key(pk, sk):
    return {"pk": {"S": pk}, "sk": {"S": sk}}


class Accounts:
    def __init__(self, app, initialize):
        import boto3

        self.cfg = cfg = app.state.settings
        self.initialize = initialize
        self.s3 = app.state.artifacts.client
        self.db = boto3.client(
            "dynamodb",
            region_name=cfg.s3_region,
            aws_access_key_id=cfg.s3_access_key_id,
            aws_secret_access_key=cfg.s3_secret_access_key,
            aws_session_token=cfg.s3_session_token,
        )
        self.locks = [threading.Lock() for _ in range(64)]
        self.tenants = {}

    def read(self, pk, sk):
        result = self.db.get_item(
            TableName=self.cfg.accounts_table, Key=key(pk, sk), ConsistentRead=True
        )
        return result.get("Item", {})

    def write(self, pk, sk, fields, revision=None):
        params = {}
        if revision is not None:
            params["ConditionExpression"] = (
                "revision = :old" if revision else "attribute_not_exists(pk)"
            )
            if revision:
                params["ExpressionAttributeValues"] = {":old": {"N": str(revision)}}
            fields["revision"] = {"N": str(revision + 1)}
        try:
            self.db.put_item(
                TableName=self.cfg.accounts_table,
                Item={**key(pk, sk), **fields},
                **params,
            )
        except self.db.exceptions.ConditionalCheckFailedException as exc:
            raise HTTPException(
                409, "Account changed on another device. Reload before saving."
            ) from exc

    def login(self, body: Login, response: Response):
        claims = verify(body.credential, self.cfg.google_client_id)
        uid = digest("google:" + claims["sub"])
        pk = "USER#" + uid
        email = claims.get("email", "")
        self.write(
            pk,
            "PROFILE",
            {"email": {"S": email}, "lastLogin": {"N": str(int(time.time()))}},
        )
        state = self.read(pk, "READER")
        token = secrets.token_urlsafe(32)
        self.write(
            "SESSION#" + digest(token),
            "AUTH",
            {"uid": {"S": uid}, "expiresAt": {"N": str(int(time.time()) + 2592000)}},
        )
        response.set_cookie("__Host-akshara", token, max_age=2592000, secure=True, httponly=True, samesite="strict")
        return self.session_data(uid, email, token, state)

    def session_data(self, uid, email, token, state):
        return {
            "token": token,
            "uid": uid,
            "email": email,
            "revision": int(state.get("revision", {}).get("N", 0)),
            "reader": json.loads(state["data"]["S"]) if state else {},
        }

    def authenticate(self, request: Request):
        auth = request.headers.get("authorization", "")
        self.validate_session(request, auth)

    def validate_session(self, request, auth):
        if not re.fullmatch(r"Bearer [A-Za-z0-9_-]{43}", auth):
            raise HTTPException(401, "Sign in required")
        session = "SESSION#" + digest(auth[7:])
        item = self.read(session, "AUTH")
        if not item or int(item["expiresAt"]["N"]) <= time.time():
            raise HTTPException(401, "Sign in again")
        request.state.session = session
        request.state.uid = item["uid"]["S"]

    def bind(self, request: Request):
        self.authenticate(request)
        for name in ("document_id", "filename"):
            value = request.path_params.get(name, "")
            if value and (not re.fullmatch(r"[\w.-]+", value) or value in (".", "..")):
                raise HTTPException(404)
        uid = request.state.uid
        with self.locks[int(uid[:2], 16) % len(self.locks)]:
            if uid not in self.tenants:
                self.tenants[uid] = self.open_library(uid)
            request.state.services = self.tenants[uid].state

    def open_library(self, uid):
        cfg = self.cfg.model_copy(
            update={
                "storage_dir": self.cfg.storage_dir / "accounts" / uid,
                "s3_prefix": f"accounts/{uid}",
                "pgvector_dsn": None,
            }
        )
        library = Library(self, uid, cfg.storage_dir)
        library.restore()
        tenant = SimpleNamespace(state=State())
        self.initialize(tenant, cfg)
        tenant.state.checkpoint = library.save
        tenant.state.jobs.recover()
        if not library.revision:
            library.save()
        return tenant

    def install(self, app):
        app.post("/v1/auth/google")(self.login)

        @app.get("/v1/auth/session")
        def resume(request: Request):
            auth = request.headers.get("authorization")
            if not auth:
                if request.headers.get("sec-fetch-site") != "same-origin" or request.headers.get("x-akshara-resume") != "1":
                    raise HTTPException(401, "Sign in required")
                auth = "Bearer " + request.cookies.get("__Host-akshara", "")
            self.validate_session(request, auth)
            uid = request.state.uid
            pk = "USER#" + uid
            email = self.read(pk, "PROFILE")["email"]["S"]
            return self.session_data(uid, email, auth[7:], self.read(pk, "READER"))

        @app.delete("/v1/auth/session", dependencies=[Depends(self.authenticate)])
        def logout(request: Request, response: Response):
            response.delete_cookie("__Host-akshara", secure=True, httponly=True, samesite="strict")
            self.db.delete_item(
                TableName=self.cfg.accounts_table,
                Key=key(request.state.session, "AUTH"),
            )
            return {"signedOut": True}

        @app.put("/v1/me/reader", dependencies=[Depends(self.authenticate)])
        def update(body: Update, request: Request):
            data = body.reader.model_dump_json(exclude_unset=True)
            if len(data.encode()) > 380000:
                raise HTTPException(413, "Reader data exceeds the storage limit")
            self.write(
                "USER#" + request.state.uid,
                "READER",
                {"data": {"S": data}},
                body.revision,
            )
            return {"revision": body.revision + 1}

        @app.middleware("http")
        async def private_response(request, call_next):
            response = await call_next(request)
            if request.url.path.startswith("/v1/"):
                if (
                    response.status_code == 307
                    and request.headers.get("x-media-url") == "1"
                    and hasattr(request.state, "uid")
                ):
                    response = JSONResponse({"url": response.headers["location"]})
                response.headers["Cache-Control"] = "private, no-store"
            return response


class Library:
    """Single-worker processing cache. DynamoDB commits an immutable S3 snapshot."""

    files = ("akshara.db", "artifacts.db", "jobs.db")

    def __init__(self, accounts, uid, root):
        self.accounts = accounts
        self.pk = "USER#" + uid
        self.prefix = f"accounts/{uid}/library/"
        self.root = root
        self.lock = threading.Lock()

    def restore(self):
        item = self.accounts.read(self.pk, "LIBRARY")
        self.revision = int(item.get("revision", {}).get("N", 0))
        self.root.mkdir(parents=True, exist_ok=True)
        if not item:
            return
        path = item["snapshot"]["S"]
        if not path.startswith(self.prefix):
            raise RuntimeError("Invalid library prefix")
        with tempfile.TemporaryFile() as archive:
            self.accounts.s3.download_fileobj(
                self.accounts.cfg.s3_bucket, path, archive
            )
            with zipfile.ZipFile(archive) as z:
                for name in self.files:
                    with tempfile.TemporaryDirectory() as folder:
                        source = Path(folder) / name
                        source.write_bytes(z.read(name))
                        with (
                            sqlite3.connect(source) as src,
                            sqlite3.connect(self.root / name) as dst,
                        ):
                            src.backup(dst)
        with sqlite3.connect(self.root / "akshara.db") as db:
            for doc, source in db.execute(
                "SELECT id, source_path FROM documents WHERE source_path IS NOT NULL"
            ).fetchall():
                target = self.root / "documents" / doc / Path(source).name
                db.execute(
                    "UPDATE documents SET source_path=? WHERE id=?", (str(target), doc)
                )

    def save(self):
        with self.lock, tempfile.TemporaryFile() as archive:
            with zipfile.ZipFile(archive, "w", zipfile.ZIP_DEFLATED) as z:
                for name in self.files:
                    with (
                        sqlite3.connect(self.root / name) as db,
                        sqlite3.connect(":memory:") as copy,
                    ):
                        db.backup(copy)
                        z.writestr(name, copy.serialize())
            archive.seek(0)
            path = self.prefix + secrets.token_hex(16) + ".zip"
            self.accounts.s3.upload_fileobj(archive, self.accounts.cfg.s3_bucket, path)
            self.accounts.write(
                self.pk, "LIBRARY", {"snapshot": {"S": path}}, self.revision
            )
            self.revision += 1
