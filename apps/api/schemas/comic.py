from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

ComicStyle = Literal["editorial_ink", "webtoon", "whiteboard"]
ComicGenerationStatus = Literal[
    "queued",
    "planning_script",
    "rendering_panels",
    "ready",
    "failed",
]


class StrictComicModel(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=False)


class ComicDialogueLine(StrictComicModel):
    speaker: str = Field(min_length=1, max_length=80)
    line: str = Field(min_length=1, max_length=400)


class ContinuityAnchor(StrictComicModel):
    name: str = Field(min_length=1, max_length=80)
    role: str = Field(min_length=1, max_length=120)
    visual_description: str = Field(min_length=1, max_length=400)
    palette_hex: str = Field(pattern=r"^#[0-9A-Fa-f]{6}$")


class ContinuityBible(StrictComicModel):
    setting_style: str = Field(min_length=1, max_length=300)
    color_palette: list[str] = Field(min_length=1, max_length=8)
    entities: list[ContinuityAnchor] = Field(min_length=1)
    summary: str = Field(min_length=1, max_length=600)


class ComicPanel(StrictComicModel):
    panel_id: str = Field(min_length=1, max_length=64)
    source_block_ids: list[str] = Field(min_length=1)
    scene_prompt: str = Field(min_length=1, max_length=1200)
    significance: str = Field(default="", max_length=500)
    caption: str = Field(min_length=1, max_length=500)
    dialogue: list[ComicDialogueLine] = Field(default_factory=list)
    is_twist_or_key_insight: bool = False
    image_url: str = Field(min_length=1)
    diagram_steps: list[str] = Field(default_factory=list, max_length=5)
    figure_page: int | None = None
    aspect_ratio: float | None = Field(default=None, gt=0)


class ComicChapter(StrictComicModel):
    document_id: str = Field(min_length=1)
    chapter_index: int = Field(ge=0)
    style: ComicStyle
    target_language: str = Field(min_length=2, max_length=16)
    continuity_bible: ContinuityBible
    panels: list[ComicPanel] = Field(min_length=1)
    fallback_used: bool = False


class GenerateComicRequest(StrictComicModel):
    style: ComicStyle = "editorial_ink"
    target_language: str = Field(default="en", min_length=2, max_length=16)
    max_panels: int | None = Field(default=None, ge=1, le=24)


class ComicJobResponse(StrictComicModel):
    document_id: str = Field(min_length=1)
    chapter_index: int = Field(ge=0)
    status: ComicGenerationStatus
    style: ComicStyle
    target_language: str = Field(min_length=2, max_length=16)
    total_panels: int = Field(ge=0)
    rendered_panels: int = Field(ge=0)
    progress_percent: int = Field(ge=0, le=100)
    comic: ComicChapter | None = None
    error: str | None = None
    updated_at: datetime
