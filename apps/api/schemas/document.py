from __future__ import annotations

from datetime import datetime, timezone
from typing import Annotated, Literal

from pydantic import AfterValidator, BaseModel, ConfigDict, Field

SourceType = Literal["pdf", "epub", "url", "scan"]
DocumentStatus = Literal["queued", "parsing", "ready", "failed"]
ProcessingStage = Literal[
    "queued",
    "parsing_layout",
    "cleaning_blocks",
    "rendering_previews",
    "ready",
    "failed",
]
ContentBlockType = Literal[
    "heading",
    "paragraph",
    "equation",
    "table",
    "figure",
    "quote",
    "footnote",
]

EDITORIAL_COVER_COLORS: tuple[str, ...] = (
    "#1D4D4F",  # teal
    "#143739",  # tealDark
    "#C85A32",  # terracotta
    "#E8B655",  # gold
    "#6B665E",  # mutedInk
)


def _validate_normalized_bbox(
    value: tuple[float, float, float, float],
) -> tuple[float, float, float, float]:
    x0, y0, x1, y1 = value
    for coord in (x0, y0, x1, y1):
        if not (0.0 <= coord <= 1.0):
            raise ValueError(f"Bounding box coordinate {coord} must be within [0.0, 1.0].")
    if x0 > x1 or y0 > y1:
        raise ValueError(f"Invalid bounding box ordering: {value} (expected x0<=x1 and y0<=y1).")
    return (round(x0, 5), round(y0, 5), round(x1, 5), round(y1, 5))


BBox = Annotated[tuple[float, float, float, float], AfterValidator(_validate_normalized_bbox)]


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=False)


class DocumentRecord(StrictModel):
    id: str = Field(min_length=1, max_length=128)
    title: str = Field(min_length=1, max_length=512)
    author: str = Field(default="Unknown", max_length=256)
    source_type: SourceType
    detected_language: str = Field(default="und", min_length=2, max_length=32)
    total_pages: int = Field(default=0, ge=0)
    status: DocumentStatus
    cover_color: str = Field(pattern=r"^#[0-9A-Fa-f]{6}$")
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class DocumentSummary(DocumentRecord):
    stage: ProcessingStage = "queued"
    progress: float = Field(default=0.0, ge=0.0, le=1.0)
    current_chapter: int = Field(default=0, ge=0)
    current_page: int = Field(default=0, ge=0)
    total_chapters: int = Field(default=0, ge=0)
    total_blocks: int = Field(default=0, ge=0)


class ContentBlock(StrictModel):
    block_id: str = Field(pattern=r"^ch\d{2,}_p\d{3,}$")
    chapter_index: int = Field(ge=0)
    page_number: int = Field(ge=1)
    type: ContentBlockType
    text: str
    bbox: BBox | None = None
    figure_url: str | None = None
    citation_refs: list[str] = Field(default_factory=list)


class UploadDocumentResponse(StrictModel):
    document_id: str = Field(min_length=1)
    status: DocumentStatus
    stage: ProcessingStage
    document: DocumentRecord


class DocumentListResponse(StrictModel):
    items: list[DocumentSummary]
    total: int = Field(ge=0)


class DocumentStatusResponse(StrictModel):
    document_id: str = Field(min_length=1)
    status: DocumentStatus
    stage: ProcessingStage
    progress_percent: int = Field(ge=0, le=100)
    total_pages: int = Field(ge=0)
    total_chapters: int = Field(ge=0)
    total_blocks: int = Field(ge=0)
    detected_language: str | None = None
    error: str | None = None
    updated_at: datetime


class BlocksPageResponse(StrictModel):
    document_id: str = Field(min_length=1)
    chapter: int = Field(ge=0)
    page: int = Field(ge=1)
    page_size: int = Field(ge=1, le=200)
    total_blocks: int = Field(ge=0)
    total_pages: int = Field(ge=1)
    has_next: bool
    items: list[ContentBlock]


class PagePreviewBlock(StrictModel):
    block_id: str = Field(pattern=r"^ch\d{2,}_p\d{3,}$")
    type: ContentBlockType
    bbox: BBox
    text_preview: str


class PagePreviewResponse(StrictModel):
    document_id: str = Field(min_length=1)
    page_number: int = Field(ge=1)
    image_url: str
    width: int = Field(gt=0)
    height: int = Field(gt=0)
    blocks: list[PagePreviewBlock]


class TranslateBlockRequest(StrictModel):
    block_id: str = Field(pattern=r"^ch\d{2,}_p\d{3,}$")
    text: str | None = Field(default=None, max_length=4000)
    selection: str | None = Field(default=None, max_length=500)
    target_language: str = Field(default="hi", min_length=2, max_length=16)
    source_language: str | None = Field(default=None, min_length=2, max_length=16)


class TranslateBlockResponse(StrictModel):
    document_id: str = Field(min_length=1)
    block_id: str = Field(pattern=r"^ch\d{2,}_p\d{3,}$")
    source_text: str
    translated_text: str
    source_language: str
    target_language: str
    provider: Literal["sarvam-translate", "offline-fallback"]
    fallback_used: bool = False
    note: str | None = None


class FormulaSymbol(StrictModel):
    symbol: str = Field(min_length=1, max_length=64)
    meaning: str = Field(min_length=1, max_length=400)
    source: Literal["context", "glossary", "llm"] = "context"


class DecodeFormulaResponse(StrictModel):
    document_id: str = Field(min_length=1)
    block_id: str = Field(pattern=r"^ch\d{2,}_p\d{3,}$")
    equation: str = Field(min_length=1)
    summary: str = Field(min_length=1)
    symbols: list[FormulaSymbol] = Field(min_length=1)
    provider: str = Field(min_length=1)
    fallback_used: bool = False


class SimulateBlockRequest(StrictModel):
    language: str = Field(default="en", min_length=2, max_length=16)


class SimulateBlockResponse(StrictModel):
    document_id: str = Field(min_length=1)
    block_id: str = Field(pattern=r"^ch\d{2,}_p\d{3,}$")
    language: str = Field(min_length=2, max_length=16)
    bcp47: str = Field(min_length=4, max_length=16)
    rtl: bool = False
    should_simulate: bool = True
    prism_probability: float | None = None
    title: str = Field(min_length=1)
    html: str = Field(min_length=1)
    provider: str = Field(min_length=1)
    cached: bool = False
    fallback_used: bool = False
    latency_ms: int = Field(ge=0)
    note: str | None = None
