from __future__ import annotations

import html
import io
import ipaddress
import posixpath
import re
import socket
import statistics
import unicodedata
import urllib.parse
import xml.etree.ElementTree as ET
import zipfile
from collections import Counter
from dataclasses import dataclass
from pathlib import Path
from typing import Callable
from urllib.parse import urljoin, urlparse

import pymupdf  # PyMuPDF
import httpx
from bs4 import BeautifulSoup, Tag
from PIL import Image

from schemas.document import BBox, ContentBlock, ContentBlockType, ProcessingStage, SourceType
from services.ocr import OCRAdapter, RawLayoutBlock, get_ocr_adapter

ProgressCallback = Callable[[ProcessingStage, int], None]

_HYPHEN_BREAK_LOWER_RE = re.compile(
    r"([A-Za-z\u00C0-\u024F]{2,})(?:-\u200b?|\u00ad|\u2010)\s*\n\s*([a-z\u00C0-\u024F])"
)
_HYPHEN_BREAK_UPPER_RE = re.compile(
    r"([A-Za-z\u00C0-\u024F]{2,})(?:-\u200b?|\u2010)\s*\n\s*([A-Z0-9])"
)
_DEVANAGARI_SOFT_HYPHEN_RE = re.compile(r"([\u0900-\u097F])\u00ad\s*\n\s*([\u0900-\u097F])")
_STANDALONE_PAGE_NUM_RE = re.compile(
    r"^(?:[-–—]\s*)?(?:page\s*)?(?:\d{1,5}(?:\s*/\s*\d{1,5})?|[ivxlcdm]{1,7})(?:\s*[-–—])?$",
    re.IGNORECASE,
)
_NUMERIC_CITATION_RE = re.compile(r"\[(\d{1,4}(?:\s*[,–—-]\s*\d{1,4})*)\]")
_AUTHOR_YEAR_RE = re.compile(r"\(([A-Z][A-Za-z]+(?:\s+et\s+al\.)?,?\s+\d{4}[a-z]?)\)")
_CHAPTER_HEADING_RE = re.compile(
    r"^(?:chapter\s+(?:\d+|[ivxlcdm]+)|अध्याय\s*[\d०-९]+)\b", re.IGNORECASE
)
_EQUATION_SYMBOLS = set("=∑∫∂√±≈≤≥≠∈∉∀∃→←↔⇒⇔λθαβγδμσφψωπ∞∇×÷·")
_DISPLAY_LATEX_RE = re.compile(r"(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\begin\{equation\})")
_FOOTNOTE_START_RE = re.compile(r"^(?:[*†‡§]|\[\d{1,3}\]|\d{1,2}\.\s+[A-Z]|\d{1,2}\s+[A-Z])")
_NUMBERED_HEADING_RE = re.compile(r"^(?:\d{1,2}(?:\.\d{1,2}){0,2})\s+[A-Z\u0900-\u097F]")
_WHITESPACE_RE = re.compile(r"[ \t\r\f\v]+")
_NON_DIGIT_RE = re.compile(r"\d+")


@dataclass(slots=True)
class IngestionResult:
    title: str | None
    author: str | None
    detected_language: str
    total_pages: int
    blocks: list[ContentBlock]
    source_path: str | None = None


def _clamp01(value: float) -> float:
    return max(0.0, min(1.0, value))


def _normalize_bbox(x0: float, y0: float, x1: float, y1: float, w: float, h: float) -> BBox:
    if w <= 0 or h <= 0:
        return (0.0, 0.0, 1.0, 1.0)
    nx0 = _clamp01(x0 / w)
    ny0 = _clamp01(y0 / h)
    nx1 = _clamp01(x1 / w)
    ny1 = _clamp01(y1 / h)
    if nx0 > nx1:
        nx0, nx1 = nx1, nx0
    if ny0 > ny1:
        ny0, ny1 = ny1, ny0
    return (round(nx0, 5), round(ny0, 5), round(nx1, 5), round(ny1, 5))


def _bbox_overlaps_ratio(inner: BBox, outer: BBox) -> float:
    ix0 = max(inner[0], outer[0])
    iy0 = max(inner[1], outer[1])
    ix1 = min(inner[2], outer[2])
    iy1 = min(inner[3], outer[3])
    if ix1 <= ix0 or iy1 <= iy0:
        return 0.0
    inter_area = (ix1 - ix0) * (iy1 - iy0)
    inner_area = max((inner[2] - inner[0]) * (inner[3] - inner[1]), 1e-6)
    return inter_area / inner_area


def broken_text_layer(text: str) -> bool:
    """Legacy font glyph codes can look like dense selectable Latin text."""
    chars = "".join(text.split())
    if not chars:
        return False
    invalid = sum(c == "�" or unicodedata.category(c) in {"Co", "Cc"} for c in chars)
    if invalid >= max(2, len(chars) * 0.035):
        return True
    extended = sum(0xA1 <= ord(c) <= 0xFF for c in chars)
    symbols = sum(unicodedata.category(c) in {"Sm", "Sk"} or c in "·¸¡¿" for c in chars)
    return len(chars) >= 24 and extended / len(chars) > 0.14 and symbols / len(chars) > 0.045


def clean_and_reflow_text(raw_text: str) -> str:
    """Normalize Unicode, merge broken hyphenated line wraps, and reflow soft breaks."""
    if not raw_text:
        return ""
    text = unicodedata.normalize("NFC", raw_text)
    # Remove invisible BOM / zero-width space, preserving ZWNJ (\u200c) and ZWJ (\u200d) for Indic scripts.
    text = text.replace("\ufeff", "").replace("\u200b", "").replace("\r\n", "\n").replace("\r", "\n")
    # Merge Devanagari soft-hyphen wraps.
    text = _DEVANAGARI_SOFT_HYPHEN_RE.sub(r"\1\2", text)
    # Merge broken hyphenated lowercase words: "algo-\nrithm" -> "algorithm".
    text = _HYPHEN_BREAK_LOWER_RE.sub(r"\1\2", text)
    # Preserve explicit hyphens when next token starts uppercase or digit: "Self-\nAttention" -> "Self-Attention".
    text = _HYPHEN_BREAK_UPPER_RE.sub(r"\1-\2", text)
    # Reflow remaining single line breaks into spaces while collapsing spaces.
    lines = [_WHITESPACE_RE.sub(" ", line).strip() for line in text.split("\n")]
    joined = " ".join(line for line in lines if line)
    return joined.strip()


