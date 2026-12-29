from __future__ import annotations

import asyncio
import concurrent.futures
import io
import logging
from dataclasses import dataclass, field
from typing import Protocol, runtime_checkable

from providers.base import OCRPageBlock, VisionOCRProvider
from providers.sarvam import SarvamProvider
from schemas.document import BBox, ContentBlockType

logger = logging.getLogger(__name__)

SARVAM_DOC_AI_BASE = "https://api.sarvam.ai"

# Map compact ISO codes used internally to BCP-47 locales accepted by Sarvam Vision (`language`).
INDIC_BCP47_MAP: dict[str, str] = {
    "en": "en-IN",
    "hi": "hi-IN",
    "sa": "hi-IN",  # Devanagari fallback
    "mr": "mr-IN",
    "ta": "ta-IN",
    "te": "te-IN",
    "kn": "kn-IN",
    "ml": "ml-IN",
    "bn": "bn-IN",
    "gu": "gu-IN",
    "pa": "pa-IN",
    "or": "od-IN",
    "ur": "ur-IN",
}

_VALID_BLOCK_TYPES: frozenset[str] = frozenset(
    {"heading", "paragraph", "equation", "table", "figure", "quote", "footnote"}
)


def _run_async(coro):
    try:
        asyncio.get_running_loop()
    except RuntimeError:
        return asyncio.run(coro)
    with concurrent.futures.ThreadPoolExecutor(max_workers=1) as pool:
        return pool.submit(asyncio.run, coro).result()


@dataclass(slots=True)
class RawLayoutBlock:
    """Intermediate layout block produced by PDF, EPUB, URL, or OCR extractors."""

    page_number: int
    chapter_index: int
    type: ContentBlockType
    text: str
    bbox: BBox | None = None
    figure_url: str | None = None
    citation_refs: list[str] = field(default_factory=list)
    font_size: float = 11.0
    is_bold: bool = False
    is_italic: bool = False
    is_table: bool = False
    is_from_ocr: bool = False


@runtime_checkable
class OCRAdapter(Protocol):
    """Pluggable multilingual OCR interface supporting Indic and global scripts."""

    provider_name: str

    def extract_blocks(
        self,
        image_bytes: bytes,
        page_number: int,
        language_hint: str | None = None,
        mime_type: str = "image/png",
    ) -> list[RawLayoutBlock]:
        """Run layout-aware OCR on a single rasterized page image."""
        ...


class FallbackOCRAdapter:
    """Offline OCR fallback.

    Uses local Tesseract if installed and available; otherwise returns a single
    informational placeholder block so scanned documents remain ingestible without
    external API credentials.
    """

    provider_name = "fallback"

    def extract_blocks(
        self,
        image_bytes: bytes,
        page_number: int,
        language_hint: str | None = None,
        mime_type: str = "image/png",
    ) -> list[RawLayoutBlock]:
        _ = mime_type
        try:
            import pytesseract  # type: ignore[import-not-found]
            from PIL import Image

            with Image.open(io.BytesIO(image_bytes)) as img:
                lang = "hin+eng" if language_hint in {"hi", "sa", "mr", "hi-IN"} else "eng"
                text = str(pytesseract.image_to_string(img, lang=lang)).strip()
            if text:
                return [
                    RawLayoutBlock(
                        page_number=page_number,
                        chapter_index=0,
                        type="paragraph",
                        text=text,
                        bbox=(0.05, 0.05, 0.95, 0.95),
                        is_from_ocr=True,
                    )
                ]
        except Exception:
            pass

        lang_label = language_hint or "multilingual Indic/global"
        return [
            RawLayoutBlock(
                page_number=page_number,
                chapter_index=0,
                type="paragraph",
                text=(
                    f"[OCR pending on page {page_number}: configure SARVAM_API_KEY "
                    f"(Sarvam Vision) or local Tesseract for {lang_label} text extraction.]"
                ),
                bbox=(0.08, 0.08, 0.92, 0.22),
                is_from_ocr=True,
            )
        ]


