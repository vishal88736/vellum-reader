from __future__ import annotations

from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from PIL import Image
from pydantic import ValidationError

from akshara_api.config import Settings
from akshara_api.main import create_app
from schemas.comic import ComicChapter, ComicJobResponse, ComicPanel, ContinuityBible
from schemas.document import ContentBlock, UploadDocumentResponse
from services.comic import (
    ComicGenerationPipeline,
    DeterministicComicScriptPlanner,
    PlannedPanel,
    PlannedScript,
    validate_panel_provenance,
)
from tests.test_ingest import StubIndicOCRAdapter, _build_two_column_pdf


class BadProvenancePlanner:
    provider_name = "bad-provenance"

    def plan_chapter(
        self,
        *,
        document_title: str,
        chapter_index: int,
        blocks: list[ContentBlock],
        style: str,
        target_language: str,
        max_panels: int,
    ) -> PlannedScript:
        _ = (document_title, chapter_index, blocks, style, target_language, max_panels)
        planner = DeterministicComicScriptPlanner()
        bible = planner.plan_chapter(
            document_title="Doc",
            chapter_index=0,
            blocks=blocks,
            style="editorial_ink",
            target_language="en",
            max_panels=1,
        ).continuity_bible
        return PlannedScript(
            continuity_bible=bible,
            panels=[
                PlannedPanel(
                    panel_id="ch01_panel_01",
                    source_block_ids=["ch99_p999"],
                    scene_prompt="Hallucinated scene",
                    caption="Caption",
                    dialogue=[],
                    is_twist_or_key_insight=False,
                )
            ],
        )


def _sample_blocks() -> list[ContentBlock]:
    return [
        ContentBlock(
            block_id="ch01_p001",
            chapter_index=0,
            page_number=1,
            type="heading",
            text="Memory & Reflow",
        ),
        ContentBlock(
            block_id="ch01_p002",
            chapter_index=0,
            page_number=1,
            type="paragraph",
            text="Reflowed layouts deliver measurable clarity across devices.",
        ),
        ContentBlock(
            block_id="ch01_p003",
            chapter_index=0,
            page_number=1,
            type="equation",
            text="R(t) = e^(-t / S)",
        ),
        ContentBlock(
            block_id="ch01_p004",
            chapter_index=0,
            page_number=2,
            type="quote",
            text="To read well is to listen twice to the quiet geometry of the page.",
        ),
    ]


def test_comic_schema_requires_non_empty_provenance_and_forbids_extras() -> None:
    with pytest.raises(ValidationError):
        ComicPanel(
            panel_id="ch01_panel_01",
            source_block_ids=[],
            scene_prompt="Scene",
            caption="Caption",
            dialogue=[],
            is_twist_or_key_insight=False,
            image_url="/panel.webp",
        )

    with pytest.raises(ValidationError):
        ContinuityBible(
            setting_style="ink",
            color_palette=["#FAF6EE"],
            entities=[],
            summary="Missing entities",
        )


def test_provenance_gate_rejects_hallucinated_block_ids(tmp_path: Path) -> None:
    blocks = _sample_blocks()
    bad_panel = PlannedPanel(
        panel_id="ch01_panel_01",
        source_block_ids=["ch01_p001", "ch01_p888"],
        scene_prompt="Scene",
        caption="Caption",
        dialogue=[],
        is_twist_or_key_insight=False,
    )
    with pytest.raises(ValueError, match="ch01_p888"):
        validate_panel_provenance([bad_panel], blocks)

    pipeline = ComicGenerationPipeline(tmp_path / "storage", script_planner=BadProvenancePlanner())
    with pytest.raises(ValueError, match="ch99_p999"):
        pipeline.generate_chapter(
            document_id="doc_x",
            document_title="Test",
            chapter_index=0,
            blocks=blocks,
            style="editorial_ink",
            target_language="en",
        )