def extract_citations(text: str) -> list[str]:
    """Extract numeric bracket citations ([1], [2, 4], [1-3]) and author-year citations."""
    refs: list[str] = []
    seen: set[str] = set()

    for match in _NUMERIC_CITATION_RE.finditer(text):
        group = match.group(1)
        for token in re.split(r"\s*,\s*", group):
            range_parts = re.split(r"\s*[–—-]\s*", token)
            if len(range_parts) == 2 and all(p.isdigit() for p in range_parts):
                start, end = int(range_parts[0]), int(range_parts[1])
                if 0 < end - start <= 25:
                    for num in range(start, end + 1):
                        key = str(num)
                        if key not in seen:
                            seen.add(key)
                            refs.append(key)
                    continue
            if token and token not in seen:
                seen.add(token)
                refs.append(token)

    for match in _AUTHOR_YEAR_RE.finditer(text):
        token = match.group(1).strip()
        if token and token not in seen:
            seen.add(token)
            refs.append(token)

    return refs


def detect_language(text: str, hint: str | None = None) -> str:
    """Fast Unicode-script language detector for Indic and global scripts."""
    if hint and len(hint.strip()) >= 2:
        cleaned_hint = hint.strip().lower().split("-")[0]
        if cleaned_hint != "und":
            return cleaned_hint

    counts: Counter[str] = Counter()
    for ch in text[:12000]:
        cp = ord(ch)
        if 0x0900 <= cp <= 0x097F:
            counts["devanagari"] += 1
        elif 0x0B80 <= cp <= 0x0BFF:
            counts["ta"] += 1
        elif 0x0C00 <= cp <= 0x0C7F:
            counts["te"] += 1
        elif 0x0C80 <= cp <= 0x0CFF:
            counts["kn"] += 1
        elif 0x0D00 <= cp <= 0x0D7F:
            counts["ml"] += 1
        elif 0x0980 <= cp <= 0x09FF:
            counts["bn"] += 1
        elif 0x0A80 <= cp <= 0x0AFF:
            counts["gu"] += 1
        elif 0x0A00 <= cp <= 0x0A7F:
            counts["pa"] += 1
        elif 0x0B00 <= cp <= 0x0B7F:
            counts["or"] += 1
        elif 0x0600 <= cp <= 0x06FF:
            counts["ur"] += 1
        elif (0x0041 <= cp <= 0x005A) or (0x0061 <= cp <= 0x007A):
            counts["en"] += 1

    if not counts:
        return "und"

    dominant, _ = counts.most_common(1)[0]
    if dominant == "devanagari":
        # Light heuristic distinguishing Sanskrit (visarga/halant + classic endings) from Hindi.
        sample = text[:6000]
        if sample.count("ः") >= 3 or "् " in sample or "इति" in sample:
            return "sa"
        return "hi"
    return dominant


def _is_margin_band(bbox: BBox | None) -> bool:
    if bbox is None:
        return False
    return bbox[3] <= 0.11 or bbox[1] >= 0.85


def _normalize_header_footer(text: str) -> str:
    return _NON_DIGIT_RE.sub("#", _WHITESPACE_RE.sub(" ", text).strip().lower()).strip("# ")


def strip_repeating_headers_footers(pages_blocks: list[list[RawLayoutBlock]]) -> list[list[RawLayoutBlock]]:
    """Remove standalone page numbers and headers/footers repeating across pages."""
    page_count = len(pages_blocks)
    margin_doc_freq: Counter[str] = Counter()

    if page_count >= 2:
        for page_blocks in pages_blocks:
            seen_on_page: set[str] = set()
            for blk in page_blocks:
                if blk.type in {"figure", "table"}:
                    continue
                if _is_margin_band(blk.bbox):
                    norm = _normalize_header_footer(blk.text)
                    if norm and len(norm) <= 120:
                        seen_on_page.add(norm)
            for norm in seen_on_page:
                margin_doc_freq[norm] += 1

    repeat_threshold = max(2, int((page_count * 0.5) + 0.5)) if page_count >= 2 else 999
    repeating = {norm for norm, freq in margin_doc_freq.items() if freq >= repeat_threshold}

    cleaned_pages: list[list[RawLayoutBlock]] = []
    for page_blocks in pages_blocks:
        kept: list[RawLayoutBlock] = []
        for blk in page_blocks:
            if blk.type not in {"figure", "table"} and _is_margin_band(blk.bbox):
                stripped = _WHITESPACE_RE.sub(" ", blk.text).strip()
                if _STANDALONE_PAGE_NUM_RE.match(stripped):
                    continue
                if _normalize_header_footer(stripped) in repeating:
                    continue
            kept.append(blk)
        cleaned_pages.append(kept)
    return cleaned_pages


