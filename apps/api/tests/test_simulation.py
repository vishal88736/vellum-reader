from __future__ import annotations

import asyncio
import json
from pathlib import Path

import httpx
import pytest
from fastapi.testclient import TestClient

from akshara_api.config import Settings
from akshara_api.main import create_app
from schemas.document import ContentBlock
from services.simulation import (
    SIMULATION_CSP,
    SIMULATION_FALLBACK_MODEL,
    SIMULATION_MODEL,
    SimulationService,
    sanitize_and_wrap_simulation_html,
)

_GOOD_SIM_HTML = """
<style>
  .card { background: #FFFDF9; border: 1px solid #DDD4C3; padding: 10px; border-radius: 12px; }
</style>
<div id="sim-root" class="card" data-step="0">
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 180">
    <rect x="0" y="0" width="360" height="180" fill="#FAF6EE"/>
    <path d="M20,30 Q120,60 320,140" stroke="#1F4A23" stroke-width="3" fill="none"/>
    <circle id="dot" cx="20" cy="30" r="6" fill="#E8B655"/>
  </svg>
  <button id="btn-prev" type="button">Prev</button>
  <button id="btn-play" type="button">Play</button>
  <button id="btn-next" type="button">Next</button>
  <span id="step-counter">1 / 2</span>
  <div id="step-caption">Initial state</div>
</div>
<script>
  let idx = 0;
  document.getElementById("btn-next").onclick = () => {
    idx = (idx + 1) % 2;
    document.getElementById("sim-root").setAttribute("data-step", String(idx));
  };
</script>
"""


def _equation_block() -> ContentBlock:
    return ContentBlock(
        block_id="ch01_p003",
        chapter_index=0,
        page_number=1,
        type="equation",
        text="R(t) = e^(-t / S)",
    )


def test_sanitizer_injects_strict_csp_and_preserves_safe_svg_xmlns() -> None:
    wrapped = sanitize_and_wrap_simulation_html(
        _GOOD_SIM_HTML,
        title="Retention Curve",
        language="hi",
        rtl=False,
    )
    assert f'<meta http-equiv="Content-Security-Policy" content="{SIMULATION_CSP}">' in wrapped
    assert 'lang="hi" dir="ltr"' in wrapped
    assert 'overflow-x:hidden' in wrapped
    assert 'viewBox="0 0 360 180"' in wrapped

    wrapped_ur = sanitize_and_wrap_simulation_html(
        _GOOD_SIM_HTML,
        title="Retention Curve",
        language="ur",
        rtl=True,
    )
    assert 'lang="ur" dir="rtl"' in wrapped_ur


def test_sanitizer_strips_prose_and_markdown_fences_around_html() -> None:
    noisy = (
        "Here is a self-contained HTML simulation for your equation:\n"
        "```html\n"
        + _GOOD_SIM_HTML
        + "\n```\n"
        "---\n**Optimization Tip:** Adjust the slider range if desired."
    )
    wrapped = sanitize_and_wrap_simulation_html(
        noisy, title="Clean", language="hi", rtl=False
    )
    assert "Here is a self-contained" not in wrapped
    assert "Optimization Tip" not in wrapped
    assert "```" not in wrapped
    assert SIMULATION_CSP in wrapped


@pytest.mark.parametrize(
    "bad_html",
    [
        _GOOD_SIM_HTML + '<script src="https://cdn.example.com/app.js"></script>',
        _GOOD_SIM_HTML + '<script>fetch("/api/secret")</script>',
        _GOOD_SIM_HTML + '<script>new XMLHttpRequest()</script>',
        _GOOD_SIM_HTML + '<script>new WebSocket("ws://evil")</script>',
        _GOOD_SIM_HTML + '<style>@import "https://fonts.googleapis.com/css?family=Inter";</style>',
        _GOOD_SIM_HTML + '<img src="https://evil.example/pixel.png" />',
        _GOOD_SIM_HTML + '<a href="https://evil.example">x</a>',
        _GOOD_SIM_HTML + '<script>const u = "//cdn.evil.example/lib.js";</script>',
        _GOOD_SIM_HTML + '<script>window.parent.postMessage("x", "*");</script>',
        _GOOD_SIM_HTML + '<script>localStorage.getItem("token");</script>',
        '<div><p>No SVG diagram at all</p></div>',
        '<div><svg viewBox="0 0 100 100"><path d="   "/></svg></div>',
        '<div><svg><rect x="0" y="0" width="10" height="10"/><circle r="5"/></svg></div>',  # missing viewBox
    ],
)
def test_sanitizer_rejects_unsafe_or_invalid_simulations(bad_html: str) -> None:
    with pytest.raises(ValueError):
        sanitize_and_wrap_simulation_html(bad_html, title="Bad", language="en", rtl=False)