def _ocr_blocks_to_raw(items: list[OCRPageBlock], page_number: int) -> list[RawLayoutBlock]:
    blocks: list[RawLayoutBlock] = []
    for item in items:
        text = item.text.strip()
        if not text:
            continue
        kind = item.type.lower()
        block_type: ContentBlockType = kind if kind in _VALID_BLOCK_TYPES else "paragraph"  # type: ignore[assignment]
        blocks.append(
            RawLayoutBlock(
                page_number=page_number,
                chapter_index=0,
                type=block_type,
                text=text,
                bbox=item.bbox,
                is_from_ocr=True,
            )
        )
    return blocks


class ProviderVisionOCRAdapter:
    """Bridges an async `providers.base.VisionOCRProvider` into the sync ingestion pipeline."""

    def __init__(
        self,
        provider: VisionOCRProvider,
        *,
        is_live: bool = False,
        fallback: OCRAdapter | None = None,
    ) -> None:
        self._provider = provider
        self._is_live = is_live
        self._fallback = fallback or FallbackOCRAdapter()
        self.provider_name = provider.provider_name

    def parse_rendered_pages(self, document, indices, language_hint, progress):
        """Discard unusable font maps, preserve original numbering and provider reading order."""
        import pymupdf
        if not self._is_live or not hasattr(self._provider, "parse_document"):
            return {}
        output = {}
        for offset in range(0, len(indices), 8):
            batch = indices[offset:offset + 8]
            with pymupdf.open() as raster:
                for idx in batch:
                    page = document[idx]
                    rect = page.rect
                    scale = min(175 / 72, 2600 / max(rect.width, rect.height))
                    pix = page.get_pixmap(matrix=pymupdf.Matrix(scale, scale), alpha=False)
                    image_page = raster.new_page(width=rect.width, height=rect.height)
                    image_page.insert_image(image_page.rect, stream=pix.tobytes("jpeg", jpg_quality=92))
                parsed = _run_async(self._provider.parse_document(
                    raster.tobytes(), "pages.pdf", "application/pdf", language_hint
                ))
            for number, idx in enumerate(batch, 1):
                if number not in parsed:
                    raise RuntimeError(f"OCR did not return page {idx + 1}. Retry processing.")
                output[idx] = _ocr_blocks_to_raw(parsed[number], idx + 1)
            progress(offset + len(batch))
        return output

    def extract_blocks(
        self,
        image_bytes: bytes,
        page_number: int,
        language_hint: str | None = None,
        mime_type: str = "image/png",
    ) -> list[RawLayoutBlock]:
        _ = mime_type
        try:
            items = _run_async(
                self._provider.extract_page_blocks(image_bytes, hint_language=language_hint)
            )
            converted = _ocr_blocks_to_raw(items, page_number=page_number)
            if converted:
                return converted
        except Exception as exc:
            if self._is_live:
                logger.warning("OCR failed on page %d (%s)", page_number, type(exc).__name__)
        if self._is_live:
            raise RuntimeError(f"OCR failed to recover text on page {page_number}. Retry processing.")
        return self._fallback.extract_blocks(
            image_bytes,
            page_number=page_number,
            language_hint=language_hint,
            mime_type=mime_type,
        )


class SarvamVisionOCRAdapter(ProviderVisionOCRAdapter):
    """Thin delegate wrapping `providers.sarvam.SarvamProvider` (no duplicate HTTP logic)."""

    provider_name = "sarvam-vision"

    def __init__(
        self,
        api_key: str,
        *,
        base_url: str = SARVAM_DOC_AI_BASE,
        poll_interval_seconds: float = 2.0,
        max_wait_seconds: float = 120.0,
    ) -> None:
        super().__init__(
            SarvamProvider(
                api_key=api_key,
                base_url=base_url,
                poll_interval_seconds=poll_interval_seconds,
                max_wait_seconds=max_wait_seconds,
            ),
            is_live=True,
        )
        self.provider_name = "sarvam-vision"


def get_ocr_adapter(
    api_key: str | None = None,
    *,
    ocr_provider: VisionOCRProvider | None = None,
    is_live: bool = False,
) -> OCRAdapter:
    """Wrap a unified `VisionOCRProvider` when supplied, else pick Sarvam Vision or fallback."""
    if ocr_provider is not None:
        if ocr_provider.provider_name == "mock-ocr":
            return FallbackOCRAdapter()
        return ProviderVisionOCRAdapter(ocr_provider, is_live=is_live)
    if api_key:
        return SarvamVisionOCRAdapter(api_key=api_key)
    return FallbackOCRAdapter()
