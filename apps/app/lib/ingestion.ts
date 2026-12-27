import { fetchDocuments, fetchDocumentStatus } from "./api";
import { useAksharaStore } from "./store";

// An upload can wait behind another job. Keep watching while the server responds.
export async function monitorUpload(documentId: string) {
  const current = () => useAksharaStore.getState().uploadJob.documentId === documentId;
  let failures = 0;
  let delay = 750;
  while (current()) {
    await new Promise((resolve) => setTimeout(resolve, delay));
    if (!current()) return;
    const store = useAksharaStore.getState();
    try {
      const status = await fetchDocumentStatus(documentId);
      if (!current()) return;
      failures = 0;
      store.setUploadJob({
        stage: status.stage,
        progressPercent: status.progress_percent,
        error: status.error,
      });
      if (status.status === "failed") return;
      if (status.status === "ready") {
        const docs = await fetchDocuments();
        if (!current()) return;
        if (docs.length) store.setDocuments(docs);
        else {
          const doc = useAksharaStore.getState().documents.find((d) => d.id === documentId);
          if (doc) store.upsertDocument({
            ...doc, stage: "ready", status: "ready", total_pages: status.total_pages,
            total_chapters: status.total_chapters, total_blocks: status.total_blocks,
          });
        }
        store.resetUploadJob();
        return;
      }
      delay = Math.min(3000, delay + 250);
    } catch {
      if (++failures >= 5 && current()) {
        store.setUploadJob({
          stage: "failed",
          error: "Lost connection to the reader. Check your library before uploading again.",
        });
        return;
      }
    }
  }
}