def test_simulation_service_caches_per_doc_block_language_and_retries_then_falls_back(tmp_path: Path) -> None:
    calls: list[str] = []

    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/v2/systemone":
            return httpx.Response(
                200,
                json={"answers": {"worth_simulating": {"type": "noul", "noul": 0.94}}},
            )
        body = json.loads(request.content.decode("utf-8"))
        calls.append(body["model"])
        if body["model"] == SIMULATION_MODEL and calls.count(SIMULATION_MODEL) == 1:
            # First attempt returns unsafe HTML with fetch(); must retry primary once.
            return httpx.Response(
                200,
                json={"choices": [{"finish_reason": "stop", "message": {"content": _GOOD_SIM_HTML + "<script>fetch('/x')</script>"}}]},
            )
        return httpx.Response(
            200,
            json={"choices": [{"finish_reason": "stop", "message": {"content": _GOOD_SIM_HTML}}]},
        )

    svc = SimulationService(
        tmp_path,
        api_key="sk_test",
        is_live=True,
        transport=httpx.MockTransport(handler),
    )
    blk = _equation_block()
    res1 = asyncio.run(svc.generate_simulation(document_id="doc_a", block=blk, context_text="R is retention", language="en"))
    assert res1.cached is False
    assert res1.fallback_used is False
    assert res1.provider == SIMULATION_MODEL
    assert res1.prism_probability == pytest.approx(0.94)
    assert SIMULATION_CSP in res1.html
    assert calls == [SIMULATION_MODEL, SIMULATION_MODEL]

    # Second call for same (doc, block, lang) serves from disk cache without hitting model.
    res2 = asyncio.run(svc.generate_simulation(document_id="doc_a", block=blk, context_text="R is retention", language="en"))
    assert res2.cached is True
    assert len(calls) == 2

    # Different language triggers fresh generation (distinct cache key).
    res_hi = asyncio.run(svc.generate_simulation(document_id="doc_a", block=blk, context_text="R is retention", language="hi"))
    assert res_hi.cached is False
    assert res_hi.language == "hi"
    assert len(calls) == 3

    # Fallback to sarvam-105b when primary keeps failing.
    fb_calls: list[str] = []

    def handler_fb(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/v2/systemone":
            return httpx.Response(200, json={"answers": {"worth_simulating": {"type": "noul", "noul": 0.9}}})
        body = json.loads(request.content.decode("utf-8"))
        fb_calls.append(body["model"])
        if body["model"] == SIMULATION_MODEL:
            return httpx.Response(200, json={"choices": [{"finish_reason": "length", "message": {"content": None}}]})
        return httpx.Response(200, json={"choices": [{"finish_reason": "stop", "message": {"content": _GOOD_SIM_HTML}}]})

    svc_fb = SimulationService(
        tmp_path / "fb",
        api_key="sk_test",
        is_live=True,
        transport=httpx.MockTransport(handler_fb),
    )
    res_fb = asyncio.run(svc_fb.generate_simulation(document_id="doc_b", block=blk, context_text="", language="ta"))
    assert res_fb.provider == SIMULATION_FALLBACK_MODEL
    assert res_fb.fallback_used is False
    assert fb_calls == [SIMULATION_MODEL, SIMULATION_MODEL, SIMULATION_FALLBACK_MODEL]


def test_simulate_endpoint_validates_language_and_serves_sample_attention(tmp_path: Path) -> None:
    app = create_app(settings=Settings(_env_file=None, storage_dir=tmp_path / "data", akshara_provider_mode="mock"))
    client = TestClient(app)

    bad = client.post(
        "/v1/documents/sample_attention/blocks/ch01_p003/simulate",
        json={"language": "fr"},
    )
    assert bad.status_code == 400
    assert "Unsupported language" in bad.json()["detail"]

    missing = client.post(
        "/v1/documents/does_not_exist/blocks/ch01_p003/simulate",
        json={"language": "en"},
    )
    assert missing.status_code == 404

    ok1 = client.post(
        "/v1/documents/sample_attention/blocks/ch01_p003/simulate",
        json={"language": "or"},
    )
    assert ok1.status_code == 200
    body1 = ok1.json()
    assert body1["language"] == "or"
    assert body1["bcp47"] == "od-IN"
    assert body1["cached"] is False
    assert SIMULATION_CSP in body1["html"]

    ok2 = client.post(
        "/v1/documents/sample_attention/blocks/ch01_p003/simulate",
        json={"language": "or"},
    )
    assert ok2.status_code == 200
    assert ok2.json()["cached"] is True
