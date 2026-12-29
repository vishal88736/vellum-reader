from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

AudioMode = Literal["verbatim", "podcast"]
AudioJobStatus = Literal["queued", "generating", "ready", "failed"]


class StrictVoiceModel(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=False)


class AudioAlignmentEntry(StrictVoiceModel):
    block_id: str = Field(min_length=1)
    sentence_index: int = Field(ge=0)
    text: str = Field(min_length=1)
    speaker: str = Field(default="Narrator", min_length=1, max_length=64)
    start_ms: int = Field(ge=0)
    end_ms: int = Field(ge=0)


class GenerateAudioRequest(StrictVoiceModel):
    mode: AudioMode = "verbatim"
    language: str = Field(default="en", min_length=2, max_length=16)
    code_mix: bool = False


class ChapterAudioResponse(StrictVoiceModel):
    document_id: str = Field(min_length=1)
    chapter_index: int = Field(ge=0)
    mode: AudioMode
    language: str = Field(min_length=2, max_length=16)
    code_mix: bool = False
    audio_url: str = Field(min_length=1)
    duration_ms: int = Field(ge=0)
    provider: str = Field(min_length=1)
    fallback_used: bool = False
    alignment: list[AudioAlignmentEntry] = Field(min_length=1)
    updated_at: datetime


class ChapterAudioJobResponse(StrictVoiceModel):
    document_id: str = Field(min_length=1)
    chapter_index: int = Field(ge=0)
    mode: AudioMode
    language: str = Field(min_length=2, max_length=16)
    code_mix: bool = False
    status: AudioJobStatus
    progress: int = Field(ge=0, le=100)
    error: str | None = None
    track: ChapterAudioResponse | None = None
    updated_at: datetime


class AskAkshuRequest(StrictVoiceModel):
    question: str = Field(min_length=1, max_length=1200)
    active_block_id: str | None = None
    language: str = Field(default="en", min_length=2, max_length=16)
    code_mix: bool = False


class AnswerSource(StrictVoiceModel):
    block_id: str
    page_number: int | None
    text: str


class AskAkshuResponse(StrictVoiceModel):
    document_id: str = Field(min_length=1)
    active_block_id: str | None = None
    question: str = Field(min_length=1)
    answer_text: str = Field(min_length=1)
    sources: list[AnswerSource] = Field(default_factory=list)
    cited_block_ids: list[str] = Field(default_factory=list)
    audio_url: str
    duration_ms: int = Field(ge=0)
    provider: str = Field(min_length=1)
    fallback_used: bool = False


class TranscribeAudioResponse(StrictVoiceModel):
    transcript: str
    language_code: str = Field(min_length=2, max_length=16)
    provider: str = Field(min_length=1)
    fallback_used: bool = False
