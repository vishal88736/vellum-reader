from __future__ import annotations

import io
import zipfile
from pathlib import Path

import pymupdf
import pytest
from fastapi.testclient import TestClient
from PIL import Image
from pydantic import ValidationError

from akshara_api.config import Settings
from akshara_api.main import create_app
from schemas.document import (
    BlocksPageResponse,
    ContentBlock,
    DocumentListResponse,
    DocumentRecord,
    DocumentStatusResponse,
    PagePreviewResponse,
    TranslateBlockResponse,
    UploadDocumentResponse,
)
from services.ingest import DocumentIngestionPipeline, clean_and_reflow_text
from services.ocr import RawLayoutBlock


class StubIndicOCRAdapter:
    provider_name = "stub-indic"

    def __init__(self) -> None:
        self.calls = 0

    def extract_blocks(
        self,
        image_bytes: bytes,
        page_number: int,
        language_hint: str | None = None,
        mime_type: str = "image/png",
    ) -> list[RawLayoutBlock]:
        _ = (image_bytes, language_hint, mime_type)
        self.calls += 1
        return [
            RawLayoutBlock(
                page_number=page_number,
                chapter_index=0,
                type="heading",
                text="अध्याय १: अक्षर",
                bbox=(0.1, 0.1, 0.9, 0.2),
                is_from_ocr=True,
            ),
            RawLayoutBlock(
                page_number=page_number,
                chapter_index=0,
                type="paragraph",
                text="न क्षरति इति अक्षरः। यह देवनागरी परीक्षण पृष्ठ है।",
                bbox=(0.1, 0.25, 0.9, 0.45),
                is_from_ocr=True,
            ),
        ]


def _build_two_column_pdf(path: Path) -> None:
    doc = pymupdf.open()
    for page_num in (1, 2):
        page = doc.new_page(width=612, height=792)

        # Repeating header and footer + standalone page number (should be stripped)
        page.insert_text((72, 38), "Akshara Journal of Reading", fontsize=9)
        page.insert_text((72, 756), "Copyright 2026 Editorial Press", fontsize=9)
        page.insert_text((520, 756), str(page_num), fontsize=9)

        if page_num == 1:
            # Full-width title spanning both columns
            page.insert_text((72, 110), "Multilingual Layout Reflow Study", fontsize=22)

            # Left column (x: 54..285)
            page.insert_textbox(
                pymupdf.Rect(54, 160, 285, 320),
                "LEFT_FIRST: Modern readers require clean informa-\ntion flow across devices [1, 3].",
                fontsize=11,
            )
            page.insert_textbox(
                pymupdf.Rect(54, 340, 285, 480),
                "LEFT_SECOND: Line hyphen de-\nwrapping preserves Self-\nAttention terminology accurately.",
                fontsize=11,
            )

            # Right column (x: 325..558)
            page.insert_textbox(
                pymupdf.Rect(325, 160, 558, 320),
                "RIGHT_FIRST: This column must appear strictly after the left column finishes.",
                fontsize=11,
            )
            page.insert_textbox(
                pymupdf.Rect(325, 340, 558, 460),
                "$$E = mc^2$$",
                fontsize=11,
            )

            # Footnote at bottom margin above footer
            page.insert_textbox(
                pymupdf.Rect(54, 680, 320, 720),
                "*1 Supported by the editorial archive.",
                fontsize=8,
            )
        else:
            page.insert_textbox(
                pymupdf.Rect(54, 120, 540, 220),
                "PAGE_TWO: Continuing discussion with additional observations [2].",
                fontsize=11,
            )

    doc.save(path)
    doc.close()


def _build_scanned_pdf(path: Path) -> None:
    buf = io.BytesIO()
    Image.new("RGB", (600, 800), color=(250, 246, 238)).save(buf, format="PNG")
    doc = pymupdf.open()
    page = doc.new_page(width=612, height=792)
    page.insert_image(page.rect, stream=buf.getvalue())
    doc.save(path)
    doc.close()


