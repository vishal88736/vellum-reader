from __future__ import annotations

import asyncio
import io
import json
from pathlib import Path

import httpx
from fastapi.testclient import TestClient
from PIL import Image
from pydantic import BaseModel

from akshara_api.config import Settings
from akshara_api.main import create_app
from providers.flux import (
    EDITORIAL_GUARDRAIL,
    NEGATIVE_CONSTRAINT,
    FalImageProvider,
    FluxImageProvider,
    deterministic_seed,
)
from providers.router import build_provider_registry
from providers.sarvam import SarvamProvider
from providers.tts_global import CartesiaTTSProvider, ElevenLabsTTSProvider
from schemas.document import ContentBlock, DecodeFormulaResponse, TranslateBlockResponse, UploadDocumentResponse
from schemas.voice import ChapterAudioJobResponse, TranscribeAudioResponse
from services.comic import (
    ComicGenerationPipeline,
    DeterministicComicScriptPlanner,
    ProviderComicImageGenerator,
)
from tests.test_ingest import StubIndicOCRAdapter, _build_two_column_pdf


def _make_webp_bytes() -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (64, 48), (250, 246, 238)).save(buf, format="WEBP")
    return buf.getvalue()


def _make_png_bytes() -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (64, 48), (29, 77, 79)).save(buf, format="PNG")
    return buf.getvalue()


def test_settings_alias_choices_loads_unprefixed_and_prefixed_env(tmp_path: Path, monkeypatch) -> None:
    for var in (
        "SARVAM_API_KEY",
        "AKSHARA_SARVAM_API_KEY",
        "BFL_API_KEY",
        "FLUX_API_KEY",
        "AKSHARA_BFL_API_KEY",
        "FAL_KEY",
        "AKSHARA_FAL_KEY",
        "GEMINI_API_KEY",
        "GROQ_API_KEY",
        "CARTESIA_API_KEY",
        "ELEVENLABS_API_KEY",
        "AKSHARA_PROVIDER_MODE",
        "LLM_PROVIDER",
        "IMAGE_PROVIDER",
        "TTS_INDIC_PROVIDER",
        "TTS_GLOBAL_PROVIDER",
        "STT_PROVIDER",
    ):
        monkeypatch.delenv(var, raising=False)

    env_file = tmp_path / ".env"
    env_file.write_text(
        "\n".join(
            [
                "AKSHARA_PROVIDER_MODE=live",
                "SARVAM_API_KEY=sk_sarvam_unprefixed",
                "BFL_API_KEY=bfl_unprefixed",
                "FAL_KEY=fal_unprefixed",
                "LLM_PROVIDER=sarvam",
                "IMAGE_PROVIDER=flux",
            ]
        ),
        encoding="utf-8",
    )
    loaded = Settings(_env_file=env_file)
    assert loaded.akshara_provider_mode == "live"
    assert loaded.sarvam_api_key == "sk_sarvam_unprefixed"
    assert loaded.bfl_api_key == "bfl_unprefixed"
    assert loaded.flux_api_key == "bfl_unprefixed"
    assert loaded.fal_key == "fal_unprefixed"
    assert loaded.llm_provider == "sarvam"
    assert loaded.image_provider == "flux"

    monkeypatch.setenv("AKSHARA_SARVAM_API_KEY", "sk_sarvam_prefixed")
    monkeypatch.setenv("AKSHARA_FAL_KEY", "fal_prefixed")
    prefixed = Settings(_env_file=None)
    assert prefixed.sarvam_api_key == "sk_sarvam_prefixed"
    assert prefixed.fal_key == "fal_prefixed"


