from __future__ import annotations

from pathlib import Path

from fastapi.testclient import TestClient

from akshara_api.config import Settings
from akshara_api.main import create_app
from schemas.document import UploadDocumentResponse
from schemas.voice import AskAkshuResponse, ChapterAudioJobResponse, ChapterAudioResponse
from services.voice import split_into_sentences
from tests.test_ingest import StubIndicOCRAdapter, _build_two_column_pdf


def test_split_into_sentences_handles_latin_and_devanagari() -> None:
    latin = split_into_sentences("One calm page. Two clear ideas! Does it work? Yes.")
    assert latin == ["One calm page.", "Two clear ideas!", "Does it work?", "Yes."]

    indic = split_into_sentences("अक्षरः न क्षरति। स्मृतिः गहरी भवति॥")
    assert indic == ["अक्षरः न क्षरति।", "स्मृतिः गहरी भवति॥"]


def test_voice_verbatim_podcast_and_grounded_ask_akshu(tmp_path: Path) -> None:
    pdf_path = tmp_path / "paper.pdf"
    _build_two_column_pdf(pdf_path)

    app = create_app(
        settings=Settings(storage_dir=tmp_path / "data"),
        ocr_adapter=StubIndicOCRAdapter(),
    )
    client = TestClient(app)

    with pdf_path.open("rb") as f:
        up = client.post(
            "/v1/documents/upload",
            files={"file": ("paper.pdf", f, "application/pdf")},
        )
    assert up.status_code == 202
    doc_id = UploadDocumentResponse.model_validate(up.json()).document_id

    # 1. Verbatim narration (async 202 job -> poll GET until ready)
    verb_resp = client.post(
        f"/v1/documents/{doc_id}/chapters/0/audio",
        json={"mode": "verbatim", "language": "en", "code_mix": False},
    )
    assert verb_resp.status_code == 202
    ChapterAudioJobResponse.model_validate(verb_resp.json())

    # BackgroundTasks finishes synchronously inside TestClient -> status is ready!
    get_verb = client.get(f"/v1/documents/{doc_id}/chapters/0/audio?mode=verbatim&language=en")
    assert get_verb.status_code == 200
    verb_job = ChapterAudioJobResponse.model_validate(get_verb.json())
    assert verb_job.status == "ready"
    assert verb_job.progress == 100
    assert verb_job.track is not None
    verbatim = ChapterAudioResponse.model_validate(verb_job.track.model_dump())
    assert verbatim.mode == "verbatim"
    assert verbatim.duration_ms > 0
    assert len(verbatim.alignment) >= 5
    for idx, entry in enumerate(verbatim.alignment):
        assert entry.end_ms > entry.start_ms
        if idx > 0:
            assert entry.start_ms == verbatim.alignment[idx - 1].end_ms
    assert verbatim.alignment[-1].end_ms == verbatim.duration_ms

    # Audio bytes are valid playable RIFF/WAVE
    wav_resp = client.get(verbatim.audio_url)
    assert wav_resp.status_code == 200
    assert wav_resp.headers["content-type"] == "audio/wav"
    assert wav_resp.content[:4] == b"RIFF" and wav_resp.content[8:12] == b"WAVE"

    # 2. Two-host podcast mode with distinct Host + Explainer speakers
    pod_resp = client.post(
        f"/v1/documents/{doc_id}/chapters/0/audio",
        json={"mode": "podcast", "language": "hi", "code_mix": True},
    )
    assert pod_resp.status_code == 202
    ChapterAudioJobResponse.model_validate(pod_resp.json())

    get_pod = client.get(f"/v1/documents/{doc_id}/chapters/0/audio?mode=podcast&language=hi&code_mix=true")
    assert get_pod.status_code == 200
    pod_job = ChapterAudioJobResponse.model_validate(get_pod.json())
    assert pod_job.status == "ready"
    assert pod_job.track is not None
    podcast = pod_job.track
    assert podcast.mode == "podcast"
    assert podcast.code_mix is True
    speakers = {entry.speaker for entry in podcast.alignment}
    assert {"Host", "Explainer"}.issubset(speakers)
    pod_wav = client.get(podcast.audio_url)
    assert pod_wav.status_code == 200
    assert pod_wav.content[:4] == b"RIFF"

    # 3. Grounded "Ask Akshu" Q&A stays strictly scoped to the document
    ask_resp = client.post(
        f"/v1/documents/{doc_id}/ask",
        json={
            "question": "How does hyphen dewrapping handle Self-Attention?",
            "active_block_id": "ch01_p002",
            "language": "en",
            "code_mix": False,
        },
    )
    assert ask_resp.status_code == 200
    ans = AskAkshuResponse.model_validate(ask_resp.json())
    assert ans.cited_block_ids
    assert all(cid.startswith("ch01_") for cid in ans.cited_block_ids)
    assert "Self-Attention" in ans.answer_text or "dewrapping" in ans.answer_text
    ans_wav = client.get(ans.audio_url)
    assert ans_wav.status_code == 200
    assert ans_wav.content[:4] == b"RIFF"

    # Out-of-document question still refuses to hallucinate outside doc
    off_resp = client.post(
        f"/v1/documents/{doc_id}/ask",
        json={
            "question": "What is the capital of Mars in year 3099?",
            "active_block_id": "ch01_p001",
            "language": "en",
        },
    )
    assert off_resp.status_code == 200
    off = AskAkshuResponse.model_validate(off_resp.json())
    assert "does not directly cover" in off.answer_text
    assert off.cited_block_ids == ["ch01_p001"]

    # Missing document -> 404
    assert client.post("/v1/documents/missing/ask", json={"question": "hi"}).status_code == 404
    assert client.get("/v1/documents/missing/chapters/0/audio").status_code == 404