def _xy_cut_sort(blocks: list[RawLayoutBlock], *, depth: int = 0) -> list[RawLayoutBlock]:
    """Recursive XY-cut reading-order sort (horizontal band cuts, then vertical column cuts).

    Handles full-width titles, narrow centered titles, mixed 1/2/3-column academic papers,
    mid-page spanning tables/figures, and bottom footnote bands without brittle width thresholds.
    """
    if len(blocks) <= 1 or depth > 12:
        return sorted(
            blocks,
            key=lambda b: (b.bbox[1] if b.bbox else 0.0, b.bbox[0] if b.bbox else 0.0),
        )

    positioned = [b for b in blocks if b.bbox is not None]
    unpositioned = [b for b in blocks if b.bbox is None]
    if not positioned:
        return list(blocks)

    def _find_cuts(axis: int, min_gap_bins: int) -> list[float]:
        bins = [0] * 100
        for blk in positioned:
            assert blk.bbox is not None
            lo_raw = blk.bbox[0] if axis == 0 else blk.bbox[1]
            hi_raw = blk.bbox[2] if axis == 0 else blk.bbox[3]
            start = max(0, min(99, int(lo_raw * 100)))
            end = max(start + 1, min(100, int(hi_raw * 100 + 0.999)))
            for i in range(start, end):
                bins[i] += 1
        occupied = [c > 0 for c in bins]
        first = next((i for i, flag in enumerate(occupied) if flag), None)
        last = next((i for i in range(99, -1, -1) if occupied[i]), None)
        if first is None or last is None:
            return []
        cuts: list[float] = []
        idx = first
        while idx <= last:
            if not occupied[idx]:
                gap_start = idx
                while idx <= last and not occupied[idx]:
                    idx += 1
                if (idx - gap_start) >= min_gap_bins:
                    cuts.append((gap_start + idx) / 200.0)
            else:
                idx += 1
        return cuts

    def _split_along(axis: int, cuts: list[float]) -> list[list[RawLayoutBlock]]:
        groups: dict[int, list[RawLayoutBlock]] = {}
        for blk in positioned:
            assert blk.bbox is not None
            center = (
                (blk.bbox[0] + blk.bbox[2]) / 2.0
                if axis == 0
                else (blk.bbox[1] + blk.bbox[3]) / 2.0
            )
            bucket = 0
            for cut in cuts:
                if center >= cut:
                    bucket += 1
            groups.setdefault(bucket, []).append(blk)
        return [groups[k] for k in sorted(groups)]

    # Step 1: prefer vertical column cuts when the region has clearly separated multi-column streams
    # (so LEFT_FIRST + LEFT_SECOND stay together above RIGHT_FIRST + RIGHT_SECOND instead of interleaving
    # across a shared horizontal gap between paragraphs!).
    x_cuts = _find_cuts(axis=0, min_gap_bins=3)
    if x_cuts:
        cols = _split_along(axis=0, cuts=x_cuts)
        if len(cols) >= 2:
            ordered: list[RawLayoutBlock] = []
            for col in cols:
                ordered.extend(_xy_cut_sort(col, depth=depth + 1))
            return ordered + unpositioned

    # Step 2: no clean vertical cut exists (e.g. a title/spanning figure bridges columns) -> split horizontally
    # at ONE cut: prefer the cut that isolates the smallest spanning side away from a multi-column region,
    # otherwise fall back to the widest horizontal gap.
    y_cuts = _find_cuts(axis=1, min_gap_bins=2)
    if y_cuts:
        def _has_x_cut(subset: list[RawLayoutBlock]) -> bool:
            if len(subset) < 2:
                return False
            sub_bins = [0] * 100
            for blk in subset:
                assert blk.bbox is not None
                s = max(0, min(99, int(blk.bbox[0] * 100)))
                e = max(s + 1, min(100, int(blk.bbox[2] * 100 + 0.999)))
                for i in range(s, e):
                    sub_bins[i] += 1
            occ = [c > 0 for c in sub_bins]
            lo = next((i for i, f in enumerate(occ) if f), None)
            hi = next((i for i in range(99, -1, -1) if occ[i]), None)
            if lo is None or hi is None:
                return False
            i = lo
            while i <= hi:
                if not occ[i]:
                    gs = i
                    while i <= hi and not occ[i]:
                        i += 1
                    if i - gs >= 3:
                        return True
                else:
                    i += 1
            return False

        best_split: tuple[list[RawLayoutBlock], list[RawLayoutBlock]] | None = None
        best_score = (999, 999)
        for cut in y_cuts:
            above = [b for b in positioned if (b.bbox[1] + b.bbox[3]) / 2.0 < cut]  # type: ignore[index]
            below = [b for b in positioned if (b.bbox[1] + b.bbox[3]) / 2.0 >= cut]  # type: ignore[index]
            if not above or not below:
                continue
            a_col = _has_x_cut(above)
            b_col = _has_x_cut(below)
            if a_col != b_col:
                non_col_len = len(above) if not a_col else len(below)
                score = (0, non_col_len)
            else:
                score = (1, abs(len(above) - len(below)))
            if score < best_score:
                best_score = score
                best_split = (above, below)

        if best_split is not None:
            above, below = best_split
            return (
                _xy_cut_sort(above, depth=depth + 1)
                + _xy_cut_sort(below, depth=depth + 1)
                + unpositioned
            )

    return sorted(
        positioned,
        key=lambda b: (b.bbox[1] if b.bbox else 0.0, b.bbox[0] if b.bbox else 0.0),
    ) + unpositioned


def sort_blocks_reading_order(blocks: list[RawLayoutBlock]) -> list[RawLayoutBlock]:
    """Docling-style reading-order sort using recursive XY-cut layout segmentation."""
    return _xy_cut_sort(blocks)


def _looks_like_equation(text: str) -> bool:
    stripped = text.strip()
    if not stripped:
        return False
    if _DISPLAY_LATEX_RE.search(stripped):
        return True
    symbol_count = sum(1 for ch in stripped if ch in _EQUATION_SYMBOLS)
    if symbol_count >= 2 and len(stripped) <= 240:
        alpha_words = re.findall(r"[A-Za-z]{4,}", stripped)
        if len(alpha_words) <= 4:
            return True
    return False


def _classify_pdf_block(
    blk: RawLayoutBlock,
    *,
    median_font_size: float,
    left_margin: float,
) -> ContentBlockType:
    if blk.is_table:
        return "table"
    if blk.type == "figure":
        return "figure"

    text = blk.text.strip()
    if not text:
        return "paragraph"

    if _looks_like_equation(text):
        return "equation"

    if blk.bbox is not None and blk.bbox[1] >= 0.84:
        if blk.font_size <= median_font_size * 0.92 or _FOOTNOTE_START_RE.match(text):
            return "footnote"

    if blk.font_size >= median_font_size * 1.18 and len(text) <= 220:
        return "heading"

    if (
        blk.is_bold
        and len(text) <= 110
        and not text.endswith((".", "।", "!", "?"))
        and ("\n" not in text)
    ):
        return "heading"

    if _NUMBERED_HEADING_RE.match(text) and blk.is_bold and len(text) <= 120:
        return "heading"

    is_indented = blk.bbox is not None and (blk.bbox[0] - left_margin) >= 0.045 and (blk.bbox[2] - blk.bbox[0]) < 0.8
    if (text.startswith(("“", '"', ">")) and len(text) >= 40) or (blk.is_italic and is_indented):
        return "quote"

    return "paragraph"