@pytest.mark.parametrize("style", ["editorial_ink", "webtoon", "whiteboard"])
def test_comic_pipeline_renders_valid_webp_panels_for_all_styles(tmp_path: Path, style: str) -> None:
    blocks = _sample_blocks()
    valid_ids = {b.block_id for b in blocks}
    pipeline = ComicGenerationPipeline(tmp_path / "storage")

    chapter = pipeline.generate_chapter(
        document_id="doc_c",
        document_title="Memory Study",
        chapter_index=0,
        blocks=blocks,
        style=style,  # type: ignore[arg-type]
        target_language="en",
        max_panels=4,
    )
    validated = ComicChapter.model_validate(chapter.model_dump())
    assert validated.style == style
    assert len(validated.panels) == 4
    assert len(validated.continuity_bible.entities) >= 2
    assert any(p.is_twist_or_key_insight for p in validated.panels)

    for panel in validated.panels:
        assert panel.source_block_ids
        assert set(panel.source_block_ids).issubset(valid_ids)
        filename = panel.image_url.rsplit("/", 1)[-1]
        webp_path = pipeline.find_panel_file("doc_c", 0, filename)
        assert webp_path is not None and webp_path.exists()
        with Image.open(webp_path) as image:
            assert image.size == ((432, 576) if style == "webtoon" else (768, 576))
        raw = webp_path.read_bytes()
        assert raw[:4] == b"RIFF" and raw[8:12] == b"WEBP"


def test_comic_rest_endpoints_end_to_end(tmp_path: Path) -> None:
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

    # Before generation -> 404
    assert client.get(f"/v1/documents/{doc_id}/chapters/0/comic").status_code == 404

    # Kick off comic generation
    gen = client.post(
        f"/v1/documents/{doc_id}/chapters/0/comic",
        json={"style": "webtoon", "target_language": "hi", "max_panels": 4},
    )
    assert gen.status_code == 202
    ComicJobResponse.model_validate(gen.json())

    # BackgroundTasks finishes synchronously inside TestClient -> status is ready!
    status_resp = client.get(f"/v1/documents/{doc_id}/chapters/0/comic")
    assert status_resp.status_code == 200
    job = ComicJobResponse.model_validate(status_resp.json())
    assert job.status == "ready"
    assert job.progress_percent == 100
    assert job.rendered_panels == job.total_panels
    assert job.comic is not None
    assert job.comic.style == "webtoon"
    assert job.comic.target_language == "hi"

    # Fetch first rendered WebP panel
    panel_resp = client.get(job.comic.panels[0].image_url)
    assert panel_resp.status_code == 200
    assert panel_resp.headers["content-type"] == "image/webp"
    assert panel_resp.content[:4] == b"RIFF" and panel_resp.content[8:12] == b"WEBP"

    # Missing document / empty chapter -> 404
    assert (
        client.post(
            "/v1/documents/missing/chapters/0/comic",
            json={"style": "editorial_ink", "target_language": "en"},
        ).status_code
        == 404
    )
    assert (
        client.post(
            f"/v1/documents/{doc_id}/chapters/9/comic",
            json={"style": "editorial_ink", "target_language": "en"},
        ).status_code
        == 404
    )


def test_regenerated_styles_keep_distinct_retrievable_images(tmp_path: Path) -> None:
    pipeline = ComicGenerationPipeline(tmp_path)
    chapters = [pipeline.generate_chapter(
        document_id="doc_styles", document_title="Memory", chapter_index=0,
        blocks=_sample_blocks(), style=style, target_language="en", max_panels=1,
    ) for style in ("editorial_ink", "webtoon", "editorial_ink")]
    urls = [chapter.panels[0].image_url for chapter in chapters]
    assert len(set(urls)) == 3
    for chapter in chapters:
        filename = chapter.panels[0].image_url.rsplit("/", 1)[-1]
        image = pipeline.find_panel_file("doc_styles", 0, filename)
        assert image is not None
        assert chapter.style in image.parent.name