def test_health_providers_endpoint_never_leaks_keys(tmp_path: Path) -> None:
    secret_sarvam = "sk_super_secret_sarvam_value"
    secret_bfl = "bfl_super_secret_value"

    # Mock mode: clean, zero warnings
    mock_app = create_app(settings=Settings(_env_file=None, storage_dir=tmp_path / "mock", AKSHARA_PROVIDER_MODE="mock"))
    mock_resp = TestClient(mock_app).get("/v1/health/providers")
    assert mock_resp.status_code == 200
    body = mock_resp.json()
    assert set(body.keys()) == {
        "provider_mode",
        "sarvam_configured",
        "image_provider",
        "tts_indic",
        "stt_indic",
        "ocr_provider",
        "warnings",
    }
    assert body["provider_mode"] == "mock"
    assert body["sarvam_configured"] is False
    assert body["warnings"] == []

    # Live mode without keys: surfaces actionable warnings
    live_empty_app = create_app(
        settings=Settings(
            _env_file=None,
            storage_dir=tmp_path / "live_empty",
            AKSHARA_PROVIDER_MODE="live",
            LLM_PROVIDER="sarvam",
            IMAGE_PROVIDER="flux",
            TTS_INDIC_PROVIDER="sarvam",
            TTS_GLOBAL_PROVIDER="cartesia",
            STT_PROVIDER="sarvam",
            AKSHARA_PGVECTOR_DSN="postgresql://localhost/akshara",
        )
    )
    warn_body = TestClient(live_empty_app).get("/v1/health/providers").json()
    assert warn_body["provider_mode"] == "live"
    assert warn_body["sarvam_configured"] is False
    assert any("SARVAM_API_KEY" in w for w in warn_body["warnings"])
    assert any("IMAGE_PROVIDER" in w for w in warn_body["warnings"])

    # Live mode with keys: configured=True and zero raw key text anywhere
    live_cfg_app = create_app(
        settings=Settings(
            _env_file=None,
            storage_dir=tmp_path / "live_cfg",
            AKSHARA_PROVIDER_MODE="live",
            SARVAM_API_KEY=secret_sarvam,
            BFL_API_KEY=secret_bfl,
            LLM_PROVIDER="sarvam",
            IMAGE_PROVIDER="flux",
            TTS_INDIC_PROVIDER="sarvam",
            TTS_GLOBAL_PROVIDER="bulbul",
            STT_PROVIDER="sarvam",
        )
    )
    cfg_resp = TestClient(live_cfg_app).get("/v1/health/providers")
    assert cfg_resp.status_code == 200
    assert secret_sarvam not in cfg_resp.text
    assert secret_bfl not in cfg_resp.text
    cfg_body = cfg_resp.json()
    assert cfg_body["sarvam_configured"] is True
    assert cfg_body["image_provider"] == "flux"
    assert cfg_body["tts_indic"] == "sarvam"
    assert cfg_body["stt_indic"] == "sarvam"
    assert cfg_body["ocr_provider"] == "sarvam"


def test_flux_deterministic_seed_guardrail_and_async_polling() -> None:
    s1 = deterministic_seed("chapter-1-reader-teal")
    s2 = deterministic_seed("chapter-1-reader-teal")
    s3 = deterministic_seed("chapter-1-guide-terracotta")
    assert s1 == s2
    assert s1 != s3
    assert 0 <= s1 <= 0xFFFFFFFF

    webp_bytes = _make_webp_bytes()
    seen_requests: list[tuple[str, str, dict | None]] = []
    poll_count = 0

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal poll_count
        body = json.loads(request.content.decode("utf-8")) if request.content else None
        seen_requests.append((request.method, str(request.url), body))
        if request.url.path.endswith("/flux-pro-1.1"):
            return httpx.Response(
                200,
                json={"id": "job_123", "polling_url": "https://api.bfl.ai/v1/get_result?id=job_123"},
            )
        if request.url.path.endswith("/get_result"):
            poll_count += 1
            if poll_count < 2:
                return httpx.Response(200, json={"status": "Pending"})
            return httpx.Response(
                200,
                json={"status": "Ready", "result": {"sample": "https://cdn.bfl.ai/panel.webp"}},
            )
        if request.url.host == "cdn.bfl.ai":
            return httpx.Response(200, content=webp_bytes, headers={"content-type": "image/webp"})
        return httpx.Response(404)

    async def _run() -> bytes:
        provider = FluxImageProvider(
            api_key="bfl_test",
            poll_interval_seconds=0.01,
            max_wait_seconds=2.0,
            transport=httpx.MockTransport(handler),
        )
        prompt = provider.build_constrained_prompt("Calm library desk", "editorial_ink")
        assert EDITORIAL_GUARDRAIL in prompt
        assert NEGATIVE_CONSTRAINT in prompt
        return await provider.generate_panel("Calm library desk", "editorial_ink", "seed-abc", "4:3")

    out = asyncio.run(_run())
    assert out == webp_bytes
    assert poll_count == 2
    assert seen_requests[0][2] is not None
    assert seen_requests[0][2]["seed"] == deterministic_seed("seed-abc")
    assert EDITORIAL_GUARDRAIL in seen_requests[0][2]["prompt"]

    def fal_handler(request: httpx.Request) -> httpx.Response:
        if request.url.host == "fal.run":
            return httpx.Response(200, json={"images": [{"url": "https://fal.media/panel.webp"}]})
        return httpx.Response(200, content=webp_bytes)

    fal_out = asyncio.run(
        FalImageProvider(api_key="fal_test", transport=httpx.MockTransport(fal_handler)).generate_panel(
            "Quiet desk", "webtoon", "seed-abc", "3:4"
        )
    )
    assert fal_out == webp_bytes


