from __future__ import annotations

from typing import Any, AsyncIterator, Protocol, TypeVar, runtime_checkable

from pydantic import BaseModel, ConfigDict, Field

SchemaT = TypeVar("SchemaT", bound=BaseModel)


class AlignmentSpan(BaseModel):
    model_config = ConfigDict(extra="forbid")

    sentence_index: int = Field(ge=0)
    text: str
    start_ms: int = Field(ge=0)
    end_ms: int = Field(ge=0)


class OCRPageBlock(BaseModel):
    model_config = ConfigDict(extra="forbid")

    type: str = "paragraph"
    text: str
    bbox: tuple[float, float, float, float] | None = None
    confidence: float = Field(default=1.0, ge=0.0, le=1.0)


@runtime_checkable
class LLMProvider(Protocol):
    provider_name: str

    async def generate_json(
        self,
        prompt: str,
        schema: type[SchemaT],
        system_prompt: str = "",
    ) -> SchemaT:
        """Generate structured JSON strictly validated against a Pydantic v2 schema."""
        ...

    def stream_text(
        self,
        prompt: str,
        context: str = "",
    ) -> AsyncIterator[str]:
        """Stream grounded text response chunks."""
        ...


@runtime_checkable
class VisionOCRProvider(Protocol):
    provider_name: str

    async def extract_page_blocks(
        self,
        image_bytes: bytes,
        hint_language: str | None = None,
    ) -> list[OCRPageBlock]:
        """Extract ordered text/layout blocks from a rasterized document page."""
        ...


@runtime_checkable
class ImageProvider(Protocol):
    provider_name: str

    async def generate_panel(
        self,
        scene_prompt: str,
        style_preset: str,
        continuity_seed: str,
        aspect_ratio: str = "4:3",
    ) -> bytes:
        """Render a strictly text-free comic panel image as WebP bytes."""
        ...


@runtime_checkable
class TTSProvider(Protocol):
    provider_name: str

    async def synthesize_sentences(
        self,
        sentences: list[str],
        language: str,
        voice_id: str | None = None,
    ) -> tuple[bytes, list[AlignmentSpan]]:
        """Synthesize sentence chunks into WAV audio bytes and monotonic alignment spans."""
        ...


@runtime_checkable
class STTProvider(Protocol):
    provider_name: str

    async def transcribe(
        self,
        audio_bytes: bytes,
        language_hint: str | None = None,
    ) -> str:
        """Transcribe short audio clip into Unicode text."""
        ...


@runtime_checkable
class EmbeddingProvider(Protocol):
    provider_name: str

    async def embed_texts(self, texts: list[str]) -> list[list[float]]:
        """Embed a batch of strings into normalized dense float vectors."""
        ...


def art_direction(style: str) -> str:
    """Keep the scene planner and image providers on the same visual brief."""
    styles = {
        "editorial_ink": "hand-drawn dip-pen contours, fine cross-hatching, vivid layered watercolor washes on textured paper",
        "webtoon": "vertical hand-drawn digital ink, expressive eyes, rich cel shading and atmospheric rim light",
        "whiteboard": "clear hand-drawn field sketch, rounded marker lines, teal washes and orange highlights on white",
    }
    look = styles.get(style, styles["editorial_ink"])
    return (
        f"Single full-color comic panel with {look}. "
        "Natural anatomy, vivid expressions, depth. "
        "Keep faces, wardrobe and palette consistent. "
        "No text or speech bubbles."
    )


def enforce_no_text_constraint(scene_prompt: str) -> str:
    """Guarantee comic image generation prompts exclude text, speech bubbles, and watermarks."""
    constraint = "strictly no text, no speech bubbles, no watermarks"
    if constraint in scene_prompt.lower():
        return scene_prompt
    return f"{scene_prompt.rstrip('. ')}. Negative constraint: {constraint}."


def _unused(_: Any) -> None:
    return None
