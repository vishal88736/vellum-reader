from concurrent.futures import ThreadPoolExecutor

from fastapi.testclient import TestClient

from akshara_api.config import Settings
from akshara_api.main import create_app
from schemas.document import DocumentRecord
from services.store import DocumentStore


def make_store(tmp_path):
    store = DocumentStore(tmp_path / "akshara.db")
    store.create_document(DocumentRecord(
        id="doc_lifecycle", title="Demo", author="Reader", source_type="pdf",
        detected_language="en", total_pages=1, status="ready", cover_color="#1D4D4F",
    ), stage="ready")
    return store


def test_concurrent_submissions_start_one_job_and_allow_retry(tmp_path):
    store = make_store(tmp_path)
    def submit(_):
        return store.start_comic_job("doc_lifecycle", 0, style="editorial_ink", target_language="en")
    with ThreadPoolExecutor(max_workers=8) as pool:
        results = list(pool.map(submit, range(20)))
    assert sum(started for _, started in results) == 1
    restarted = DocumentStore(store.db_path)
    assert restarted.recover_interrupted_jobs() == 1
    assert restarted.get_comic_job("doc_lifecycle", 0).status == "failed"
    assert restarted.get_document_summary("doc_lifecycle").status == "ready"
    assert restarted.start_comic_job("doc_lifecycle", 0, style="webtoon", target_language="en")[1]


def test_audio_deduplication_and_recovery(tmp_path):
    store = make_store(tmp_path)
    options = dict(mode="verbatim", language="en", code_mix=False)
    assert store.start_audio_job("doc_lifecycle", 0, **options)[1]
    assert not store.start_audio_job("doc_lifecycle", 0, **options)[1]
    assert store.recover_interrupted_jobs() == 1
    assert store.get_audio_job("doc_lifecycle", 0, **options).status == "failed"
    assert store.start_audio_job("doc_lifecycle", 0, **options)[1]


def test_readiness_and_exclusive_volume(tmp_path):
    settings = Settings(storage_dir=tmp_path, akshara_provider_mode="mock")
    with TestClient(create_app(settings)) as client:
        assert client.get("/ready").json() == {"status": "ready", "storage": "writable"}
        import pytest
        with pytest.raises(RuntimeError, match="already has an API process"):
            with TestClient(create_app(settings)):
                pass
    with TestClient(create_app(settings)) as client:
        assert client.get("/ready").status_code == 200