def test_global_tts_adapters_produce_valid_wav() -> None:
    fake_pcm = b"\x00\x00\x10\x00" * 512

    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, content=fake_pcm)

    async def _run() -> None:
        cartesia = CartesiaTTSProvider(api_key="c_key", transport=httpx.MockTransport(handler))
        wav1, spans1 = await cartesia.synthesize_sentences(["Hello.", "World."], language="en")
        assert wav1[:4] == b"RIFF" and wav1[8:12] == b"WAVE"
        assert len(spans1) == 2 and spans1[1].start_ms == spans1[0].end_ms

        eleven = ElevenLabsTTSProvider(api_key="e_key", transport=httpx.MockTransport(handler))
        wav2, spans2 = await eleven.synthesize_sentences(["One sentence."], language="fr")
        assert wav2[:4] == b"RIFF" and wav2[8:12] == b"WAVE"
        assert len(spans2) == 1 and spans2[0].end_ms > spans2[0].start_ms

    asyncio.run(_run())


def test_comic_live_image_provider_converts_png_and_flags_fallback(tmp_path: Path) -> None:
    png_bytes = _make_png_bytes()

    class StubPngImageProvider:
        provider_name = "flux"

        async def generate_panel(
            self, scene_prompt: str, style_preset: str, continuity_seed: str, aspect_ratio: str = "4:3"
        ) -> bytes:
            _ = (scene_prompt, style_preset, continuity_seed, aspect_ratio)
            return png_bytes

    class FailingImageProvider:
        provider_name = "flux"

        async def generate_panel(
            self, scene_prompt: str, style_preset: str, continuity_seed: str, aspect_ratio: str = "4:3"
        ) -> bytes:
            _ = (scene_prompt, style_preset, continuity_seed, aspect_ratio)
            raise RuntimeError("Upstream 503")

    blocks = [
        ContentBlock(block_id="ch01_p001", chapter_index=0, page_number=1, type="paragraph", text="Clear layout.")
    ]

    ok_pipeline = ComicGenerationPipeline(
        tmp_path / "ok",
        script_planner=DeterministicComicScriptPlanner(),
        image_generator=ProviderComicImageGenerator(StubPngImageProvider(), is_live=True),
        is_live=False,  # isolate renderer fallback flag
    )
    ok_chapter = ok_pipeline.generate_chapter(
        document_id="doc1",
        document_title="Test",
        chapter_index=0,
        blocks=blocks,
        style="editorial_ink",
        target_language="en",
        max_panels=1,
    )
    assert ok_chapter.fallback_used is False
    saved = ok_pipeline.find_panel_file("doc1", 0, ok_chapter.panels[0].image_url.rsplit("/", 1)[-1])
    assert saved is not None and saved.read_bytes()[:4] == b"RIFF" and saved.read_bytes()[8:12] == b"WEBP"

    fail_pipeline = ComicGenerationPipeline(
        tmp_path / "fail",
        script_planner=DeterministicComicScriptPlanner(),
        image_generator=ProviderComicImageGenerator(FailingImageProvider(), is_live=True),
        is_live=True,
    )
    fail_chapter = fail_pipeline.generate_chapter(
        document_id="doc2",
        document_title="Test",
        chapter_index=0,
        blocks=blocks,
        style="editorial_ink",
        target_language="en",
        max_panels=1,
    )
    assert fail_chapter.fallback_used is True


