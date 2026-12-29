"""Contracts for the built-in reader documents, without paid providers."""

import pytest
from fastapi.testclient import TestClient

from akshara_api.config import Settings
from akshara_api.main import create_app


@pytest.fixture
def client(tmp_path):
    settings = Settings(_env_file=None, storage_dir=tmp_path, akshara_provider_mode="mock")
    with TestClient(create_app(settings)) as api:
        yield api


@pytest.mark.parametrize("doc,keyword", [
    ("sample_post", "Pip"),
    ("sample_ticket", "Miso"),
    ("sample_lantern", "Nila"),
    ("sample_attention", "Attention"),
    ("sample_akshara_sanskrit", "अक्षर"),
])
def test_ask_before_other_actions(client, doc, keyword):
    url = f"/v1/documents/{doc}"
    response = client.post(f"{url}/ask", json={
        "question": f"What does the text say about {keyword}?",
        "active_block_id": "ch01_p001",
        "language": "en",
    })
    assert response.status_code == 200, response.text
    blocks = client.get(f"{url}/blocks").json()["items"]
    assert response.json()["document_id"] == doc
    assert response.json()["cited_block_ids"]
    assert set(response.json()["cited_block_ids"]) <= {b["block_id"] for b in blocks}
    assert client.get("/v1/documents").json()["total"] == 0


def test_story_text_and_media(client):
    base = "/v1/documents/sample_post"
    status = client.get(f"{base}/status")
    assert status.status_code == 200, status.text
    assert status.json()["total_blocks"] == 5
    blocks = client.get(f"{base}/blocks").json()["items"]
    ids = [f"ch01_p{i:03}" for i in range(1, 6)]
    assert [b["block_id"] for b in blocks] == ids
    assert "Pip" in blocks[0]["text"]
    tr = client.post(f"{base}/translate-block", json={"block_id": ids[0], "target_language": "hi"})
    assert tr.status_code == 200, tr.text
    assert tr.json()["source_text"] == blocks[0]["text"]
    audio = f"{base}/chapters/0/audio"
    options = {"mode": "podcast", "language": "en"}
    assert client.post(audio, json=options).status_code == 202
    job = client.get(audio, params=options).json()
    assert job["status"] == "ready", job.get("error")
    assert {e["block_id"] for e in job["track"]["alignment"]} == set(ids)
    comic = f"{base}/chapters/0/comic"
    assert client.post(comic, json={"style": "editorial_ink", "target_language": "en"}).status_code == 202
    result = client.get(comic).json()
    assert result["status"] == "ready", result.get("error")
    for panel in result["comic"]["panels"]:
        assert panel["source_block_ids"] and set(panel["source_block_ids"]) <= set(ids)
    assert client.get("/v1/documents").json()["items"] == []


def test_unrecognized_story_is_not_materialized(client):
    base = "/v1/documents/sample_missing"
    assert client.get(f"{base}/blocks").status_code == 404
    assert client.post(f"{base}/ask", json={"question": "Which book?"}).status_code == 404


@pytest.mark.parametrize("doc", ["sample_post", "sample_lantern", "sample_ticket"])
def test_translation_first_and_repeated_reads(client, doc):
    url = f"/v1/documents/{doc}"
    result = client.post(f"{url}/translate-block", json={"block_id": "ch01_p005", "target_language": "hi"})
    assert result.status_code == 200, result.text
    page = client.get(f"{url}/blocks", params={"page": 3, "page_size": 2}).json()
    assert page["total_blocks"] == 5
    assert result.json()["source_text"] == page["items"][0]["text"]
    assert client.get(f"{url}/status").json()["status"] == "ready"


def test_decode_without_prior_audio_job(client):
    result = client.post("/v1/documents/sample_attention/blocks/ch01_p003/decode")
    assert result.status_code == 200, result.text
    assert result.json()["symbols"]


@pytest.mark.parametrize("kind", ["comic", "audio"])
def test_media_lookup_distinguishes_new_story_from_missing_job(client, kind):
    path = f"/v1/documents/sample_lantern/chapters/0/{kind}"
    response = client.get(path)
    assert response.status_code == 404
    assert "not been generated" in response.json()["detail"]
    assert client.get("/v1/documents").json()["items"] == []


def test_transcription_can_be_first_story_action(client):
    response = client.post(
        "/v1/documents/sample_ticket/transcribe",
        files={"file": ("voice.wav", b"", "audio/wav")},
    )
    assert response.status_code == 400
    assert "empty" in response.json()["detail"]
    assert client.get("/v1/documents/sample_ticket/status").json()["total_blocks"] == 5