def test_sample_narration_switch_translates_before_speech_and_reuses_track(tmp_path):
    from services.voice import FallbackSynthTTSProvider

    spoken = []

    class TestSpeech(FallbackSynthTTSProvider):
        provider_name = "test-speech"

        def synthesize(self, text, *, language, **kwargs):
            spoken.append((language, text))
            return super().synthesize("ok", language=language, **kwargs)

    class Translator:
        async def translate_text(self, text, source_language, target_language):
            assert source_language == "en"
            return {"ta": "காலை வணக்கம்", "hi": "सुप्रभात"}[target_language]

    app = create_app(
        settings=Settings(storage_dir=tmp_path, akshara_provider_mode="mock"),
        tts_provider=TestSpeech(),
    )
    app.state.voice_pipeline._translator = Translator()
    url = "/v1/documents/sample_attention/chapters/0/audio"
    with TestClient(app) as client:
        for language, mode in [("ta", "verbatim"), ("hi", "podcast"), ("en", "verbatim")]:
            spoken.clear()
            options = {"language": language, "mode": mode}
            assert client.post(url, json=options).status_code == 202
            result = client.get(url, params=options).json()
            assert result["status"] == "ready"
            track = result["track"]
            assert track["language"] == language
            assert spoken == [(language, line["text"]) for line in track["alignment"]]
            assert spoken[0][1] == {
                "ta": "காலை வணக்கம்", "hi": "सुप्रभात", "en": "Attention, Reflow, and Retention",
            }[language]
            assert client.get(track["audio_url"]).content.startswith(b"RIFF")
        spoken.clear()
        cached = client.post(url, json={"language": "ta", "mode": "verbatim"}).json()
        assert cached["status"] == "ready"
        assert cached["track"]["language"] == "ta"
        assert not spoken
        assert not app.state.document_store.list_documents()


def test_podcast_translation_preserves_non_english_source_and_word_boundaries(tmp_path):
    from services.voice import FallbackSynthTTSProvider, VoicePipelineService, _split_translation_chunks
    from schemas.document import ContentBlock

    long_text = " ".join(["अक्षर"] * 500)
    chunks = _split_translation_chunks(long_text, limit=180)
    assert len(chunks) > 1
    assert all(len(c) <= 180 and not c.startswith(" ") and not c.endswith(" ") for c in chunks)
    assert " ".join(chunks) == long_text

    calls = []

    class Translator:
        async def translate_text(self, text, source_language, target_language):
            calls.append((source_language, target_language, text))
            return f"[{target_language}] {text}"

    voice = VoicePipelineService(
        tmp_path,
        tts_provider=FallbackSynthTTSProvider(),
        translator=Translator(),
    )
    blocks = [ContentBlock(
        block_id="ch01_p001", chapter_index=0, page_number=1,
        type="paragraph", text="हिंदी पाठ में ध्यान से पठन होता है।",
    )]

    # Same-language Hindi podcast must not call Translate pretending source is English.
    voice.generate_chapter_audio(
        document_id="doc_hi", document_title="हिंदी", chapter_index=0,
        blocks=blocks, mode="podcast", language="hi", source_language="hi",
    )
    assert calls == []

    # Cross-language Hindi -> Tamil podcast translates blocks using source_language="hi".
    voice.generate_chapter_audio(
        document_id="doc_hi", document_title="हिंदी", chapter_index=0,
        blocks=blocks, mode="podcast", language="ta", source_language="hi",
    )
    assert calls == [("hi", "ta", blocks[0].text)]