def _build_sample_epub(path: Path) -> None:
    container_xml = """<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>"""

    content_opf = """<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:title>Sanskrit Poetics Sample</dc:title>
    <dc:creator>Kalidasa</dc:creator>
    <dc:language>en</dc:language>
  </metadata>
  <manifest>
    <item id="ch1" href="ch1.xhtml" media-type="application/xhtml+xml"/>
    <item id="ch2" href="ch2.xhtml" media-type="application/xhtml+xml"/>
  </manifest>
  <spine>
    <itemref idref="ch1"/>
    <itemref idref="ch2"/>
  </spine>
</package>"""

    ch1 = """<?xml version="1.0" encoding="UTF-8"?>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops">
  <body>
    <h1>Chapter One: Awakening</h1>
    <p>Reading across ancient and modern tradi-
tions reveals enduring clarity [2].</p>
    <blockquote>Memory deepens when the reader slows down and listens.</blockquote>
    <table>
      <tr><th>Script</th><th>Line Height</th></tr>
      <tr><td>Devanagari</td><td>1.75</td></tr>
    </table>
    <aside epub:type="footnote">See commentary on verse 4.</aside>
  </body>
</html>"""

    ch2 = """<?xml version="1.0" encoding="UTF-8"?>
<html xmlns="http://www.w3.org/1999/xhtml">
  <body>
    <h1>Chapter Two: Resonance</h1>
    <p>Each verse unfolds calmly in the second chapter.</p>
    <math>a^2 + b^2 = c^2</math>
  </body>
</html>"""

    with zipfile.ZipFile(path, "w") as zf:
        zf.writestr("mimetype", "application/epub+zip")
        zf.writestr("META-INF/container.xml", container_xml)
        zf.writestr("OEBPS/content.opf", content_opf)
        zf.writestr("OEBPS/ch1.xhtml", ch1)
        zf.writestr("OEBPS/ch2.xhtml", ch2)


def test_clean_and_reflow_text_merges_broken_hyphens() -> None:
    assert clean_and_reflow_text("informa-\ntion flow\nacross lines") == "information flow across lines"
    assert clean_and_reflow_text("Self-\nAttention & COVID-\n19") == "Self-Attention & COVID-19"
    assert clean_and_reflow_text("word\u00ad\nwrap") == "wordwrap"


def test_strict_schema_rejects_invalid_bbox_and_extra_fields() -> None:
    with pytest.raises(ValidationError):
        ContentBlock(
            block_id="ch01_p001",
            chapter_index=0,
            page_number=1,
            type="paragraph",
            text="Bad bbox",
            bbox=(0.8, 0.2, 0.3, 0.5),
        )

    with pytest.raises(ValidationError):
        ContentBlock(
            block_id="bad-id",
            chapter_index=0,
            page_number=1,
            type="paragraph",
            text="Bad id",
        )

    with pytest.raises(ValidationError):
        DocumentRecord(
            id="doc_1",
            title="Test",
            source_type="pdf",
            status="ready",
            cover_color="#1D4D4F",
            unexpected="boom",  # type: ignore[call-arg]
        )


def test_pdf_multicolumn_reading_order_header_strip_and_hyphen_reflow(tmp_path: Path) -> None:
    pdf_path = tmp_path / "two_col.pdf"
    _build_two_column_pdf(pdf_path)

    pipeline = DocumentIngestionPipeline(tmp_path / "storage", ocr_adapter=StubIndicOCRAdapter())
    result = pipeline.ingest("doc_pdf_test", "pdf", source_path=pdf_path)

    assert result.total_pages == 2
    assert result.detected_language == "en"
    assert result.title == "Multilingual Layout Reflow Study"

    all_text = "\n".join(b.text for b in result.blocks)
    # Repeating running headers/footers and standalone page numbers removed
    assert "Akshara Journal of Reading" not in all_text
    assert "Copyright 2026 Editorial Press" not in all_text
    assert not any(b.text.strip() in {"1", "2"} for b in result.blocks)

    # Reading order: full-width title -> left column -> right column -> page 2
    idx_title = next(i for i, b in enumerate(result.blocks) if "Multilingual Layout Reflow Study" in b.text)
    idx_left1 = next(i for i, b in enumerate(result.blocks) if "LEFT_FIRST" in b.text)
    idx_left2 = next(i for i, b in enumerate(result.blocks) if "LEFT_SECOND" in b.text)
    idx_right1 = next(i for i, b in enumerate(result.blocks) if "RIGHT_FIRST" in b.text)
    idx_page2 = next(i for i, b in enumerate(result.blocks) if "PAGE_TWO" in b.text)
    assert idx_title < idx_left1 < idx_left2 < idx_right1 < idx_page2

    # Hyphen de-wrapping & compound hyphen preservation
    assert "information flow" in result.blocks[idx_left1].text
    assert "dewrapping" in result.blocks[idx_left2].text
    assert "Self-Attention" in result.blocks[idx_left2].text

    # Citations extracted & equation/footnote classified
    assert result.blocks[idx_left1].citation_refs == ["1", "3"]
    assert any(b.type == "equation" and "E = mc^2" in b.text for b in result.blocks)
    assert any(b.type == "footnote" for b in result.blocks)

    # Deterministic sequential IDs and 100% strict schema re-validation
    assert result.blocks[0].block_id == "ch01_p001"
    assert result.blocks[1].block_id == "ch01_p002"
    for blk in result.blocks:
        validated = ContentBlock.model_validate(blk.model_dump())
        assert validated.bbox is not None