def _matrix_to_markdown_table(rows: list[list[str | None]]) -> str:
    if not rows:
        return ""
    cleaned_rows: list[list[str]] = []
    width = max(len(r) for r in rows)
    for row in rows:
        cells = [clean_and_reflow_text(cell or "").replace("|", "\\|") for cell in row]
        while len(cells) < width:
            cells.append("")
        cleaned_rows.append(cells)

    if not cleaned_rows:
        return ""
    header = cleaned_rows[0]
    separator = ["---"] * width
    body = cleaned_rows[1:]
    lines = [
        "| " + " | ".join(header) + " |",
        "| " + " | ".join(separator) + " |",
        *("| " + " | ".join(r) + " |" for r in body),
    ]
    return "\n".join(lines)


def _format_equation_text(text: str) -> str:
    stripped = text.strip()
    if stripped.startswith("$$") and stripped.endswith("$$"):
        return stripped[2:-2].strip()
    if stripped.startswith(r"\[") and stripped.endswith(r"\]"):
        return stripped[2:-2].strip()
    return clean_and_reflow_text(stripped)


def _finalize_blocks(raw_blocks: list[RawLayoutBlock]) -> list[ContentBlock]:
    """Assign deterministic sequential `chXX_pYYY` IDs and validate ContentBlock schemas."""
    counters: Counter[int] = Counter()
    finalized: list[ContentBlock] = []

    for blk in raw_blocks:
        if blk.type == "table":
            text = blk.text.strip()
        elif blk.type == "equation":
            text = _format_equation_text(blk.text)
        elif blk.type == "figure":
            text = clean_and_reflow_text(blk.text) or "Figure"
        else:
            text = clean_and_reflow_text(blk.text)

        if not text and blk.type != "figure":
            continue

        counters[blk.chapter_index] += 1
        local_idx = counters[blk.chapter_index]
        block_id = f"ch{blk.chapter_index + 1:02d}_p{local_idx:03d}"
        citations = blk.citation_refs or (extract_citations(text) if blk.type != "figure" else [])

        finalized.append(
            ContentBlock(
                block_id=block_id,
                chapter_index=blk.chapter_index,
                page_number=max(1, blk.page_number),
                type=blk.type,
                text=text,
                bbox=blk.bbox,
                figure_url=blk.figure_url,
                citation_refs=citations,
            )
        )

    return finalized


def _is_private_or_loopback_host(hostname: str) -> bool:
    if hostname.lower() in {"localhost", "localhost.localdomain"}:
        return True
    try:
        ip = ipaddress.ip_address(hostname)
        return ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved or ip.is_multicast
    except ValueError:
        try:
            infos = socket.getaddrinfo(hostname, None)
            for info in infos:
                addr = info[4][0]
                ip = ipaddress.ip_address(addr)
                if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved:
                    return True
        except socket.gaierror:
            return False
    return False


