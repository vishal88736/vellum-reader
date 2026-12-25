from __future__ import annotations

import io
import json
import os
import time
import zipfile
from dataclasses import dataclass, field
from typing import Protocol, runtime_checkable

import httpx

from schemas.document import BBox, ContentBlockType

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


class SarvamVisionOCRAdapter:
    """Multilingual Indic + English OCR adapter backed by Sarvam Vision (/doc-ai/v1/job/parse)."""

    provider_name = "sarvam-vision"

    def __init__(
        self,
        api_key: str,
        *,
        base_url: str = SARVAM_DOC_AI_BASE,
        poll_interval_seconds: float = 2.0,
        max_wait_seconds: float = 120.0,
    ) -> None:
        self._api_key = api_key
        self._base_url = base_url.rstrip("/")
        self._poll_interval = poll_interval_seconds
        self._max_wait = max_wait_seconds

    def _to_bcp47(self, language_hint: str | None) -> str:
        if not language_hint:
            return "en-IN"
        if "-" in language_hint:
            return language_hint
        return INDIC_BCP47_MAP.get(language_hint.lower(), "en-IN")

    def extract_blocks(
        self,
        image_bytes: bytes,
        page_number: int,
        language_hint: str | None = None,
        mime_type: str = "image/png",
    ) -> list[RawLayoutBlock]:
        headers = {"api-subscription-key": self._api_key}
        ext = "png" if "png" in mime_type else "jpg"
        files = [("file", (f"page_{page_number}.{ext}", image_bytes, mime_type))]
        data = {
            "language": self._to_bcp47(language_hint),
            "output_format": "json",
        }

        with httpx.Client(timeout=30.0) as client:
            start_resp = client.post(
                f"{self._base_url}/doc-ai/v1/job/parse",
                headers=headers,
                files=files,
                data=data,
            )
            start_resp.raise_for_status()
            job_id = start_resp.json()["job_id"]

            terminal = {"completed", "partially_completed", "failed", "rejected"}
            deadline = time.monotonic() + self._max_wait
            status = "queued"
            while time.monotonic() < deadline:
                st_resp = client.get(
                    f"{self._base_url}/doc-ai/v1/job/{job_id}/status",
                    headers=headers,
                )
                st_resp.raise_for_status()
                status = str(st_resp.json().get("status", "")).lower()
                if status in terminal:
                    break
                time.sleep(self._poll_interval)

            if status not in {"completed", "partially_completed"}:
                raise RuntimeError(f"Sarvam Vision parse job {job_id} ended with status={status}")

            dl_resp = client.get(
                f"{self._base_url}/doc-ai/v1/job/{job_id}/download-url",
                headers=headers,
            )
            dl_resp.raise_for_status()
            download_url = dl_resp.json()["url"]

            archive_resp = client.get(download_url)
            archive_resp.raise_for_status()

        return self._parse_result_zip(archive_resp.content, page_number=page_number)

    def _parse_result_zip(self, zip_bytes: bytes, page_number: int) -> list[RawLayoutBlock]:
        blocks: list[RawLayoutBlock] = []
        with zipfile.ZipFile(io.BytesIO(zip_bytes)) as zf:
            for name in sorted(zf.namelist()):
                if not name.endswith(".json"):
                    continue
                payload = json.loads(zf.read(name).decode("utf-8"))
                raw_items = payload.get("blocks") or payload.get("elements") or []
                for item in raw_items:
                    text = str(item.get("text") or "").strip()
                    if not text:
                        continue
                    raw_bbox = item.get("bbox")
                    bbox: BBox | None = None
                    if isinstance(raw_bbox, (list, tuple)) and len(raw_bbox) == 4:
                        coords = [max(0.0, min(1.0, float(v))) for v in raw_bbox]
                        if coords[0] <= coords[2] and coords[1] <= coords[3]:
                            bbox = (coords[0], coords[1], coords[2], coords[3])
                    kind = str(item.get("type") or "paragraph").lower()
                    block_type: ContentBlockType = (
                        kind
                        if kind in {"heading", "paragraph", "equation", "table", "figure", "quote", "footnote"}
                        else "paragraph"
                    )
                    blocks.append(
                        RawLayoutBlock(
                            page_number=page_number,
                            chapter_index=0,
                            type=block_type,
                            text=text,
                            bbox=bbox,
                            is_from_ocr=True,
                        )
                    )
        return blocks


def get_ocr_adapter(api_key: str | None = None) -> OCRAdapter:
    """Return Sarvam Vision adapter when SARVAM_API_KEY is available, else offline fallback."""
    resolved_key = api_key if api_key is not None else os.environ.get("SARVAM_API_KEY")
    if resolved_key:
        return SarvamVisionOCRAdapter(api_key=resolved_key)
    return FallbackOCRAdapter()