def test_scanned_pdf_triggers_multilingual_ocr_fallback(tmp_path: Path) -> None:
    scan_pdf = tmp_path / "scan.pdf"
    _build_scanned_pdf(scan_pdf)

    stub_ocr = StubIndicOCRAdapter()
    pipeline = DocumentIngestionPipeline(tmp_path / "storage", ocr_adapter=stub_ocr)
    result = pipeline.ingest("doc_scan_pdf", "pdf", source_path=scan_pdf, language_hint="hi")

    assert stub_ocr.calls == 1
    assert result.total_pages == 1
    assert result.detected_language == "hi"
    assert result.blocks[0].type == "heading"
    assert "अध्याय" in result.blocks[0].text
    assert all(ContentBlock.model_validate(b.model_dump()) for b in result.blocks)


def test_epub_preserves_chapters_and_validates_all_blocks(tmp_path: Path) -> None:
    epub_path = tmp_path / "sample.epub"
    _build_sample_epub(epub_path)

    pipeline = DocumentIngestionPipeline(tmp_path / "storage", ocr_adapter=StubIndicOCRAdapter())
    result = pipeline.ingest("doc_epub_test", "epub", source_path=epub_path)

    assert result.title == "Sanskrit Poetics Sample"
    assert result.author == "Kalidasa"
    assert result.total_pages == 2

    ch0 = [b for b in result.blocks if b.chapter_index == 0]
    ch1 = [b for b in result.blocks if b.chapter_index == 1]
    assert len(ch0) == 5
    assert len(ch1) == 3

    assert ch0[0].block_id == "ch01_p001"
    assert ch0[0].type == "heading"
    assert "traditions reveals enduring clarity" in ch0[1].text
    assert ch0[1].citation_refs == ["2"]
    assert ch0[2].type == "quote"
    assert ch0[3].type == "table"
    assert "| Script | Line Height |" in ch0[3].text
    assert ch0[4].type == "footnote"

    assert ch1[0].block_id == "ch02_p001"
    assert ch1[2].type == "equation"
    assert "a^2 + b^2 = c^2" in ch1[2].text

    for blk in result.blocks:
        ContentBlock.model_validate(blk.model_dump())


