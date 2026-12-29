from __future__ import annotations

import json
import sqlite3
import threading
from datetime import datetime, timezone
from pathlib import Path

from schemas.comic import ComicChapter, ComicGenerationStatus, ComicJobResponse, ComicStyle
from schemas.document import (
    ContentBlock,
    DocumentRecord,
    DocumentStatus,
    DocumentStatusResponse,
    DocumentSummary,
    ProcessingStage,
    SourceType,
)
from schemas.voice import (
    AudioJobStatus,
    AudioMode,
    ChapterAudioJobResponse,
    ChapterAudioResponse,
)


_LEGACY_SAMPLES: dict[str, tuple[str, str]] = {
    "sample_attention": ("Attention & Long-Form Memory", "en"),
    "sample_akshara_sanskrit": ("अक्षर — Sound, Script & Clarity", "sa"),
}
_SAMPLE_STORIES: dict[str, tuple[str, list[str]]] = {
    item["id"]: (item["title"], item["paragraphs"])
    for item in json.loads(Path(__file__).with_name("stories.json").read_text("utf-8"))
}
SAMPLE_DOCUMENT_IDS: tuple[str, ...] = (*_LEGACY_SAMPLES, *_SAMPLE_STORIES)


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


class DocumentStore:
    """Thread-safe SQLite store for documents, layout blocks, job stages, and reading progress."""

    def __init__(self, db_path: Path) -> None:
        self.db_path = Path(db_path)
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._lock = threading.RLock()
        self._init_schema()

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.db_path, check_same_thread=False)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA journal_mode=WAL;")
        conn.execute("PRAGMA foreign_keys=ON;")
        return conn

    def _init_schema(self) -> None:
        with self._lock, self._connect() as conn:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS documents (
                    id TEXT PRIMARY KEY,
                    title TEXT NOT NULL,
                    author TEXT NOT NULL,
                    source_type TEXT NOT NULL,
                    detected_language TEXT NOT NULL,
                    total_pages INTEGER NOT NULL DEFAULT 0,
                    status TEXT NOT NULL,
                    cover_color TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    stage TEXT NOT NULL DEFAULT 'queued',
                    progress_percent INTEGER NOT NULL DEFAULT 0,
                    error TEXT,
                    source_path TEXT,
                    source_url TEXT,
                    total_chapters INTEGER NOT NULL DEFAULT 0,
                    total_blocks INTEGER NOT NULL DEFAULT 0,
                    current_chapter INTEGER NOT NULL DEFAULT 0,
                    current_page INTEGER NOT NULL DEFAULT 0,
                    reading_progress REAL NOT NULL DEFAULT 0.0,
                    updated_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS content_blocks (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    document_id TEXT NOT NULL,
                    block_id TEXT NOT NULL,
                    chapter_index INTEGER NOT NULL,
                    page_number INTEGER NOT NULL,
                    type TEXT NOT NULL,
                    text TEXT NOT NULL,
                    bbox_json TEXT,
                    figure_url TEXT,
                    citation_refs_json TEXT NOT NULL,
                    seq INTEGER NOT NULL,
                    FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE,
                    UNIQUE (document_id, block_id)
                );

                CREATE INDEX IF NOT EXISTS idx_blocks_doc_chapter
                    ON content_blocks(document_id, chapter_index, seq);
                CREATE INDEX IF NOT EXISTS idx_blocks_doc_page
                    ON content_blocks(document_id, page_number, seq);

                CREATE TABLE IF NOT EXISTS comic_chapters (
                    document_id TEXT NOT NULL,
                    chapter_index INTEGER NOT NULL,
                    status TEXT NOT NULL,
                    style TEXT NOT NULL,
                    target_language TEXT NOT NULL,
                    total_panels INTEGER NOT NULL DEFAULT 0,
                    rendered_panels INTEGER NOT NULL DEFAULT 0,
                    progress_percent INTEGER NOT NULL DEFAULT 0,
                    comic_json TEXT,
                    error TEXT,
                    updated_at TEXT NOT NULL,
                    PRIMARY KEY (document_id, chapter_index),
                    FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS chapter_audio (
                    document_id TEXT NOT NULL,
                    chapter_index INTEGER NOT NULL,
                    mode TEXT NOT NULL,
                    language TEXT NOT NULL,
                    code_mix INTEGER NOT NULL DEFAULT 0,
                    payload_json TEXT NOT NULL,
                    updated_at TEXT NOT NULL,
                    PRIMARY KEY (document_id, chapter_index, mode, language, code_mix),
                    FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS audio_jobs (
                    document_id TEXT NOT NULL,
                    chapter_index INTEGER NOT NULL,
                    mode TEXT NOT NULL,
                    language TEXT NOT NULL,
                    code_mix INTEGER NOT NULL DEFAULT 0,
                    status TEXT NOT NULL,
                    progress INTEGER NOT NULL DEFAULT 0,
                    error TEXT,
                    track_json TEXT,
                    updated_at TEXT NOT NULL,
                    PRIMARY KEY (document_id, chapter_index, mode, language, code_mix),
                    FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE
                );
                """
            )

    def recover_interrupted_jobs(self) -> int:
        """Fail abandoned jobs when the sole API process starts."""
        message = "Processing was interrupted by a server restart. Please retry."
        recovered = 0
        with self._lock, self._connect() as conn:
            for table in ("documents", "comic_chapters", "audio_jobs"):
                stage = ", stage = 'failed'" if table == "documents" else ""
                result = conn.execute(
                    f"UPDATE {table} SET status = 'failed', error = ?, updated_at = ?{stage} "
                    "WHERE status NOT IN ('ready', 'failed')",
                    (message, _utc_now()),
                )
                recovered += result.rowcount
        return recovered

    def delete_document(self, document_id: str) -> bool:
        with self._lock, self._connect() as conn:
            return conn.execute("DELETE FROM documents WHERE id = ?", (document_id,)).rowcount == 1

    def check_ready(self) -> None:
        """Exercise database writes and roll them back without changing user records."""
        with self._lock, self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            conn.execute("UPDATE documents SET updated_at = updated_at WHERE id = ''")
            conn.rollback()

    def start_comic_job(self, document_id: str, chapter_index: int, **options):
        with self._lock:
            existing = self.get_comic_job(document_id, chapter_index)
            if existing and existing.status not in {"ready", "failed"}:
                return existing, False
            return self.upsert_comic_job(document_id, chapter_index, status="queued", **options), True

    def start_audio_job(self, document_id: str, chapter_index: int, **options):
        with self._lock:
            existing = self.get_audio_job(
                document_id, chapter_index, mode=options["mode"],
                language=options["language"], code_mix=options["code_mix"],
            )
            if existing and existing.status not in {"ready", "failed"}:
                return existing, False
            return self.upsert_audio_job(document_id, chapter_index, status="queued", **options), True

    def create_document(
        self,
        record: DocumentRecord,
        *,
        source_path: str | None = None,
        source_url: str | None = None,
        stage: ProcessingStage = "queued",
    ) -> DocumentRecord:
        now = _utc_now()
        with self._lock, self._connect() as conn:
            conn.execute(
                """
                INSERT INTO documents (
                    id, title, author, source_type, detected_language, total_pages,
                    status, cover_color, created_at, stage, progress_percent,
                    source_path, source_url, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    record.id,
                    record.title,
                    record.author,
                    record.source_type,
                    record.detected_language,
                    record.total_pages,
                    record.status,
                    record.cover_color,
                    record.created_at.isoformat(),
                    stage,
                    0,
                    source_path,
                    source_url,
                    now,
                ),
            )
        return record

    def update_stage(
        self,
        document_id: str,
        *,
        status: DocumentStatus,
        stage: ProcessingStage,
        progress_percent: int,
        error: str | None = None,
    ) -> None:
        with self._lock, self._connect() as conn:
            conn.execute(
                """
                UPDATE documents
                SET status = ?, stage = ?, progress_percent = ?, error = ?, updated_at = ?
                WHERE id = ?
                """,
                (status, stage, max(0, min(100, progress_percent)), error, _utc_now(), document_id),
            )

    def save_ingestion_result(
        self,
        document_id: str,
        *,
        title: str | None,
        author: str | None,
        detected_language: str,
        total_pages: int,
        blocks: list[ContentBlock],
        source_path: str | None = None,
    ) -> None:
        chapters = {b.chapter_index for b in blocks}
        total_chapters = (max(chapters) + 1) if chapters else 0
        now = _utc_now()

        with self._lock, self._connect() as conn:
            conn.execute("DELETE FROM content_blocks WHERE document_id = ?", (document_id,))
            conn.executemany(
                """
                INSERT INTO content_blocks (
                    document_id, block_id, chapter_index, page_number,
                    type, text, bbox_json, figure_url, citation_refs_json, seq
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                [
                    (
                        document_id,
                        b.block_id,
                        b.chapter_index,
                        b.page_number,
                        b.type,
                        b.text,
                        json.dumps(list(b.bbox)) if b.bbox is not None else None,
                        b.figure_url,
                        json.dumps(b.citation_refs),
                        idx,
                    )
                    for idx, b in enumerate(blocks)
                ],
            )
            conn.execute(
                """
                UPDATE documents
                SET title = COALESCE(?, title),
                    author = COALESCE(?, author),
                    detected_language = ?,
                    total_pages = ?,
                    total_chapters = ?,
                    total_blocks = ?,
                    source_path = COALESCE(?, source_path),
                    status = 'ready',
                    stage = 'ready',
                    progress_percent = 100,
                    error = NULL,
                    updated_at = ?
                WHERE id = ?
                """,
                (
                    title,
                    author,
                    detected_language,
                    total_pages,
                    total_chapters,
                    len(blocks),
                    source_path,
                    now,
                    document_id,
                ),
            )

    def get_source_info(self, document_id: str) -> tuple[str | None, str | None, str] | None:
        with self._lock, self._connect() as conn:
            row = conn.execute(
                "SELECT source_path, source_url, source_type FROM documents WHERE id = ?",
                (document_id,),
            ).fetchone()
            if not row:
                return None
            return (row["source_path"], row["source_url"], row["source_type"])

    def get_document_summary(self, document_id: str) -> DocumentSummary | None:
        with self._lock, self._connect() as conn:
            row = conn.execute("SELECT * FROM documents WHERE id = ?", (document_id,)).fetchone()
            if not row:
                return None
            return self._row_to_summary(row)

    def ensure_sample(self, document_id: str) -> None:
        """Materialize bundled sample text and stories for API routes and foreign keys."""
        if document_id not in SAMPLE_DOCUMENT_IDS:
            return
        with self._lock:
            existing = self.get_document_summary(document_id)
            if existing and existing.total_blocks:
                return
            if document_id in _LEGACY_SAMPLES:
                title, lang = _LEGACY_SAMPLES[document_id]
                data = json.loads(Path(__file__).with_name("sample_blocks.json").read_text("utf-8"))
                blocks = [ContentBlock.model_validate(item) for item in data[document_id]]
                author = "Akshara Editorial Lab" if lang == "en" else "Classical Sanskrit Digest"
                source_type: SourceType = "pdf" if lang == "en" else "epub"
                cover_color = "#1D4D4F"
                created_at = None
            else:
                title, paragraphs = _SAMPLE_STORIES[document_id]
                lang = "en"
                blocks = [
                    ContentBlock(
                        block_id=f"ch01_p{idx:03d}",
                        chapter_index=0,
                        page_number=1,
                        type="paragraph",
                        text=text,
                    )
                    for idx, text in enumerate(paragraphs, start=1)
                ]
                author = "Akshara Stories"
                source_type = "epub"
                cover_color = "#1F4A23"
                created_at = datetime(2026, 12, 29, tzinfo=timezone.utc)
            pages = max(b.page_number for b in blocks)
            if not existing:
                self.create_document(DocumentRecord(
                    id=document_id, title=title, author=author,
                    source_type=source_type, detected_language=lang,
                    total_pages=pages, status="ready", cover_color=cover_color,
                    created_at=created_at or datetime.now(timezone.utc),
                ))
            self.save_ingestion_result(
                document_id, title=title, author=author, detected_language=lang,
                total_pages=pages, blocks=blocks,
            )

    def list_documents(self) -> list[DocumentSummary]:
        placeholders = ", ".join("?" for _ in SAMPLE_DOCUMENT_IDS)
        with self._lock, self._connect() as conn:
            rows = conn.execute(
                f"SELECT * FROM documents WHERE id NOT IN ({placeholders}) ORDER BY created_at DESC",
                SAMPLE_DOCUMENT_IDS,
            ).fetchall()
            return [self._row_to_summary(row) for row in rows]

    def get_status(self, document_id: str) -> DocumentStatusResponse | None:
        with self._lock, self._connect() as conn:
            row = conn.execute("SELECT * FROM documents WHERE id = ?", (document_id,)).fetchone()
            if not row:
                return None
            return DocumentStatusResponse(
                document_id=row["id"],
                status=row["status"],
                stage=row["stage"],
                progress_percent=row["progress_percent"],
                total_pages=row["total_pages"],
                total_chapters=row["total_chapters"],
                total_blocks=row["total_blocks"],
                detected_language=row["detected_language"],
                error=row["error"],
                updated_at=datetime.fromisoformat(row["updated_at"]),
            )

    def get_blocks(
        self,
        document_id: str,
        *,
        chapter: int = 0,
        offset: int = 0,
        limit: int = 50,
    ) -> tuple[list[ContentBlock], int]:
        with self._lock, self._connect() as conn:
            total_row = conn.execute(
                "SELECT COUNT(*) AS cnt FROM content_blocks WHERE document_id = ? AND chapter_index = ?",
                (document_id, chapter),
            ).fetchone()
            total = int(total_row["cnt"]) if total_row else 0
            rows = conn.execute(
                """
                SELECT * FROM content_blocks
                WHERE document_id = ? AND chapter_index = ?
                ORDER BY seq ASC
                LIMIT ? OFFSET ?
                """,
                (document_id, chapter, limit, offset),
            ).fetchall()
            return ([self._row_to_block(row) for row in rows], total)

    def get_page_blocks(self, document_id: str, page_number: int) -> list[ContentBlock]:
        with self._lock, self._connect() as conn:
            rows = conn.execute(
                """
                SELECT * FROM content_blocks
                WHERE document_id = ? AND page_number = ?
                ORDER BY seq ASC
                """,
                (document_id, page_number),
            ).fetchall()
            return [self._row_to_block(row) for row in rows]

    def search_blocks(self, document_id: str, query: str, offset: int, limit: int) -> list[ContentBlock]:
        # Match literal text, including '%' in research results. SQLite lower() handles ASCII only.
        with self._lock, self._connect() as conn:
            conn.create_function("casefold", 1, str.casefold)
            rows = conn.execute(
                """
                SELECT * FROM content_blocks
                WHERE document_id = ? AND instr(casefold(text), ?) > 0
                ORDER BY chapter_index, seq LIMIT ? OFFSET ?
                """,
                (document_id, query.casefold(), limit, offset),
            ).fetchall()
            return [self._row_to_block(row) for row in rows]

    def get_block(self, document_id: str, block_id: str) -> ContentBlock | None:
        with self._lock, self._connect() as conn:
            row = conn.execute(
                """
                SELECT * FROM content_blocks
                WHERE document_id = ? AND block_id = ?
                """,
                (document_id, block_id),
            ).fetchone()
            return self._row_to_block(row) if row else None

    def get_all_document_blocks(self, document_id: str) -> list[ContentBlock]:
        with self._lock, self._connect() as conn:
            rows = conn.execute(
                """
                SELECT * FROM content_blocks
                WHERE document_id = ?
                ORDER BY chapter_index ASC, seq ASC
                """,
                (document_id,),
            ).fetchall()
            return [self._row_to_block(row) for row in rows]

    def save_chapter_audio(self, audio: ChapterAudioResponse) -> ChapterAudioResponse:
        with self._lock, self._connect() as conn:
            conn.execute(
                """
                INSERT INTO chapter_audio (
                    document_id, chapter_index, mode, language, code_mix, payload_json, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(document_id, chapter_index, mode, language, code_mix) DO UPDATE SET
                    payload_json = excluded.payload_json,
                    updated_at = excluded.updated_at
                """,
                (
                    audio.document_id,
                    audio.chapter_index,
                    audio.mode,
                    audio.language.lower(),
                    1 if audio.code_mix else 0,
                    audio.model_dump_json(),
                    audio.updated_at.isoformat(),
                ),
            )
        return audio

    def get_chapter_audio(
        self,
        document_id: str,
        chapter_index: int,
        *,
        mode: AudioMode,
        language: str,
        code_mix: bool = False,
    ) -> ChapterAudioResponse | None:
        with self._lock, self._connect() as conn:
            row = conn.execute(
                """
                SELECT payload_json FROM chapter_audio
                WHERE document_id = ? AND chapter_index = ? AND mode = ? AND language = ? AND code_mix = ?
                """,
                (document_id, chapter_index, mode, language.lower(), 1 if code_mix else 0),
            ).fetchone()
            if not row:
                return None
            return ChapterAudioResponse.model_validate_json(row["payload_json"])

    def upsert_audio_job(
        self,
        document_id: str,
        chapter_index: int,
        *,
        mode: AudioMode,
        language: str,
        code_mix: bool = False,
        status: AudioJobStatus,
        progress: int = 0,
        error: str | None = None,
        track: ChapterAudioResponse | None = None,
    ) -> ChapterAudioJobResponse:
        now = _utc_now()
        norm_lang = language.lower()
        track_json = track.model_dump_json() if track is not None else None
        clamped = max(0, min(100, progress))
        with self._lock, self._connect() as conn:
            conn.execute(
                """
                INSERT INTO audio_jobs (
                    document_id, chapter_index, mode, language, code_mix,
                    status, progress, error, track_json, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(document_id, chapter_index, mode, language, code_mix) DO UPDATE SET
                    status = excluded.status,
                    progress = excluded.progress,
                    error = excluded.error,
                    track_json = COALESCE(excluded.track_json, audio_jobs.track_json),
                    updated_at = excluded.updated_at
                """,
                (
                    document_id,
                    chapter_index,
                    mode,
                    norm_lang,
                    1 if code_mix else 0,
                    status,
                    clamped,
                    error,
                    track_json,
                    now,
                ),
            )
            if status in {"queued", "generating"} and track is None:
                conn.execute(
                    """
                    UPDATE audio_jobs SET track_json = NULL
                    WHERE document_id = ? AND chapter_index = ? AND mode = ? AND language = ? AND code_mix = ?
                    """,
                    (document_id, chapter_index, mode, norm_lang, 1 if code_mix else 0),
                )
        if track is not None:
            self.save_chapter_audio(track)
        return ChapterAudioJobResponse(
            document_id=document_id,
            chapter_index=chapter_index,
            mode=mode,
            language=norm_lang,
            code_mix=code_mix,
            status=status,
            progress=clamped,
            error=error,
            track=track,
            updated_at=datetime.fromisoformat(now),
        )

    def get_audio_job(
        self,
        document_id: str,
        chapter_index: int,
        *,
        mode: AudioMode,
        language: str,
        code_mix: bool = False,
    ) -> ChapterAudioJobResponse | None:
        with self._lock, self._connect() as conn:
            row = conn.execute(
                """
                SELECT * FROM audio_jobs
                WHERE document_id = ? AND chapter_index = ? AND mode = ? AND language = ? AND code_mix = ?
                """,
                (document_id, chapter_index, mode, language.lower(), 1 if code_mix else 0),
            ).fetchone()
            if not row:
                return None
            track = (
                ChapterAudioResponse.model_validate_json(row["track_json"])
                if row["track_json"]
                else None
            )
            return ChapterAudioJobResponse(
                document_id=row["document_id"],
                chapter_index=int(row["chapter_index"]),
                mode=row["mode"],
                language=row["language"],
                code_mix=bool(row["code_mix"]),
                status=row["status"],
                progress=int(row["progress"]),
                error=row["error"],
                track=track,
                updated_at=datetime.fromisoformat(row["updated_at"]),
            )

    def upsert_comic_job(
        self,
        document_id: str,
        chapter_index: int,
        *,
        status: ComicGenerationStatus,
        style: ComicStyle,
        target_language: str,
        total_panels: int = 0,
        rendered_panels: int = 0,
        progress_percent: int = 0,
        comic: ComicChapter | None = None,
        error: str | None = None,
    ) -> ComicJobResponse:
        now = _utc_now()
        comic_json = comic.model_dump_json() if comic is not None else None
        with self._lock, self._connect() as conn:
            conn.execute(
                """
                INSERT INTO comic_chapters (
                    document_id, chapter_index, status, style, target_language,
                    total_panels, rendered_panels, progress_percent, comic_json, error, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(document_id, chapter_index) DO UPDATE SET
                    status = excluded.status,
                    style = excluded.style,
                    target_language = excluded.target_language,
                    total_panels = excluded.total_panels,
                    rendered_panels = excluded.rendered_panels,
                    progress_percent = excluded.progress_percent,
                    comic_json = COALESCE(excluded.comic_json, comic_chapters.comic_json),
                    error = excluded.error,
                    updated_at = excluded.updated_at
                """,
                (
                    document_id,
                    chapter_index,
                    status,
                    style,
                    target_language,
                    total_panels,
                    rendered_panels,
                    max(0, min(100, progress_percent)),
                    comic_json,
                    error,
                    now,
                ),
            )
            if status != "ready":
                # Keep stale comic hidden when regenerating a fresh chapter job.
                if status in {"queued", "planning_script"}:
                    conn.execute(
                        "UPDATE comic_chapters SET comic_json = NULL WHERE document_id = ? AND chapter_index = ?",
                        (document_id, chapter_index),
                    )
        return ComicJobResponse(
            document_id=document_id,
            chapter_index=chapter_index,
            status=status,
            style=style,
            target_language=target_language,
            total_panels=total_panels,
            rendered_panels=rendered_panels,
            progress_percent=max(0, min(100, progress_percent)),
            comic=comic,
            error=error,
            updated_at=datetime.fromisoformat(now),
        )

    def get_comic_job(self, document_id: str, chapter_index: int) -> ComicJobResponse | None:
        with self._lock, self._connect() as conn:
            row = conn.execute(
                "SELECT * FROM comic_chapters WHERE document_id = ? AND chapter_index = ?",
                (document_id, chapter_index),
            ).fetchone()
            if not row:
                return None
            comic = ComicChapter.model_validate_json(row["comic_json"]) if row["comic_json"] else None
            return ComicJobResponse(
                document_id=row["document_id"],
                chapter_index=row["chapter_index"],
                status=row["status"],
                style=row["style"],
                target_language=row["target_language"],
                total_panels=row["total_panels"],
                rendered_panels=row["rendered_panels"],
                progress_percent=row["progress_percent"],
                comic=comic,
                error=row["error"],
                updated_at=datetime.fromisoformat(row["updated_at"]),
            )

    @staticmethod
    def _row_to_summary(row: sqlite3.Row) -> DocumentSummary:
        return DocumentSummary(
            id=row["id"],
            title=row["title"],
            author=row["author"],
            source_type=row["source_type"],
            detected_language=row["detected_language"],
            total_pages=row["total_pages"],
            status=row["status"],
            cover_color=row["cover_color"],
            created_at=datetime.fromisoformat(row["created_at"]),
            stage=row["stage"],
            progress=float(row["reading_progress"]),
            current_chapter=row["current_chapter"],
            current_page=row["current_page"],
            total_chapters=row["total_chapters"],
            total_blocks=row["total_blocks"],
        )

    @staticmethod
    def _row_to_block(row: sqlite3.Row) -> ContentBlock:
        bbox_raw = json.loads(row["bbox_json"]) if row["bbox_json"] else None
        bbox = tuple(float(v) for v in bbox_raw) if isinstance(bbox_raw, list) and len(bbox_raw) == 4 else None
        citation_refs = json.loads(row["citation_refs_json"]) if row["citation_refs_json"] else []
        return ContentBlock(
            block_id=row["block_id"],
            chapter_index=row["chapter_index"],
            page_number=row["page_number"],
            type=row["type"],
            text=row["text"],
            bbox=bbox,  # type: ignore[arg-type]
            figure_url=row["figure_url"],
            citation_refs=[str(c) for c in citation_refs],
        )