class DocumentIngestionPipeline:
    """Layout-aware ingestion pipeline for PDF, scanned PDF/images, EPUB, and URL sources."""

    def __init__(
        self,
        storage_dir: Path,
        *,
        ocr_adapter: OCRAdapter | None = None,
        allow_private_urls: bool = False,
    ) -> None:
        self.storage_dir = Path(storage_dir)
        self.storage_dir.mkdir(parents=True, exist_ok=True)
        self._ocr = ocr_adapter or get_ocr_adapter()
        self._allow_private_urls = allow_private_urls

    def document_dir(self, document_id: str) -> Path:
        path = self.storage_dir / "documents" / document_id
        path.mkdir(parents=True, exist_ok=True)
        return path

    def pages_dir(self, document_id: str) -> Path:
        path = self.document_dir(document_id) / "pages"
        path.mkdir(parents=True, exist_ok=True)
        return path

    def figures_dir(self, document_id: str) -> Path:
        path = self.document_dir(document_id) / "figures"
        path.mkdir(parents=True, exist_ok=True)
        return path

    def ingest(
        self,
        document_id: str,
        source_type: SourceType,
        *,
        source_path: Path | None = None,
        source_url: str | None = None,
        language_hint: str | None = None,
        on_progress: ProgressCallback | None = None,
    ) -> IngestionResult:
        def report(stage: ProcessingStage, pct: int) -> None:
            if on_progress is not None:
                on_progress(stage, pct)

        report("parsing_layout", 20)

        if source_type == "url":
            if not source_url:
                raise ValueError("source_url is required for url ingestion.")
            return self._ingest_url(
                document_id, source_url, language_hint=language_hint, report=report
            )

        if source_path is None or not Path(source_path).exists():
            raise FileNotFoundError(f"Source file not found for document {document_id}.")

        path = Path(source_path)
        if source_type == "pdf":
            return self._ingest_pdf(document_id, path, language_hint=language_hint, report=report)
        if source_type == "epub":
            return self._ingest_epub(document_id, path, language_hint=language_hint, report=report)
        if source_type == "scan":
            return self._ingest_scan(document_id, path, language_hint=language_hint, report=report)

        raise ValueError(f"Unsupported source_type: {source_type}")

    def _ingest_pdf(
        self,
        document_id: str,
        pdf_path: Path,
        *,
        language_hint: str | None,
        report: Callable[[ProcessingStage, int], None],
    ) -> IngestionResult:
        pages_raw: list[list[RawLayoutBlock]] = []
        all_font_sizes: list[float] = []
        left_margins: list[float] = []

        with pymupdf.open(pdf_path) as doc:
            meta = doc.metadata or {}
            title = (meta.get("title") or "").strip() or None
            if title and (title.lower().endswith((".pmd", ".indd")) or broken_text_layer(title)):
                title = None
            author = (meta.get("author") or "").strip() or None
            total_pages = len(doc)

            from services import research
            article = research.is_article(doc)
            needs_vision = []
            for page_idx, page in enumerate(doc):
                text = page.get_text()
                if broken_text_layer(text) or (len(text.strip()) < 20 and page.get_images()):
                    needs_vision.append(page_idx)
            vision = {}
            if needs_vision and hasattr(self._ocr, "parse_rendered_pages"):
                vision = self._ocr.parse_rendered_pages(
                    doc, needs_vision, language_hint, lambda n: report("parsing_layout", 20 + 38*n//len(needs_vision))
                )
            for page_idx, page in enumerate(doc):
                if page_idx in vision:
                    if not vision[page_idx] and broken_text_layer(page.get_text()):
                        raise ValueError(f"No text recovered from page {page_idx + 1}. Retry processing.")
                    pages_raw.append(vision[page_idx])
                    continue
                page_number = page_idx + 1
                rect = page.rect
                pw, ph = float(rect.width), float(rect.height)
                page_blocks: list[RawLayoutBlock] = []
                table_bboxes: list[BBox] = []

                diagrams = research.vector_figures(page, self.figures_dir(document_id), document_id) if article else []
                for rect, caption, url in diagrams:
                    page_blocks.append(RawLayoutBlock(page_number, 0, "figure", caption,
                        _normalize_bbox(*rect, pw, ph), figure_url=url))
                # 1. Extract tables first via PyMuPDF layout table detector.
                try:
                    found = page.find_tables()
                    for table in found.tables:
                        tb = _normalize_bbox(table.bbox[0], table.bbox[1], table.bbox[2], table.bbox[3], pw, ph)
                        if any(rect.contains(pymupdf.Rect(table.bbox)) for rect, _, _ in diagrams):
                            continue
                        rows = table.extract()
                        md = _matrix_to_markdown_table(list(research.expand_rows(rows)) if article else rows)
                        if md:
                            table_bboxes.append(tb)
                            page_blocks.append(
                                RawLayoutBlock(
                                    page_number=page_number,
                                    chapter_index=0,
                                    type="table",
                                    text=md,
                                    bbox=tb,
                                    is_table=True,
                                )
                            )
                except Exception:
                    # Graceful fallback when PyMuPDF table detection cannot parse exotic drawings.
                    pass

                # 2. Extract text and image blocks with font metadata.
                page_dict = page.get_text("dict")
                raw_text_chars = 0
                fig_counter = 0

                for blk in page_dict.get("blocks", []):
                    btype = blk.get("type")
                    bx0, by0, bx1, by1 = blk.get("bbox", (0, 0, pw, ph))
                    bbox = _normalize_bbox(bx0, by0, bx1, by1, pw, ph)

                    first_line = "".join(s["text"] for s in blk["lines"][0]["spans"]).strip() if diagrams and blk.get("lines") else ""
                    if any(
                        rect.contains(pymupdf.Point((bx0+bx1)/2, (by0+by1)/2))
                        or (first_line and caption.startswith(first_line))
                        for rect, caption, _ in diagrams
                    ):
                        continue
                    if btype == 1:
                        bw = bbox[2] - bbox[0]
                        bh = bbox[3] - bbox[1]
                        if bw >= 0.08 and bh >= 0.06 and blk.get("image"):
                            fig_counter += 1
                            fig_name = f"fig_p{page_number}_{fig_counter}.webp"
                            fig_url: str | None = None
                            try:
                                fig_path = self.figures_dir(document_id) / fig_name
                                with Image.open(io.BytesIO(blk["image"])) as im:
                                    im.convert("RGB").save(fig_path, format="WEBP", quality=82)
                                fig_url = f"/v1/documents/{document_id}/figures/{fig_name}"
                            except Exception:
                                fig_url = None
                            page_blocks.append(
                                RawLayoutBlock(
                                    page_number=page_number,
                                    chapter_index=0,
                                    type="figure",
                                    text=f"Figure {page_number}.{fig_counter}",
                                    bbox=bbox,
                                    figure_url=fig_url,
                                )
                            )
                        continue

                    if btype != 0:
                        continue

                    # Skip text blocks contained inside an extracted table region.
                    if any(_bbox_overlaps_ratio(bbox, tb) >= 0.55 for tb in table_bboxes):
                        continue

                    line_texts: list[str] = []
                    span_sizes: list[float] = []
                    bold_chars = 0
                    italic_chars = 0
                    total_chars = 0

                    for line in blk.get("lines", []):
                        spans = line.get("spans", [])
                        parts: list[str] = []
                        for span in spans:
                            stext = str(span.get("text", ""))
                            if not stext:
                                continue
                            parts.append(stext)
                            slen = len(stext.strip())
                            if slen > 0:
                                sz = float(span.get("size", 11.0))
                                span_sizes.extend([sz] * slen)
                                flags = int(span.get("flags", 0))
                                font_name = str(span.get("font", "")).lower()
                                if (flags & 16) or "bold" in font_name or "black" in font_name:
                                    bold_chars += slen
                                if (flags & 2) or "italic" in font_name or "oblique" in font_name:
                                    italic_chars += slen
                                total_chars += slen
                        line_str = "".join(parts).rstrip()
                        if line_str.strip():
                            line_texts.append(line_str)

                    raw_text = "\n".join(line_texts).strip()
                    if not raw_text:
                        continue

                    raw_text_chars += len("".join(raw_text.split()))
                    avg_size = statistics.median(span_sizes) if span_sizes else 11.0
                    all_font_sizes.append(avg_size)
                    left_margins.append(bbox[0])

                    page_blocks.append(
                        RawLayoutBlock(
                            page_number=page_number,
                            chapter_index=0,
                            type="paragraph",
                            text=raw_text,
                            bbox=bbox,
                            font_size=avg_size,
                            is_bold=(total_chars > 0 and bold_chars / total_chars >= 0.6),
                            is_italic=(total_chars > 0 and italic_chars / total_chars >= 0.6),
                        )
                    )

                # 3. Scanned PDF page fallback via pluggable multilingual OCR adapter.
                if (raw_text_chars < 20 and not table_bboxes and not diagrams) or page_idx in needs_vision:
                    pix = page.get_pixmap(dpi=150, alpha=False)
                    ocr_blocks = self._ocr.extract_blocks(
                        pix.tobytes("png"),
                        page_number=page_number,
                        language_hint=language_hint,
                        mime_type="image/png",
                    )
                    if ocr_blocks:
                        page_blocks = ocr_blocks

                pages_raw.append(page_blocks)

        report("cleaning_blocks", 60)

        pages_cleaned = strip_repeating_headers_footers(pages_raw)
        median_font = statistics.median(all_font_sizes) if all_font_sizes else 11.0
        left_margin = min(left_margins) if left_margins else 0.08

        ordered_blocks: list[RawLayoutBlock] = []
        current_chapter = 0
        seen_first_heading = False

        for page_idx, page_blocks in enumerate(pages_cleaned):
            sorted_page = page_blocks if all(b.is_from_ocr for b in page_blocks) else sort_blocks_reading_order(page_blocks)
            body_blocks: list[RawLayoutBlock] = []
            footnote_blocks: list[RawLayoutBlock] = []
            for blk in sorted_page:
                if blk.is_from_ocr and (
                    blk.text.lower().startswith("this image contains no text.")
                    or (_is_margin_band(blk.bbox) and blk.text.lower().startswith("this image contains "))
                ):
                    continue
                if not blk.is_from_ocr:
                    blk.type = _classify_pdf_block(
                        blk,
                        median_font_size=median_font,
                        left_margin=left_margin,
                    )
                if blk.type == "footnote":
                    footnote_blocks.append(blk)
                else:
                    body_blocks.append(blk)
            for blk in body_blocks + footnote_blocks:
                text_clean = clean_and_reflow_text(blk.text)
                if blk.type == "heading":
                    is_chapter_break = bool(_CHAPTER_HEADING_RE.match(text_clean)) or (
                        page_idx > 0 and blk.font_size >= median_font * 1.45 and seen_first_heading
                    )
                    if is_chapter_break and ordered_blocks:
                        current_chapter += 1
                    seen_first_heading = True
                    if title is None and blk.page_number == 1 and len(text_clean) >= 3:
                        title = text_clean[:200]
                blk.chapter_index = current_chapter
                ordered_blocks.append(blk)

        if article and not vision:
            structured = research.structure(pages_cleaned, title, author, clean_and_reflow_text, _looks_like_equation)
            if structured:
                title, author, ordered_blocks = structured
        # Bound long unsectioned scans so one Play or Translate action does not
        # synthesize a whole textbook. Keep every page together.
        if vision and current_chapter == 0 and total_pages > 8:
            section = size = 0
            first_page = previous_page = ordered_blocks[0].page_number if ordered_blocks else 1
            for block in ordered_blocks:
                if block.page_number != previous_page and (size >= 9000 or block.page_number - first_page >= 5):
                    section += 1
                    size = 0
                    first_page = block.page_number
                block.chapter_index = section
                previous_page = block.page_number
                size += len(block.text)
        final_blocks = _finalize_blocks(ordered_blocks)
        if not final_blocks:
            raise ValueError("No readable text was recovered from this document.")
        lang_sample = " ".join(b.text for b in final_blocks[:40])
        detected_language = detect_language(lang_sample, hint=language_hint)

        if vision and not title:
            title = next((b.text for b in final_blocks if b.page_number == 1 and 4 <= len(b.text) <= 100 and detect_language(b.text) == detected_language), None)
        report("rendering_previews", 85)
        if total_pages > 0:
            self.render_page_preview(document_id, 1, source_path=pdf_path, source_type="pdf")

        return IngestionResult(
            title=title,
            author=author,
            detected_language=detected_language,
            total_pages=total_pages,
            blocks=final_blocks,
        )

    def _ingest_epub(
        self,
        document_id: str,
        epub_path: Path,
        *,
        language_hint: str | None,
        report: Callable[[ProcessingStage, int], None],
    ) -> IngestionResult:
        raw_blocks: list[RawLayoutBlock] = []
        title: str | None = None
        author: str | None = None
        epub_lang: str | None = None
        chapter_index = 0
        page_number = 0

        with zipfile.ZipFile(epub_path, "r") as zf:
            names = set(zf.namelist())
            for member in names:
                if member.startswith("/") or ".." in Path(member).parts:
                    raise ValueError(f"Unsafe path detected inside EPUB archive: {member}")

            container_xml = zf.read("META-INF/container.xml")
            container_root = ET.fromstring(container_xml)
            rootfile = container_root.find(".//{*}rootfile")
            if rootfile is None or "full-path" not in rootfile.attrib:
                raise ValueError("Invalid EPUB: missing rootfile in META-INF/container.xml.")

            opf_path = rootfile.attrib["full-path"]
            opf_dir = posixpath.dirname(opf_path)
            opf_root = ET.fromstring(zf.read(opf_path))

            title_el = opf_root.find(".//{*}metadata/{*}title")
            creator_el = opf_root.find(".//{*}metadata/{*}creator")
            lang_el = opf_root.find(".//{*}metadata/{*}language")
            if title_el is not None and title_el.text:
                title = title_el.text.strip()
            if creator_el is not None and creator_el.text:
                author = creator_el.text.strip()
            if lang_el is not None and lang_el.text:
                epub_lang = lang_el.text.strip()

            manifest: dict[str, tuple[str, str]] = {}
            for item in opf_root.findall(".//{*}manifest/{*}item"):
                item_id = item.attrib.get("id")
                href = item.attrib.get("href")
                media_type = item.attrib.get("media-type", "")
                if item_id and href:
                    resolved = posixpath.normpath(posixpath.join(opf_dir, urllib.parse.unquote(href)))
                    manifest[item_id] = (resolved, media_type)

            spine_items = opf_root.findall(".//{*}spine/{*}itemref")
            for itemref in spine_items:
                idref = itemref.attrib.get("idref")
                if not idref or idref not in manifest:
                    continue
                resolved_path, media_type = manifest[idref]
                if "html" not in media_type and not resolved_path.lower().endswith((".xhtml", ".html", ".htm")):
                    continue
                if resolved_path not in names:
                    continue

                xhtml = zf.read(resolved_path).decode("utf-8", errors="replace")
                soup = BeautifulSoup(xhtml, "html.parser")
                body = soup.body or soup
                chapter_dir = posixpath.dirname(resolved_path)

                chapter_blocks = self._extract_html_blocks(
                    body,
                    chapter_index=chapter_index,
                    page_number=max(1, page_number + 1),
                    zip_file=zf,
                    zip_names=names,
                    base_dir=chapter_dir,
                    document_id=document_id,
                )
                if not chapter_blocks:
                    continue
                page_number += 1
                raw_blocks.extend(chapter_blocks)
                chapter_index += 1

        report("cleaning_blocks", 65)
        final_blocks = _finalize_blocks(raw_blocks)
        if not final_blocks:
            raise ValueError("No readable text was recovered from this document.")
        lang_sample = " ".join(b.text for b in final_blocks[:40])
        detected_language = detect_language(lang_sample, hint=language_hint or epub_lang)

        return IngestionResult(
            title=title,
            author=author,
            detected_language=detected_language,
            total_pages=max(1, page_number),
            blocks=final_blocks,
        )

    def _extract_html_blocks(
        self,
        root: Tag,
        *,
        chapter_index: int,
        page_number: int,
        document_id: str,
        zip_file: zipfile.ZipFile | None = None,
        zip_names: set[str] | None = None,
        base_dir: str = "",
    ) -> list[RawLayoutBlock]:
        blocks: list[RawLayoutBlock] = []
        fig_idx = 0

        def walk(node: Tag) -> None:
            nonlocal fig_idx
            for child in node.children:
                if not isinstance(child, Tag):
                    continue
                name = child.name.lower()

                if name in {"script", "style", "nav"}:
                    continue

                if name in {"h1", "h2", "h3", "h4", "h5", "h6"}:
                    text = html.unescape(child.get_text("\n"))
                    if text.strip():
                        blocks.append(
                            RawLayoutBlock(
                                page_number=page_number,
                                chapter_index=chapter_index,
                                type="heading",
                                text=text,
                            )
                        )
                    continue

                if name == "blockquote":
                    text = html.unescape(child.get_text("\n"))
                    if text.strip():
                        blocks.append(
                            RawLayoutBlock(
                                page_number=page_number,
                                chapter_index=chapter_index,
                                type="quote",
                                text=text,
                            )
                        )
                    continue

                if name == "aside":
                    classes = " ".join(child.get("class") or []).lower()
                    epub_type = str(child.get("epub:type") or "").lower()
                    if "footnote" in classes or "footnote" in epub_type or "note" in epub_type:
                        text = html.unescape(child.get_text("\n"))
                        if text.strip():
                            blocks.append(
                                RawLayoutBlock(
                                    page_number=page_number,
                                    chapter_index=chapter_index,
                                    type="footnote",
                                    text=text,
                                )
                            )
                        continue
                    walk(child)
                    continue

                if name == "table":
                    rows: list[list[str | None]] = []
                    for tr in child.find_all("tr"):
                        cells = [c.get_text(" ", strip=True) for c in tr.find_all(["th", "td"])]
                        if cells:
                            rows.append(cells)
                    md = _matrix_to_markdown_table(rows)
                    if md:
                        blocks.append(
                            RawLayoutBlock(
                                page_number=page_number,
                                chapter_index=chapter_index,
                                type="table",
                                text=md,
                                is_table=True,
                            )
                        )
                    continue

                if name == "math":
                    text = child.get_text(" ", strip=True)
                    if text:
                        blocks.append(
                            RawLayoutBlock(
                                page_number=page_number,
                                chapter_index=chapter_index,
                                type="equation",
                                text=text,
                            )
                        )
                    continue

                if name in {"figure", "img"}:
                    img_tag = child if name == "img" else child.find("img")
                    caption_tag = child.find("figcaption") if name == "figure" else None
                    caption = caption_tag.get_text(" ", strip=True) if caption_tag else ""
                    if not caption and img_tag is not None:
                        caption = str(img_tag.get("alt") or "").strip()

                    fig_url: str | None = None
                    if img_tag is not None and img_tag.get("src"):
                        src = str(img_tag.get("src"))
                        if zip_file is not None and zip_names is not None and not src.startswith(("http://", "https://", "data:")):
                            resolved = posixpath.normpath(posixpath.join(base_dir, urllib.parse.unquote(src.split("#")[0])))
                            if resolved in zip_names:
                                fig_idx += 1
                                fname = f"epub_c{chapter_index + 1}_{fig_idx}.webp"
                                try:
                                    with Image.open(io.BytesIO(zip_file.read(resolved))) as im:
                                        im.convert("RGB").save(
                                            self.figures_dir(document_id) / fname, format="WEBP", quality=82
                                        )
                                    fig_url = f"/v1/documents/{document_id}/figures/{fname}"
                                except Exception:
                                    fig_url = None
                        elif src.startswith(("http://", "https://")):
                            fig_url = src

                    blocks.append(
                        RawLayoutBlock(
                            page_number=page_number,
                            chapter_index=chapter_index,
                            type="figure",
                            text=caption or f"Figure {fig_idx or 1}",
                            figure_url=fig_url,
                        )
                    )
                    continue

                if name == "p":
                    classes = " ".join(child.get("class") or []).lower()
                    text = html.unescape(child.get_text("\n"))
                    if not text.strip():
                        continue
                    btype: ContentBlockType = "paragraph"
                    if "footnote" in classes:
                        btype = "footnote"
                    elif _looks_like_equation(text):
                        btype = "equation"
                    blocks.append(
                        RawLayoutBlock(
                            page_number=page_number,
                            chapter_index=chapter_index,
                            type=btype,
                            text=text,
                        )
                    )
                    continue

                # Recurse through container elements (div, section, article, main, body).
                walk(child)

        walk(root)
        return blocks

    def _ingest_scan(
        self,
        document_id: str,
        image_path: Path,
        *,
        language_hint: str | None,
        report: Callable[[ProcessingStage, int], None],
    ) -> IngestionResult:
        image_bytes = image_path.read_bytes()
        ext = image_path.suffix.lower().lstrip(".")
        mime_type = "image/png" if ext == "png" else f"image/{'jpeg' if ext in {'jpg', 'jpeg'} else ext or 'png'}"
        raw_blocks = self._ocr.extract_blocks(
            image_bytes,
            page_number=1,
            language_hint=language_hint,
            mime_type=mime_type,
        )

        report("cleaning_blocks", 65)
        final_blocks = _finalize_blocks(raw_blocks)
        if not final_blocks:
            raise ValueError("No readable text was recovered from this document.")
        lang_sample = " ".join(b.text for b in final_blocks[:40])
        detected_language = detect_language(lang_sample, hint=language_hint)

        report("rendering_previews", 85)
        self.render_page_preview(document_id, 1, source_path=image_path, source_type="scan")

        return IngestionResult(
            title=None,
            author=None,
            detected_language=detected_language,
            total_pages=1,
            blocks=final_blocks,
        )

    def _ingest_url(
        self,
        document_id: str,
        url: str,
        *,
        language_hint: str | None,
        report: Callable[[ProcessingStage, int], None],
    ) -> IngestionResult:
        parsed = urlparse(url)
        if parsed.scheme not in {"http", "https"} or not parsed.hostname:
            raise ValueError("Only http and https URLs are supported.")
        if not self._allow_private_urls and _is_private_or_loopback_host(parsed.hostname):
            raise ValueError("Refusing to fetch private or loopback URL.")

        with httpx.Client(timeout=25.0, follow_redirects=True, max_redirects=5) as client:
            resp = client.get(url, headers={"User-Agent": "AksharaBot/0.1"})
            resp.raise_for_status()
            content_type = resp.headers.get("content-type", "").lower()
            payload = resp.content

        if "application/pdf" in content_type or url.lower().endswith(".pdf") or payload[:4] == b"%PDF":
            target = self.document_dir(document_id) / "source.pdf"
            target.write_bytes(payload)
            result = self._ingest_pdf(document_id, target, language_hint=language_hint, report=report)
            result.source_path = str(target)
            return result

        if "application/epub+zip" in content_type or url.lower().endswith(".epub"):
            target = self.document_dir(document_id) / "source.epub"
            target.write_bytes(payload)
            result = self._ingest_epub(document_id, target, language_hint=language_hint, report=report)
            result.source_path = str(target)
            return result

        if content_type.startswith("image/"):
            target = self.document_dir(document_id) / "source.png"
            target.write_bytes(payload)
            result = self._ingest_scan(document_id, target, language_hint=language_hint, report=report)
            result.source_path = str(target)
            return result

        soup = BeautifulSoup(payload.decode("utf-8", errors="replace"), "html.parser")
        title = soup.title.get_text(" ", strip=True) if soup.title else None
        article = soup.find("article") or soup.find("main") or soup.body or soup
        for img in article.find_all("img"):
            if img.get("src"):
                img["src"] = urljoin(url, str(img["src"]))

        raw_blocks = self._extract_html_blocks(
            article,
            chapter_index=0,
            page_number=1,
            document_id=document_id,
        )
        report("cleaning_blocks", 65)
        final_blocks = _finalize_blocks(raw_blocks)
        if not final_blocks:
            raise ValueError("No readable text was recovered from this document.")
        lang_sample = " ".join(b.text for b in final_blocks[:40])
        return IngestionResult(
            title=title,
            author=None,
            detected_language=detect_language(lang_sample, hint=language_hint),
            total_pages=1,
            blocks=final_blocks,
        )

    def render_page_preview(
        self,
        document_id: str,
        page_number: int,
        *,
        source_path: Path,
        source_type: SourceType,
        dpi: int = 144,
        max_width: int = 1400,
    ) -> tuple[Path, int, int]:
        """Render and cache lightweight `page_{n}.webp` for Original Page Peek."""
        if page_number < 1:
            raise ValueError("page_number must be >= 1.")

        out_path = self.pages_dir(document_id) / f"page_{page_number}.webp"
        if out_path.exists():
            with Image.open(out_path) as existing:
                return (out_path, existing.width, existing.height)

        path = Path(source_path)
        if source_type == "scan":
            if page_number != 1:
                raise IndexError(f"Page {page_number} out of range for single-page scan.")
            with Image.open(path) as img:
                rgb = img.convert("RGB")
                if rgb.width > max_width:
                    ratio = max_width / rgb.width
                    rgb = rgb.resize((max_width, max(1, int(rgb.height * ratio))), Image.Resampling.LANCZOS)
                rgb.save(out_path, format="WEBP", quality=80, method=4)
                return (out_path, rgb.width, rgb.height)

        if not path.exists() or path.suffix.lower() != ".pdf":
            raise FileNotFoundError(f"No renderable PDF source available for page preview ({document_id}).")

        with pymupdf.open(path) as doc:
            if page_number > len(doc):
                raise IndexError(f"Page {page_number} out of range (total pages: {len(doc)}).")
            page = doc[page_number - 1]
            zoom = dpi / 72.0
            if page.rect.width * zoom > max_width:
                zoom = max_width / page.rect.width
            pix = page.get_pixmap(matrix=pymupdf.Matrix(zoom, zoom), alpha=False)
            with Image.frombytes("RGB", (pix.width, pix.height), pix.samples) as img:
                img.save(out_path, format="WEBP", quality=80, method=4)
                return (out_path, img.width, img.height)