def test_transcribe_decode_and_translate_endpoints(tmp_path: Path) -> None:
    pdf_path = tmp_path / "paper.pdf"
    _build_two_column_pdf(pdf_path)

    app = create_app(
        settings=Settings(_env_file=None, storage_dir=tmp_path / "data", AKSHARA_PROVIDER_MODE="mock"),
        ocr_adapter=StubIndicOCRAdapter(),
    )
    client = TestClient(app)

    with pdf_path.open("rb") as f:
        up = client.post("/v1/documents/upload", files={"file": ("paper.pdf", f, "application/pdf")})
    assert up.status_code == 202
    doc_id = UploadDocumentResponse.model_validate(up.json()).document_id

    # 1. /transcribe validation + mock routing
    assert client.post(
        "/v1/documents/missing/transcribe",
        files={"file": ("clip.wav", b"RIFFfake", "audio/wav")},
    ).status_code == 404
    assert client.post(
        f"/v1/documents/{doc_id}/transcribe",
        files={"file": ("notes.txt", b"hello", "text/plain")},
    ).status_code == 400
    assert client.post(
        f"/v1/documents/{doc_id}/transcribe",
        files={"file": ("empty.wav", b"", "audio/wav")},
    ).status_code == 400

    tr_hi = client.post(
        f"/v1/documents/{doc_id}/transcribe",
        files={"file": ("voice.webm", b"webm-audio-bytes", "audio/webm")},
        data={"language_hint": "hi-en"},
    )
    assert tr_hi.status_code == 200
    parsed_hi = TranscribeAudioResponse.model_validate(tr_hi.json())
    assert parsed_hi.provider == "mock-stt-indic"
    assert parsed_hi.language_code == "hi-en"
    assert parsed_hi.fallback_used is False

    tr_en = client.post(
        f"/v1/documents/{doc_id}/transcribe",
        files={"file": ("voice.mp3", b"mp3-audio-bytes", "audio/mpeg")},
        data={"language_hint": "en"},
    )
    assert tr_en.status_code == 200
    parsed_en = TranscribeAudioResponse.model_validate(tr_en.json())
    assert parsed_en.provider == "mock-stt-global"

    # 2. /blocks/{block_id}/decode offline fallback
    blocks_resp = client.get(f"/v1/documents/{doc_id}/blocks?chapter=0")
    first_block_id = blocks_resp.json()["items"][0]["block_id"]
    dec_resp = client.post(f"/v1/documents/{doc_id}/blocks/{first_block_id}/decode")
    assert dec_resp.status_code == 200
    decoded = DecodeFormulaResponse.model_validate(dec_resp.json())
    assert decoded.provider == "offline-glossary"
    assert decoded.fallback_used is False
    assert len(decoded.symbols) >= 1
    assert client.post(f"/v1/documents/{doc_id}/blocks/ch01_p999/decode").status_code == 404

    # 3. Live Sarvam STT + Translate + LLM decode via httpx.MockTransport
    captured_stt: dict[str, str] = {}

    def sarvam_handler(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/speech-to-text":
            raw_body = request.content.decode("latin1")
            if "codemix" in raw_body:
                captured_stt["mode"] = "codemix"
            if "saaras:v4" in raw_body:
                captured_stt["model"] = "saaras:v4"
            return httpx.Response(200, json={"transcript": "Yeh formula attention explain karta hai"})
        if request.url.path == "/translate":
            return httpx.Response(200, json={"translated_text": "यह सूत्र ध्यान को समझाता है"})
        if request.url.path == "/v1/chat/completions":
            return httpx.Response(
                200,
                json={
                    "choices": [
                        {
                            "message": {
                                "content": json.dumps(
                                    {
                                        "summary": "Computes weighted relevance between tokens.",
                                        "symbols": [
                                            {"symbol": "Q", "meaning": "Query vector", "source": "llm"}
                                        ],
                                    }
                                )
                            }
                        }
                    ]
                },
            )
        return httpx.Response(404)

    sarvam_stub = SarvamProvider(api_key="sk_test", transport=httpx.MockTransport(sarvam_handler))
    live_app = create_app(
        settings=Settings(
            _env_file=None,
            storage_dir=tmp_path / "live_data",
            AKSHARA_PROVIDER_MODE="live",
            SARVAM_API_KEY="sk_test",
            LLM_PROVIDER="sarvam",
            STT_PROVIDER="sarvam",
            TTS_INDIC_PROVIDER="sarvam",
            TTS_GLOBAL_PROVIDER="bulbul",
        ),
        ocr_adapter=StubIndicOCRAdapter(),
    )
    # Inject mock-transport SarvamProvider into registry and voice_pipeline
    live_app.state.provider_registry.translator = sarvam_stub
    live_app.state.provider_registry.stt_router.indic_provider = sarvam_stub
    live_app.state.voice_pipeline._llm = sarvam_stub
    live_client = TestClient(live_app)

    with pdf_path.open("rb") as f:
        live_up = live_client.post("/v1/documents/upload", files={"file": ("paper.pdf", f, "application/pdf")})
    live_doc_id = UploadDocumentResponse.model_validate(live_up.json()).document_id
    live_block_id = live_client.get(f"/v1/documents/{live_doc_id}/blocks?chapter=0").json()["items"][0]["block_id"]

    live_tr = live_client.post(
        f"/v1/documents/{live_doc_id}/transcribe",
        files={"file": ("ask.webm", b"fake-webm", "audio/webm")},
        data={"language_hint": "hi-en"},
    )
    assert live_tr.status_code == 200
    assert TranscribeAudioResponse.model_validate(live_tr.json()).transcript == "Yeh formula attention explain karta hai"
    assert captured_stt == {"mode": "codemix", "model": "saaras:v4"}

    live_tl = live_client.post(
        f"/v1/documents/{live_doc_id}/translate-block",
        json={"block_id": live_block_id, "text": "This formula explains attention.", "target_language": "hi"},
    )
    assert live_tl.status_code == 200
    tl = TranslateBlockResponse.model_validate(live_tl.json())
    assert tl.provider == "sarvam-translate"
    assert tl.fallback_used is False
    assert "ध्यान" in tl.translated_text

    live_dec = live_client.post(f"/v1/documents/{live_doc_id}/blocks/{live_block_id}/decode")
    assert live_dec.status_code == 200
    dec = DecodeFormulaResponse.model_validate(live_dec.json())
    assert dec.provider == "sarvam"
    assert dec.fallback_used is False
    assert dec.symbols[0].symbol == "Q"

    # Async audio job in live mode without real TTS transport falls back cleanly and marks fallback_used=True
    live_audio_post = live_client.post(
        f"/v1/documents/{live_doc_id}/chapters/0/audio",
        json={"mode": "verbatim", "language": "en", "code_mix": False},
    )
    assert live_audio_post.status_code == 202
    live_audio_get = live_client.get(f"/v1/documents/{live_doc_id}/chapters/0/audio?mode=verbatim&language=en")
    assert live_audio_get.status_code == 200
    live_job = ChapterAudioJobResponse.model_validate(live_audio_get.json())
    assert live_job.status == "ready"
    assert live_job.track is not None
    assert live_job.track.fallback_used is True


def test_registry_health_summary_type() -> None:
    class _Empty(BaseModel):
        pass

    _ = _Empty
    cfg = Settings(_env_file=None, AKSHARA_PROVIDER_MODE="mock")
    reg = build_provider_registry(cfg)
    assert reg.health_summary()["provider_mode"] == "mock"
