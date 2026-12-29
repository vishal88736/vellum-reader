"""Persist job submissions before handing orchestration to Inngest."""

from __future__ import annotations

import asyncio
import json
import logging
import sqlite3
import threading
import time
import uuid
from pathlib import Path

from fastapi import BackgroundTasks

logger = logging.getLogger(__name__)


class JobDispatcher:
    def __init__(self, app, client=None):
        self.app = app
        self.client = client
        self.db = app.state.settings.storage_dir / "jobs.db"
        self.execution_lock = threading.Lock()
        self._local_attempts: dict[str, int] = {}
        self._local_retry_after: dict[str, float] = {}
        self._max_local_attempts = 5
        with sqlite3.connect(self.db) as conn:
            conn.execute("""CREATE TABLE IF NOT EXISTS work_items (
                id TEXT PRIMARY KEY, kind TEXT NOT NULL, payload TEXT NOT NULL,
                generated INTEGER NOT NULL DEFAULT 0, completed INTEGER NOT NULL DEFAULT 0,
                sent INTEGER NOT NULL DEFAULT 0
            )""")

    async def submit(self, background: BackgroundTasks, kind: str, payload: dict) -> str:
        job_id = uuid.uuid4().hex
        with sqlite3.connect(self.db) as conn:
            conn.execute(
                "INSERT INTO work_items (id, kind, payload, sent) VALUES (?, ?, ?, ?)",
                (job_id, kind, json.dumps(payload), 1 if self.client is None else 0),
            )
        if self.client is None:
            if hasattr(self.app.state, "checkpoint"):
                await asyncio.to_thread(self._checkpoint_submission, payload["document_id"])
            background.add_task(self.execute, job_id)
        else:
            # The startup publisher also retries submissions after transport failures.
            try:
                await self.publish(job_id)
            except Exception:
                logger.warning("Job event submission deferred for %s", job_id)
        return job_id

    def _checkpoint_submission(self, document_id):
        with self.execution_lock:
            self.app.state.artifacts.publish_document(document_id)
            self.app.state.checkpoint()

    async def publish(self, job_id: str) -> None:
        import inngest

        await self.client.send(
            inngest.Event(id=job_id, name="vellum/job.requested", data={"job_id": job_id})
        )
        with sqlite3.connect(self.db) as conn:
            conn.execute("UPDATE work_items SET sent = 1 WHERE id = ?", (job_id,))

    def status(self) -> dict[str, int]:
        with sqlite3.connect(self.db) as conn:
            pending = conn.execute(
                "SELECT COUNT(*) FROM work_items WHERE completed = 0"
            ).fetchone()[0]
            unsent = conn.execute(
                "SELECT COUNT(*) FROM work_items WHERE completed = 0 AND sent = 0"
            ).fetchone()[0]
        return {"unfinished": pending, "awaiting_dispatch": unsent}

    def recover(self) -> None:
        store = self.app.state.document_store
        store.recover_interrupted_jobs()
        with sqlite3.connect(self.db) as conn:
            # Reuse the stable event ID so duplicate delivery is safe.
            conn.execute("UPDATE work_items SET sent = 0 WHERE completed = 0")
            rows = conn.execute(
                "SELECT kind, payload FROM work_items WHERE completed = 0 AND generated = 0"
            ).fetchall()
        for kind, raw in rows:
            payload = json.loads(raw)
            doc_id = payload["document_id"]
            if kind == "ingest":
                store.update_stage(doc_id, status="queued", stage="queued", progress_percent=0)
            elif kind == "comic":
                store.start_comic_job(
                    doc_id,
                    payload["chapter_index"],
                    style=payload["style"],
                    target_language=payload["target_language"],
                )
            elif kind == "audio":
                store.start_audio_job(
                    doc_id,
                    payload["chapter_index"],
                    mode=payload["mode"],
                    language=payload["language"],
                    code_mix=payload["code_mix"],
                )

    def handle_failure(self, job_id: str) -> None:
        """Handle exhausted Inngest retries without discarding generated files."""
        with self.execution_lock, sqlite3.connect(self.db) as conn:
            row = conn.execute(
                "SELECT kind, payload, generated FROM work_items WHERE id = ? AND completed = 0",
                (job_id,),
            ).fetchone()
            if not row:
                return
            kind, raw, generated = row
            if generated:
                # Resume only publication in the API's recovery loop.
                conn.execute("UPDATE work_items SET sent = 0 WHERE id = ?", (job_id,))
                return
            payload = json.loads(raw)
            store = self.app.state.document_store
            doc_id = payload["document_id"]
            failure = dict(status="failed", error="Processing failed after retries. Please retry.")
            if kind == "ingest":
                store.update_stage(doc_id, stage="failed", progress_percent=0, **failure)
            elif kind == "comic":
                store.upsert_comic_job(
                    doc_id, payload["chapter_index"], style=payload["style"],
                    target_language=payload["target_language"], **failure,
                )
            elif kind == "audio":
                store.upsert_audio_job(
                    doc_id, payload["chapter_index"], mode=payload["mode"],
                    language=payload["language"], code_mix=payload["code_mix"], **failure,
                )
            conn.execute("UPDATE work_items SET completed = 1 WHERE id = ?", (job_id,))

    async def run_pending(self) -> None:
        while True:
            now = time.monotonic()
            with sqlite3.connect(self.db) as conn:
                rows = conn.execute(
                    "SELECT id, generated FROM work_items WHERE completed = 0 AND sent = 0"
                ).fetchall()
            if not rows and hasattr(self.app.state, "checkpoint"):
                return
            for job_id, generated in rows:
                if now < self._local_retry_after.get(job_id, 0.0):
                    continue
                try:
                    if self.client is None or generated:
                        execution = asyncio.create_task(asyncio.to_thread(self.execute, job_id))
                        try:
                            await asyncio.shield(execution)
                        except asyncio.CancelledError:
                            await execution
                            raise
                        self._local_attempts.pop(job_id, None)
                        self._local_retry_after.pop(job_id, None)
                    else:
                        await self.publish(job_id)
                except Exception:
                    if self.client is None or generated:
                        attempts = self._local_attempts.get(job_id, 0) + 1
                        self._local_attempts[job_id] = attempts
                        if attempts >= self._max_local_attempts:
                            logger.error("Job %s paused after %d failed dispatch attempts; will retry on restart", job_id, attempts)
                            with sqlite3.connect(self.db) as conn:
                                conn.execute("UPDATE work_items SET sent = 1 WHERE id = ? AND completed = 0", (job_id,))
                            self._local_attempts.pop(job_id, None)
                            self._local_retry_after.pop(job_id, None)
                        else:
                            backoff = min(60.0, 5.0 * (2 ** (attempts - 1)))
                            self._local_retry_after[job_id] = time.monotonic() + backoff
                            logger.warning("Job %s failed (attempt %d/%d); retrying in %.0fs", job_id, attempts, self._max_local_attempts, backoff)
                    else:
                        logger.warning("Job %s will be retried by the publisher", job_id)
            await asyncio.sleep(5)

    def execute(self, job_id: str) -> dict:
        # Existing pipelines have mutable provider fallback state. Serialize jobs until
        # each pipeline owns a separate provider registry.
        with self.execution_lock:
            with sqlite3.connect(self.db) as conn:
                row = conn.execute(
                    "SELECT kind, payload, generated, completed FROM work_items WHERE id = ?",
                    (job_id,),
                ).fetchone()
            if row is None:
                raise ValueError("Unknown job")
            kind, raw, generated, completed = row
            if completed:
                return {"job_id": job_id, "completed": True}
            payload = json.loads(raw)
            if not generated:
                succeeded = self._generate(kind, payload)
                with sqlite3.connect(self.db) as conn:
                    conn.execute(
                        "UPDATE work_items SET generated = 1, completed = ? WHERE id = ?",
                        (not succeeded, job_id),
                    )
                if not succeeded:
                    if hasattr(self.app.state, "checkpoint"):
                        self.app.state.checkpoint()
                    return {"job_id": job_id, "completed": True, "failed": True}
            self.app.state.artifacts.publish_document(payload["document_id"])
            with sqlite3.connect(self.db) as conn:
                conn.execute("UPDATE work_items SET completed = 1 WHERE id = ?", (job_id,))
            if hasattr(self.app.state, "checkpoint"):
                self.app.state.checkpoint()
            return {"job_id": job_id, "completed": True}

    def _generate(self, kind: str, payload: dict) -> bool:
        from akshara_api.routes.comics import _run_comic_job
        from akshara_api.routes.documents import _run_ingestion_job
        from akshara_api.routes.voice import _run_audio_job

        state = self.app.state
        store = state.document_store
        document_id = payload["document_id"]
        if kind == "ingest":
            source_info = store.get_source_info(document_id)
            if source_info is None:
                logger.warning("Skipping ingest job for missing document %s", document_id)
                return False
            source_path, source_url, source_type = source_info
            path = state.artifacts.restore(Path(source_path)) if source_path else None
            _run_ingestion_job(
                store,
                state.ingestion_pipeline,
                document_id,
                source_type,
                source_path=path,
                source_url=source_url,
                language_hint=payload.get("language_hint"),
            )
            status = store.get_status(document_id)
            return status is not None and status.status == "ready"
        chapter_index = payload["chapter_index"]
        doc = store.get_document_summary(document_id)
        if doc is None:
            logger.warning("Skipping %s job for missing document %s", kind, document_id)
            return False
        blocks = [
            b
            for b in store.get_all_document_blocks(document_id)
            if b.chapter_index == chapter_index
        ]
        common = dict(
            document_id=document_id,
            document_title=doc.title,
            chapter_index=chapter_index,
            blocks=blocks,
        )
        if kind == "comic":
            _run_comic_job(
                store,
                state.comic_pipeline,
                **common,
                style=payload["style"],
                target_language=payload["target_language"],
                max_panels=payload["max_panels"],
            )
            job = store.get_comic_job(document_id, chapter_index)
            return job is not None and job.status == "ready"
        if kind == "audio":
            options = dict(
                mode=payload["mode"], language=payload["language"], code_mix=payload["code_mix"]
            )
            _run_audio_job(store, state.voice_pipeline, **common, **options)
            job = store.get_audio_job(document_id, chapter_index, **options)
            return job is not None and job.status == "ready"
        raise ValueError("Unknown job kind")