def test_rest_endpoints_end_to_end_pdf_epub_and_page_peek(tmp_path: Path) -> None:
    pdf_path = tmp_path / "paper.pdf"
    _build_two_column_pdf(pdf_path)
    epub_path = tmp_path / "book.epub"
    _build_sample_epub(epub_path)

    settings = Settings(storage_dir=tmp_path / "api_data")
    app = create_app(settings=settings, ocr_adapter=StubIndicOCRAdapter())
    client = TestClient(app)

    # Upload PDF
    with pdf_path.open("rb") as f:
        upload_resp = client.post(
            "/v1/documents/upload",
            files={"file": ("paper.pdf", f, "application/pdf")},
        )
    assert upload_resp.status_code == 202
    uploaded = UploadDocumentResponse.model_validate(upload_resp.json())
    doc_id = uploaded.document_id

    # Status reaches ready after background task runs
    status_resp = client.get(f"/v1/documents/{doc_id}/status")
    assert status_resp.status_code == 200
    st = DocumentStatusResponse.model_validate(status_resp.json())
    assert st.status == "ready"
    assert st.stage == "ready"
    assert st.progress_percent == 100
    assert st.total_pages == 2
    assert st.total_blocks >= 5

    # Paginated blocks
    blocks_p1 = client.get(f"/v1/documents/{doc_id}/blocks?chapter=0&page=1&page_size=2")
    assert blocks_p1.status_code == 200
    page1 = BlocksPageResponse.model_validate(blocks_p1.json())
    assert len(page1.items) == 2
    assert page1.has_next is True
    assert page1.items[0].block_id == "ch01_p001"

    # Original page preview metadata + WebP bytes
    preview_resp = client.get(f"/v1/documents/{doc_id}/page/1")
    assert preview_resp.status_code == 200
    preview = PagePreviewResponse.model_validate(preview_resp.json())
    assert preview.width > 0 and preview.height > 0
    assert len(preview.blocks) >= 3

    img_resp = client.get(preview.image_url)
    assert img_resp.status_code == 200
    assert img_resp.headers["content-type"] == "image/webp"
    assert img_resp.content[:4] == b"RIFF" and img_resp.content[8:12] == b"WEBP"

    # On-demand page 2 rendering
    p2_resp = client.get(f"/v1/documents/{doc_id}/page/2")
    assert p2_resp.status_code == 200
    PagePreviewResponse.model_validate(p2_resp.json())

    # Upload EPUB and query chapter 1
    with epub_path.open("rb") as f:
        epub_upload = client.post(
            "/v1/documents/upload",
            files={"file": ("book.epub", f, "application/epub+zip")},
        )
    assert epub_upload.status_code == 202
    epub_id = UploadDocumentResponse.model_validate(epub_upload.json()).document_id
    ch1_resp = client.get(f"/v1/documents/{epub_id}/blocks?chapter=1")
    assert ch1_resp.status_code == 200
    ch1_page = BlocksPageResponse.model_validate(ch1_resp.json())
    assert len(ch1_page.items) == 3
    source = ch1_page.items[-1]
    response = client.get(f"/v1/documents/{epub_id}/blocks/{source.block_id}")
    assert response.status_code == 200
    assert ContentBlock.model_validate(response.json()) == source
    assert client.get(f"/v1/documents/missing/blocks/{source.block_id}").status_code == 404
    assert client.get(f"/v1/documents/{epub_id}/blocks/ch99_p999").status_code == 404

    search = f"/v1/documents/{epub_id}/search"
    hits = client.post(search, json={"query": source.text.upper()})
    assert hits.status_code == 200
    assert source.block_id in [b["block_id"] for b in hits.json()]
    assert client.post(search, json={"query": "%_"}).json() == []
    assert client.post(search + "?offset=500", json={"query": source.text}).json() == []
    assert client.post(search, json={"query": "x"*257}).status_code == 422
    assert client.post("/v1/documents/missing/search", json={"query": "x"}).status_code == 404

    # Library list includes both docs
    list_resp = client.get("/v1/documents")
    assert list_resp.status_code == 200
    listing = DocumentListResponse.model_validate(list_resp.json())
    assert listing.total == 2
    assert {item.id for item in listing.items} == {doc_id, epub_id}

    # Translate block endpoint (offline fallback glossary + validation)
    tr_resp = client.post(
        f"/v1/documents/{doc_id}/translate-block",
        json={"block_id": "ch01_p001", "selection": "clarity", "target_language": "hi"},
    )
    assert tr_resp.status_code == 200
    tr = TranslateBlockResponse.model_validate(tr_resp.json())
    assert tr.translated_text == "स्पष्टता"
    assert tr.provider == "offline-fallback"
    assert (
        client.post(
            "/v1/documents/missing/translate-block",
            json={"block_id": "ch01_p001", "target_language": "hi"},
        ).status_code
        == 404
    )

    # Invalid uploads and missing doc return 400 / 404
    bad_upload = client.post("/v1/documents/upload", files={"file": ("notes.exe", b"nope", "application/octet-stream")})
    assert bad_upload.status_code == 400
    assert client.post("/v1/documents/upload").status_code == 400
    assert client.get("/v1/documents/missing/status").status_code == 404
    assert client.get(f"/v1/documents/{doc_id}/page/99").status_code == 404


def test_legacy_text_detection_and_ordered_ocr_batches():
    from providers.base import OCRPageBlock
    from services.ingest import broken_text_layer
    from services.ocr import ProviderVisionOCRAdapter

    assert broken_text_layer("u≤\\ø±+&É+ " * 10)
    assert not broken_text_layer("వాల్మీకి రామాయణ కథను సంక్షిప్తంగా వివరించారు.")
    assert not broken_text_layer("A résumé of café costs ≥ 10 and x+y = 9.")

    class Vision:
        provider_name = "test"

        async def parse_document(self, data, *args):
            with pymupdf.open(stream=data, filetype="pdf") as pages:
                assert len(pages) <= 8
                assert all(page.get_images() and not page.get_text() for page in pages)
                return {i+1: [OCRPageBlock(text="ఉపవాచకం")] for i in range(len(pages))}

    with pymupdf.open() as doc:
        for _ in range(10):
            doc.new_page(width=100, height=100)
        progress = []
        pages = ProviderVisionOCRAdapter(Vision(), is_live=True).parse_rendered_pages(
            doc, [0, *range(2, 10)], "te", progress.append
        )
    assert progress == [8, 9]
    assert 1 not in pages
    assert pages[9][0].page_number == 10