def test_cross_language_podcast_keeps_all_12_blocks_without_english_boilerplate(tmp_path):
    from schemas.document import ContentBlock
    from services.voice import FallbackSynthTTSProvider, VoicePipelineService

    translated_ids = []

    class Translator:
        async def translate_text(self, text, source_language, target_language):
            assert source_language == "hi" and target_language == "ta"
            translated_ids.append(text)
            return f"தமிழ் {text}"

    voice = VoicePipelineService(
        tmp_path, tts_provider=FallbackSynthTTSProvider(), translator=Translator(),
    )
    blocks = [
        ContentBlock(
            block_id=f"ch01_p{i:03d}", chapter_index=0, page_number=1,
            type="paragraph", text=f"हिंदी वाक्य {i}।",
        )
        for i in range(1, 13)
    ]
    track = voice.generate_chapter_audio(
        document_id="doc_hi12", document_title="हिंदी अध्ययन", chapter_index=0,
        blocks=blocks, mode="podcast", language="ta", source_language="hi",
    )
    assert len(translated_ids) == 12
    assert len(track.alignment) == 13
    assert {e.block_id for e in track.alignment} >= {"ch01_p011", "ch01_p012"}
    for entry in track.alignment:
        assert "Welcome to Akshara Podcast" not in entry.text
        assert "According to" not in entry.text
        assert "Next section:" not in entry.text


def test_unsupported_languages_return_400_instead_of_hindi_fallback(tmp_path):
    from fastapi.testclient import TestClient
    from akshara_api.config import Settings
    from akshara_api.main import create_app

    app = create_app(Settings(_env_file=None, storage_dir=tmp_path, AKSHARA_PROVIDER_MODE="live", SARVAM_API_KEY="sk_test"))
    with TestClient(app) as client:
        tr_bad = client.post(
            "/v1/documents/sample_attention/translate-block",
            json={"block_id": "ch01_p001", "selection": "Hello", "target_language": "fr"},
        )
        assert tr_bad.status_code == 400
        assert "Unsupported language" in tr_bad.json()["detail"]

        for bad_tts in ("ur", "as", "ur-IN", "as-IN"):
            tts_bad = client.post(
                "/v1/documents/sample_attention/chapters/0/audio",
                json={"mode": "verbatim", "language": bad_tts, "code_mix": False},
            )
            assert tts_bad.status_code == 400
            assert "Unsupported language" in tts_bad.json()["detail"]


def test_podcast_discards_unknown_sources_and_uses_requested_language():
    from schemas.document import ContentBlock
    from services.podcast import build_live_podcast

    class Script:
        provider_name = "test"

        async def generate_json(self, prompt, schema, **kwargs):
            assert "Telugu" in prompt
            return schema.model_validate({"turns": [
                {"speaker": "Host", "text": "ప్రశ్న", "block_id": "ch01_p001"},
                {"speaker": "Explainer", "text": "wrong", "block_id": "ch01_p403"},
                {"speaker": "Explainer", "text": "సమాధానం", "block_id": "ch01_p001"},
            ]})

    blocks = [ContentBlock(block_id="ch01_p001", chapter_index=0, page_number=1,
                           type="paragraph", text="A river flows from a spring in the hills into the sea.")]
    turns = build_live_podcast(Script(), "Rivers", blocks, "te")
    assert [(t.speaker, t.text) for t in turns] == [("Host", "ప్రశ్న"), ("Explainer", "సమాధానం")]