def configure_jobs(app):
    settings = app.state.settings
    if settings.job_backend == "local":
        return JobDispatcher(app)
    if not settings.inngest_event_key or not settings.inngest_signing_key:
        raise ValueError("INNGEST_EVENT_KEY and INNGEST_SIGNING_KEY are required")
    import inngest
    import inngest.fast_api

    client = inngest.Inngest(
        app_id="vellum-reader",
        event_key=settings.inngest_event_key,
        signing_key=settings.inngest_signing_key,
        is_production=True,
        logger=logger,
    )
    dispatcher = JobDispatcher(app, client)

    async def on_failure(ctx: inngest.Context):
        job_id = ctx.event.data["event"]["data"]["job_id"]
        await asyncio.to_thread(dispatcher.handle_failure, job_id)

    @client.create_function(
        on_failure=on_failure,
        fn_id="process-document-job",
        trigger=inngest.TriggerEvent(event="vellum/job.requested"),
        retries=2,
        concurrency=[inngest.Concurrency(limit=1)],
    )
    async def process_job(ctx: inngest.Context):
        async def execute():
            return await asyncio.to_thread(dispatcher.execute, ctx.event.data["job_id"])

        return await ctx.step.run("generate-and-store", execute)

    inngest.fast_api.serve(app, client, [process_job])
    return dispatcher
