from __future__ import annotations

import asyncio
import sqlite3
from pathlib import Path

import pytest
from fastapi import BackgroundTasks
from fastapi.testclient import TestClient

from akshara_api.config import Settings
from akshara_api.main import create_app
from schemas.document import DocumentRecord
from services.artifacts import ArtifactStore
from services.jobs import JobDispatcher
from services.monitoring import scrub_event
from tests.test_comic import _sample_blocks


class ObjectClient:
    """In-memory implementation of the S3 methods this integration uses."""

    def __init__(self):
        self.objects = {}
        self.uploads = 0

    def upload_file(self, filename, bucket, key, ExtraArgs):
        self.objects[(bucket, key)] = Path(filename).read_bytes()
        self.uploads += 1
        assert "ACL" not in ExtraArgs

    def download_file(self, bucket, key, filename):
        Path(filename).write_bytes(self.objects[(bucket, key)])

    def generate_presigned_url(self, operation, Params, ExpiresIn):
        assert operation == "get_object"
        assert (Params["Bucket"], Params["Key"]) in self.objects
        assert ExpiresIn == 300
        return "https://objects.example/private-file?signature=example"


def test_private_artifacts_are_versioned_and_restore_after_cache_loss(tmp_path):
    client = ObjectClient()
    store = ArtifactStore(tmp_path, bucket="private", client=client)
    image = tmp_path / "documents/doc_test/figures/one.webp"
    image.parent.mkdir(parents=True)
    image.write_bytes(b"first")
    store.publish_document("doc_test")
    store.publish_document("doc_test")
    assert client.uploads == 1
    image.write_bytes(b"second")
    response = store.response(image, media_type="image/webp")
    assert response.status_code == 307
    assert response.headers["cache-control"] == "private, no-store"
    assert client.uploads == 2
    image.unlink()
    reopened = ArtifactStore(tmp_path, bucket="private", client=client)
    assert reopened.available(image)
    assert reopened.restore(image).read_bytes() == b"second"
    with pytest.raises(ValueError):
        store.response(tmp_path / ".." / "outside", media_type="text/plain")


class EventClient:
    def __init__(self):
        self.events = []
        self.fail = True

    async def send(self, event):
        if self.fail:
            raise ConnectionError("offline")
        self.events.append(event)
        return [event.id]


def demo_app(tmp_path):
    app = create_app(Settings(storage_dir=tmp_path, akshara_provider_mode="mock"))
    store = app.state.document_store
    store.create_document(
        DocumentRecord(
            id="doc_demo",
            title="Demo",
            author="Reader",
            source_type="pdf",
            detected_language="en",
            total_pages=2,
            status="ready",
            cover_color="#1D4D4F",
        ),
        stage="ready",
    )
    store.save_ingestion_result(
        "doc_demo",
        title="Demo",
        author="Reader",
        detected_language="en",
        total_pages=2,
        blocks=_sample_blocks(),
    )
    return app


def test_job_outbox_survives_publish_failure_and_duplicate_delivery(tmp_path):
    pytest.importorskip("inngest")
    app = demo_app(tmp_path)
    client = EventClient()
    dispatcher = JobDispatcher(app, client)
    payload = dict(
        document_id="doc_demo",
        chapter_index=0,
        style="editorial_ink",
        target_language="en",
        max_panels=2,
    )
    app.state.document_store.start_comic_job(
        "doc_demo", 0, style="editorial_ink", target_language="en"
    )
    background = BackgroundTasks()
    job_id = asyncio.run(dispatcher.submit(background, "comic", payload))
    assert not background.tasks
    with sqlite3.connect(dispatcher.db) as conn:
        assert conn.execute("SELECT sent FROM work_items WHERE id=?", (job_id,)).fetchone()[0] == 0
    restarted = JobDispatcher(app, client)
    restarted.recover()
    client.fail = False
    asyncio.run(restarted.publish(job_id))
    assert client.events[0].data == {"job_id": job_id}
    assert client.events[0].id == job_id
    assert restarted.execute(job_id)["completed"]
    first = app.state.document_store.get_comic_job("doc_demo", 0).comic
    restarted.execute(job_id)
    second = app.state.document_store.get_comic_job("doc_demo", 0).comic
    assert first == second
    assert len(second.panels) == 2


def test_media_route_uses_hosted_storage(tmp_path):
    app = demo_app(tmp_path)
    app.state.artifacts = ArtifactStore(tmp_path, bucket="private", client=ObjectClient())
    image = tmp_path / "documents/doc_demo/figures/one.webp"
    image.parent.mkdir(parents=True)
    image.write_bytes(b"image")
    app.state.artifacts.publish(image)
    image.unlink()
    with TestClient(app) as client:
        response = client.get("/v1/documents/doc_demo/figures/one.webp", follow_redirects=False)
        assert response.status_code == 307
        assert response.headers["location"].startswith("https://objects.example/")


def test_inngest_requires_credentials_and_verifies_callback_signature(tmp_path):
    pytest.importorskip("inngest")
    with pytest.raises(ValueError, match="INNGEST_EVENT_KEY"):
        create_app(
            Settings(
                storage_dir=tmp_path,
                job_backend="inngest",
                inngest_event_key="",
                inngest_signing_key="",
            )
        )
    app = create_app(
        Settings(
            storage_dir=tmp_path,
            job_backend="inngest",
            inngest_event_key="test-event-key",
            inngest_signing_key="signkey-prod-" + "a" * 64,
        )
    )
    with TestClient(app) as client:
        response = client.post("/api/inngest", json={})
        assert response.status_code in {400, 401, 403}


def test_monitoring_drops_document_content_and_credentials():
    result = scrub_event(
        {
            "request": {"data": "private document", "headers": {"authorization": "secret"}},
            "breadcrumbs": {"values": ["provider response"]},
            "extra": {"secret": "value"},
            "user": {"id": "user"},
            "exception": {
                "values": [
                    {
                        "type": "ValueError",
                        "value": "private response",
                        "stacktrace": {"frames": [{"vars": {"key": "secret"}}]},
                    }
                ]
            },
        },
        {},
    )
    assert "private" not in str(result)
    assert "secret" not in str(result)
    assert result["exception"]["values"][0]["type"] == "ValueError"


def test_cloud_storage_factory_uses_official_sdk_and_env_settings(tmp_path):
    pytest.importorskip("boto3")
    from services.artifacts import build_artifact_store

    settings = Settings(
        storage_dir=tmp_path,
        artifact_backend="s3",
        s3_bucket="demo-bucket",
        s3_endpoint_url="https://objects.example",
        s3_region="auto",
        s3_access_key_id="test-access",
        s3_secret_access_key="test-secret",
    )
    store = build_artifact_store(settings)
    assert store.client.meta.endpoint_url == "https://objects.example"
    assert store.client.meta.region_name == "auto"
    assert "test-secret" not in repr(settings)
    with pytest.raises(ValueError, match="S3_BUCKET"):
        build_artifact_store(Settings(storage_dir=tmp_path, artifact_backend="s3", s3_bucket=""))


def test_hosted_media_is_scoped_to_kind_and_chapter(tmp_path):
    app = demo_app(tmp_path)
    app.state.artifacts = ArtifactStore(tmp_path, bucket="private", client=ObjectClient())
    for name in ("source.pdf", "comics/ch01_editorial_ink_en/panel.webp", "audio/demo.wav"):
        path = tmp_path / "documents/doc_demo" / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(b"content")
        app.state.artifacts.publish(path)
        path.unlink()
    with TestClient(app, follow_redirects=False) as client:
        base = "/v1/documents/doc_demo"
        assert client.get(f"{base}/audio/demo.wav").status_code == 307
        assert client.get(f"{base}/chapters/1/comic/panels/panel.webp").status_code == 307
        assert client.get(f"{base}/audio/source.pdf").status_code == 404
        assert client.get(f"{base}/chapters/1/comic/panels/source.pdf").status_code == 404
        assert client.get(f"{base}/chapters/0/comic/panels/panel.webp").status_code == 404
        assert client.get(f"{base}/figures/panel.webp").status_code == 404


def test_restart_redispatches_unfinished_upload_without_regeneration(tmp_path, monkeypatch):
    app = demo_app(tmp_path)
    dispatcher = JobDispatcher(app)
    with sqlite3.connect(dispatcher.db) as conn:
        conn.execute(
            "INSERT INTO work_items (id, kind, payload, generated, sent) VALUES (?, ?, ?, 1, 1)",
            ("pending", "comic", '{"document_id":"doc_demo"}'),
        )
    dispatcher.recover()
    assert dispatcher.status()["awaiting_dispatch"] == 1
    uploads = []
    monkeypatch.setattr(app.state.artifacts, "publish_document", uploads.append)
    dispatcher.execute("pending")
    assert uploads == ["doc_demo"]
    assert dispatcher.status()["unfinished"] == 0


def test_exhausted_generation_is_terminal_and_can_be_retried(tmp_path):
    app = demo_app(tmp_path)
    dispatcher = JobDispatcher(app)
    store = app.state.document_store
    options = dict(style="editorial_ink", target_language="en")
    store.start_comic_job("doc_demo", 0, **options)
    payload = dict(document_id="doc_demo", chapter_index=0, **options)
    job_id = asyncio.run(dispatcher.submit(BackgroundTasks(), "comic", payload))
    dispatcher.handle_failure(job_id)
    assert store.get_comic_job("doc_demo", 0).status == "failed"
    assert dispatcher.status()["unfinished"] == 0
    assert store.start_comic_job("doc_demo", 0, **options)[1]
    dispatcher.handle_failure(job_id)
    assert store.get_comic_job("doc_demo", 0).status == "queued"
