import { apiFetch, apiRoot, clientId } from "./account";
import {storyDocuments,storyBlocks} from "./stories";
import sampleBlocks from "../../api/services/sample_blocks.json";
import {
  AskAkshuResponseSchema,
  BlockDecodeResponseSchema,
  BlocksPageResponseSchema,
  ChapterAudioJobResponseSchema,
  ComicJobResponseSchema,
  ContentBlockSchema,
  DocumentListResponseSchema,
  DocumentStatusResponseSchema,
  PagePreviewResponseSchema,
  ProviderHealthResponseSchema,
  SimulateBlockResponseSchema,
  TranscribeResponseSchema,
  TranslateBlockResponseSchema,
  UploadDocumentResponseSchema,
  type AskAkshuResponse,
  type AudioMode,
  type BlockDecodeResponse,
  type ChapterAudioJobResponse,
  type ChapterAudioResponse,
  type ComicChapter,
  type ComicJobResponse,
  type ComicStyle,
  type ContentBlock,
  type DocumentStatusResponse,
  type DocumentSummary,
  type PagePreviewResponse,
  type ProviderHealthResponse,
  type SimulateBlockResponse,
  type TranscribeResponse,
  type TranslateBlockResponse,
  type UploadDocumentResponse,
} from "@akshara/schema";
import { colors } from "@akshara/tokens";
import { toTranslateBcp47 } from "@/lib/languages";

export const API_BASE_URL = apiRoot;

export function absoluteApiUrl(path: string): string {
  if (path.startsWith("http://") || path.startsWith("https://")) return path;
  return `${API_BASE_URL}${path.startsWith("/") ? "" : "/"}${path}`;
}

/** Curated offline sample documents so every Reflow Reader feature works immediately with zero backend required. */
export const SAMPLE_DOCUMENTS: DocumentSummary[] = [
  {
    id: "sample_attention",
    title: "Attention & Long-Form Memory",
    author: "Akshara Editorial Lab",
    source_type: "pdf",
    detected_language: "en",
    total_pages: 2,
    status: "ready",
    cover_color: colors.teal,
    created_at: "2026-12-20T09:00:00Z",
    stage: "ready",
    progress: clientId ? 0 : 0.32,
    current_chapter: 0,
    current_page: 1,
    total_chapters: 1,
    total_blocks: 8,
  },
  ...storyDocuments.slice(0, 2),
];

export const SAMPLE_BLOCKS: Record<string, ContentBlock[]> = Object.fromEntries(
  Object.entries({...sampleBlocks,...storyBlocks}).map(([id, blocks]) => [id, ContentBlockSchema.array().parse(blocks)]),
);

const OFFLINE_WORD_TRANSLATIONS: Record<string, Record<string, string>> = {
  hi: {
    attention: "ध्यान",
    reflow: "पुनर्विन्यास",
    retention: "स्मृति-धारण",
    memory: "स्मृति",
    reading: "पठन",
    clarity: "स्पष्टता",
    typography: "मुद्रण-शैली",
    knowledge: "ज्ञान",
    stability: "स्थिरता",
    editorial: "संपादकीय",
  },
  sa: {
    attention: "अवधानम्",
    memory: "स्मृतिः",
    reading: "पठनम्",
    clarity: "स्पष्टता",
    knowledge: "विद्या",
  },
  ta: {
    attention: "கவனம்",
    memory: "நினைவாற்றல்",
    reading: "வாசிப்பு",
    clarity: "தெளிவு",
    knowledge: "அறிவு",
  },
  en: {
    अक्षर: "imperishable syllable / letter",
    अक्षरः: "that which does not decay",
    क्षरति: "fades or perishes",
    ध्यान: "focused attention",
    स्मृति: "memory / recall",
    पठन: "reading",
    ज्ञान: "knowledge",
    स्पष्टता: "clarity",
    अमृतम्: "immortality / enduring truth",
  },
};

export async function fetchDocuments(): Promise<DocumentSummary[]> {
  try {
    const resp = await apiFetch(`${API_BASE_URL}/v1/documents`);
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const parsed = DocumentListResponseSchema.parse(await resp.json());
    return parsed.items;
  } catch {
    return [];
  }
}

export async function deleteUpload(id: string) {
  const result = await apiFetch(API_BASE_URL + "/v1/documents/" + encodeURIComponent(id), {method:"DELETE"});
  if (!result.ok && result.status !== 404) throw new Error(result.status === 409 ? "Processing is still running. Try again shortly." : "Could not delete this book.");
}

export async function uploadDocumentFile(params: {
  uri: string;
  name: string;
  mimeType?: string;
  file?: File;
}): Promise<UploadDocumentResponse> {
  const form = new FormData();
  if (params.file) {
    form.append("file", params.file);
  } else {
    form.append("file", {
      uri: params.uri,
      name: params.name,
      type: params.mimeType || "application/octet-stream",
    } as unknown as Blob);
  }
  const resp = await apiFetch(`${API_BASE_URL}/v1/documents/upload`, {
    method: "POST",
    body: form,
  });
  if (!resp.ok) {
    const detail = await resp.text().catch(() => "Upload failed");
    throw new Error(detail || `Upload failed (HTTP ${resp.status})`);
  }
  return UploadDocumentResponseSchema.parse(await resp.json());
}

export async function fetchDocumentStatus(documentId: string): Promise<DocumentStatusResponse> {
  const resp = await apiFetch(`${API_BASE_URL}/v1/documents/${documentId}/status`);
  if (!resp.ok) throw new Error(`Status check failed (HTTP ${resp.status})`);
  return DocumentStatusResponseSchema.parse(await resp.json());
}

export async function fetchDocumentBlocks(
  documentId: string,
  chapter = 0,
  page = 1,
  pageSize = 100,
): Promise<ContentBlock[]> {
  const sample = SAMPLE_BLOCKS[documentId];
  if (sample) return sample;

  const items: ContentBlock[] = [];
  let currentPage = page;
  let totalPages = page;
  do {
    const resp = await apiFetch(
      `${API_BASE_URL}/v1/documents/${documentId}/blocks?chapter=${chapter}&page=${currentPage}&page_size=${pageSize}`,
    );
    if (!resp.ok) throw new Error(`Failed to fetch blocks (HTTP ${resp.status})`);
    const parsed = BlocksPageResponseSchema.parse(await resp.json());
    items.push(...parsed.items);
    totalPages = parsed.total_pages;
    currentPage += 1;
  } while (currentPage <= totalPages);
  return items;
}

export async function translateStoredBlock(documentId:string,blockId:string,language:string,signal:AbortSignal) {
  const response = await apiFetch(API_BASE_URL + "/v1/documents/" + documentId + "/translate-block", {
    method:"POST", signal, headers:{"Content-Type":"application/json"},
    body:JSON.stringify({block_id:blockId,target_language:toTranslateBcp47(language)})
  });
  if (!response.ok) throw new Error("Translation failed");
  const result = TranslateBlockResponseSchema.parse(await response.json());
  if(result.fallback_used || !result.translated_text.trim()) throw new Error("Translation unavailable");
  return result.translated_text;
}

export async function fetchBookForOffline(doc: DocumentSummary): Promise<ContentBlock[]> {
  const blocks: ContentBlock[] = [];
  for (let i = 0; i < Math.max(1, doc.total_chapters); i++) {
    blocks.push(...await fetchDocumentBlocks(doc.id, i, 1, 200));
  }
  if (!blocks.length || (doc.total_blocks && blocks.length !== doc.total_blocks)) {
    throw new Error("Book download incomplete. Wait for processing to finish and retry.");
  }
  return blocks;
}

export async function fetchPagePreview(
  documentId: string,
  pageNumber: number,
): Promise<PagePreviewResponse> {
  const sample = SAMPLE_BLOCKS[documentId];
  if (sample) {
    const onPage = sample.filter((b) => b.page_number === pageNumber && b.bbox !== null);
    return {
      document_id: documentId,
      page_number: pageNumber,
      image_url: "",
      width: 612,
      height: 792,
      blocks: onPage.map((b) => ({
        block_id: b.block_id,
        type: b.type,
        bbox: b.bbox!,
        text_preview: b.text.slice(0, 120),
      })),
    };
  }

  const resp = await apiFetch(`${API_BASE_URL}/v1/documents/${documentId}/page/${pageNumber}`);
  if (!resp.ok) throw new Error(`Page preview unavailable (HTTP ${resp.status})`);
  return PagePreviewResponseSchema.parse(await resp.json());
}

export async function translateBlockSelection(params: {
  documentId: string;
  blockId: string;
  selection: string;
  sourceLanguage?: string;
  targetLanguage: string;
}): Promise<TranslateBlockResponse> {
  try {
    const srcNorm =
      params.sourceLanguage && params.sourceLanguage.trim().toLowerCase() !== "und"
        ? toTranslateBcp47(params.sourceLanguage)
        : null;
    const tgtNorm = toTranslateBcp47(params.targetLanguage);
    const payload =
      params.selection.length > 500
        ? {
            block_id: params.blockId,
            text: params.selection.slice(0, 4000),
            target_language: tgtNorm,
            source_language: srcNorm,
          }
        : {
            block_id: params.blockId,
            selection: params.selection,
            target_language: tgtNorm,
            source_language: srcNorm,
          };
    const resp = await apiFetch(
      `${API_BASE_URL}/v1/documents/${params.documentId}/translate-block`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      },
    );
    if (resp.ok) {
      return TranslateBlockResponseSchema.parse(await resp.json());
    }
    if (resp.status === 400 || clientId) {
      const errBody = await resp.json().catch(() => null);
      const detail =
        errBody && typeof errBody.detail === "string"
          ? errBody.detail
          : `Unsupported translation request (HTTP 400).`;
      throw new Error(detail);
    }
  } catch (err) {
    if (err instanceof Error && err.message && !err.message.includes("fetch")) {
      throw err;
    }
    // Fall through to deterministic offline glossary preview when API is unreachable.
  }

  const cleanKey = params.selection.replace(/[.,;:!?'"()\[\]।—–]/g, "").trim().toLowerCase();
  const dict = OFFLINE_WORD_TRANSLATIONS[params.targetLanguage] ?? {};
  const srcLang = params.sourceLanguage ?? (/[\u0900-\u097F]/.test(params.selection) ? "sa" : "en");
  const hit = dict[cleanKey];

  return {
    document_id: params.documentId,
    block_id: params.blockId,
    source_text: params.selection,
    translated_text:
      hit ?? (srcLang === params.targetLanguage ? params.selection : `[${params.targetLanguage.toUpperCase()}] ${params.selection}`),
    source_language: srcLang,
    target_language: params.targetLanguage,
    provider: "offline-fallback",
    fallback_used: true,
    note: hit
      ? "Local glossary match — connect apps/api with SARVAM_API_KEY for full neural translation."
      : "Offline preview — connect apps/api with SARVAM_API_KEY for full sentence translation.",
  };
}

export function isSampleDocument(documentId: string): boolean {
  return documentId in SAMPLE_BLOCKS;
}

const COMIC_STYLE_NOTES: Record<ComicStyle, string> = {
  editorial_ink:
    "New Yorker editorial ink illustration on warm parchment with thick charcoal linework and flat teal/terracotta/gold accents.",
  webtoon:
    "Clean vertical webtoon illustration with sunlit soft wash, expressive ink silhouettes, and dynamic framing.",
  whiteboard:
    "Minimalist studio whiteboard explainer sketch with crisp hand-drawn marker nodes and gold highlights.",
};

export function buildSampleComicChapter(params: {
  documentId: string;
  documentTitle: string;
  chapterIndex: number;
  blocks: ContentBlock[];
  style: ComicStyle;
  targetLanguage: string;
}): ComicChapter {
  const { documentId, documentTitle, chapterIndex, blocks, style, targetLanguage } = params;
  const groups: ContentBlock[][] = [];
  const step = Math.max(1, Math.ceil(Math.sqrt(blocks.length)));
  for (let i = 0; i < blocks.length; i += step) {
    groups.push(blocks.slice(i, i + step));
  }

  return {
    document_id: documentId,
    chapter_index: chapterIndex,
    style,
    target_language: targetLanguage,
    continuity_bible: {
      setting_style: COMIC_STYLE_NOTES[style],
      color_palette: [colors.parchment, colors.teal, colors.terracotta, colors.gold, colors.ink],
      entities: [
        {
          name: "Reader",
          role: "Curious protagonist",
          visual_description: "Deep teal coat (#1D4D4F) carrying a cream notebook.",
          palette_hex: colors.teal,
        },
        {
          name: "Guide",
          role: "Editorial narrator",
          visual_description: "Terracotta scarf (#C85A32) with gold round spectacles.",
          palette_hex: colors.terracotta,
        },
        {
          name: "Insight Motif",
          role: "Key idea anchor",
          visual_description: "Gold corner diamond (#E8B655) radiating focus lines.",
          palette_hex: colors.gold,
        },
      ],
      summary: `Locked visual continuity for "${documentTitle}" (${style}).`,
    },
    panels: groups.map((grp, idx) => {
      const primary = grp[0]!;
      const isInsight = grp.some(
        (b) =>
          b.type === "equation" ||
          b.type === "quote" ||
          /\b(?:measurable|clarity|memory|retention|endures)\b|अक्षर|अमृत/i.test(b.text),
      );
      const trimmed =
        primary.type === "table"
          ? "Side-by-side layout comparison across reading line-heights."
          : primary.text.length > 125
            ? `${primary.text.slice(0, 122).trim()}…`
            : primary.text;
      const caption =
        targetLanguage !== "en" && !/[\u0900-\u097F]/.test(trimmed)
          ? `[${targetLanguage.toUpperCase()}] ${trimmed}`
          : trimmed;
      const dialogue =
        primary.type === "equation"
          ? [
              { speaker: "Guide", line: "Notice how every symbol locks together here." },
              { speaker: "Reader", line: `${primary.text} explains the whole decay curve!` },
            ]
          : primary.type === "table"
            ? [{ speaker: "Guide", line: "Reflowed 1.75× Indic spacing lifts comprehension by +26%." }]
            : isInsight
              ? [{ speaker: "Reader", line: "That's the key insight worth saving to my Vault!" }]
              : grp[1]
                ? [{ speaker: "Guide", line: grp[1].text.length > 96 ? `${grp[1].text.slice(0, 93).trim()}…` : grp[1].text }]
                : [{ speaker: "Reader", line: "Reading slowly keeps the thread crystal clear." }];

      return {
        panel_id: `ch${String(chapterIndex + 1).padStart(2, "0")}_panel_${String(idx + 1).padStart(2, "0")}`,
        source_block_ids: grp.map((b) => b.block_id),
        scene_prompt: `${COMIC_STYLE_NOTES[style]} Panel ${idx + 1} grounded in ${primary.block_id}.`,
        caption,
        dialogue,
        is_twist_or_key_insight: isInsight,
        image_url: `sample://${style}/${idx + 1}`,
      };
    }),
  };
}

export async function triggerComicGeneration(params: {
  documentId: string;
  chapterIndex: number;
  style: ComicStyle;
  targetLanguage: string;
  maxPanels?: number;
}): Promise<ComicJobResponse> {
  const resp = await apiFetch(
    `${API_BASE_URL}/v1/documents/${params.documentId}/chapters/${params.chapterIndex}/comic`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        style: params.style,
        target_language: params.targetLanguage,
        max_panels: params.maxPanels,
      }),
    },
  );
  if (!resp.ok) throw new Error(`Comic generation failed (HTTP ${resp.status})`);
  return ComicJobResponseSchema.parse(await resp.json());
}

export async function fetchComicJob(
  documentId: string,
  chapterIndex: number,
): Promise<ComicJobResponse | null> {
  const resp = await apiFetch(
    `${API_BASE_URL}/v1/documents/${documentId}/chapters/${chapterIndex}/comic`,
  );
  if (resp.status === 404) return null;
  if (!resp.ok) throw new Error(`Failed to fetch comic status (HTTP ${resp.status})`);
  return ComicJobResponseSchema.parse(await resp.json());
}

export async function fetchProviderHealth(): Promise<ProviderHealthResponse> {
  const resp = await apiFetch(`${API_BASE_URL}/v1/health/providers`);
  if (!resp.ok) throw new Error(`Provider health check failed (HTTP ${resp.status})`);
  return ProviderHealthResponseSchema.parse(await resp.json());
}

export async function decodeFormulaBlock(
  documentId: string,
  blockId: string,
): Promise<BlockDecodeResponse> {
  const resp = await apiFetch(
    `${API_BASE_URL}/v1/documents/${documentId}/blocks/${blockId}/decode`,
    { method: "POST" },
  );
  if (resp.status === 422) throw new Error("Incomplete formula");
  if (!resp.ok) throw new Error(`Formula decode failed (HTTP ${resp.status})`);
  return BlockDecodeResponseSchema.parse(await resp.json());
}

export async function simulateBlockDiagram(
  documentId: string,
  blockId: string,
  language: string,
): Promise<SimulateBlockResponse> {
  const resp = await apiFetch(
    `${API_BASE_URL}/v1/documents/${documentId}/blocks/${blockId}/simulate`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ language: toTranslateBcp47(language) }),
    },
  );
  if (!resp.ok) {
    let detail = "";
    try {
      const body = await resp.json();
      if (typeof body?.detail === "string") detail = body.detail;
    } catch {
      // non-JSON proxy/gateway error
    }
    throw new Error(detail || `Simulation failed (HTTP ${resp.status})`);
  }
  return SimulateBlockResponseSchema.parse(await resp.json());
}

export async function transcribeDocumentAudio(
  documentId: string,
  fileOrBlob: Blob | File | { uri: string; name: string; type: string },
  languageHint?: string,
): Promise<TranscribeResponse> {
  const form = new FormData();
  if (typeof Blob !== "undefined" && fileOrBlob instanceof Blob) {
    const ext = fileOrBlob.type.includes("wav")
      ? "wav"
      : fileOrBlob.type.includes("mp4") || fileOrBlob.type.includes("m4a")
        ? "m4a"
        : fileOrBlob.type.includes("mpeg") || fileOrBlob.type.includes("mp3")
          ? "mp3"
          : "webm";
    const filename =
      typeof File !== "undefined" && fileOrBlob instanceof File
        ? fileOrBlob.name
        : `ask.${ext}`;
    form.append("file", fileOrBlob, filename);
  } else {
    form.append("file", fileOrBlob as unknown as Blob);
  }
  if (languageHint) {
    form.append("language_hint", languageHint);
  }

  const resp = await apiFetch(`${API_BASE_URL}/v1/documents/${documentId}/transcribe`, {
    method: "POST",
    body: form,
  });
  if (!resp.ok) {
    const detail = await resp.text().catch(() => "Transcription failed");
    throw new Error(detail || `Transcription failed (HTTP ${resp.status})`);
  }
  return TranscribeResponseSchema.parse(await resp.json());
}

export async function generateChapterAudio(params: {
  documentId: string;
  chapterIndex: number;
  mode: AudioMode;
  language: string;
  codeMix: boolean;
  signal?: AbortSignal;
  onProgress?: (job: ChapterAudioJobResponse) => void;
}): Promise<ChapterAudioResponse> {
  const postResp = await apiFetch(
    `${API_BASE_URL}/v1/documents/${params.documentId}/chapters/${params.chapterIndex}/audio`,
    {
      signal: params.signal,
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mode: params.mode,
        language: params.language,
        code_mix: params.codeMix,
      }),
    },
  );
  if (!postResp.ok) {
    let detail = "";
    try {
      const body = await postResp.json();
      if (typeof body?.detail === "string") detail = body.detail;
    } catch {
      // non-JSON proxy/gateway error
    }
    throw new Error(detail || `Audio synthesis failed (HTTP ${postResp.status})`);
  }

  const initial = ChapterAudioJobResponseSchema.parse(await postResp.json());
  params.onProgress?.(initial);

  if (initial.status === "ready" && initial.track) {
    return {
      ...initial.track,
      fallback_used: initial.track.fallback_used ?? initial.fallback_used ?? false,
    };
  }
  if (initial.status === "failed") {
    throw new Error(initial.error || "Audio synthesis failed.");
  }

  const query = `mode=${encodeURIComponent(params.mode)}&language=${encodeURIComponent(params.language)}&code_mix=${params.codeMix ? "true" : "false"}`;
  let delayMs = 350;

  // A book chapter can take many minutes. Only time out a stalled job.
  let lastProgressAt = Date.now();
  let previousUpdate = initial.updated_at;
  while (Date.now() - lastProgressAt < 10 * 60_000) {
    await new Promise((resolve) => setTimeout(resolve, delayMs));
    delayMs = Math.min(1800, Math.round(delayMs * 1.35));

    const pollResp = await apiFetch(
      `${API_BASE_URL}/v1/documents/${params.documentId}/chapters/${params.chapterIndex}/audio?${query}`,
      { signal: params.signal },
    );
    if (!pollResp.ok) {
      if (pollResp.status === 404) continue;
      throw new Error(`Audio status check failed (HTTP ${pollResp.status})`);
    }
    const job = ChapterAudioJobResponseSchema.parse(await pollResp.json());
    if (job.updated_at !== previousUpdate) {
      lastProgressAt = Date.now();
      previousUpdate = job.updated_at;
    }
    params.onProgress?.(job);

    if (job.status === "ready" && job.track) {
      return {
        ...job.track,
        fallback_used: job.track.fallback_used ?? job.fallback_used ?? false,
      };
    }
    if (job.status === "failed") {
      throw new Error(job.error || "Audio synthesis failed.");
    }
  }

  throw new Error("Audio synthesis timed out.");
}

export async function askAkshuQuestion(params: {
  documentId: string;
  question: string;
  activeBlockId: string | null;
  blocks: ContentBlock[];
  documentTitle: string;
  language: string;
  codeMix: boolean;
}): Promise<AskAkshuResponse> {
  const isBrowserOffline =
    typeof navigator !== "undefined" && navigator.onLine === false;
  if (!isBrowserOffline) {
    try {
      const resp = await apiFetch(`${API_BASE_URL}/v1/documents/${params.documentId}/ask`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: params.question,
          active_block_id: params.activeBlockId,
          language: params.language,
          code_mix: params.codeMix,
        }),
      });
      if (resp.ok) {
        return AskAkshuResponseSchema.parse(await resp.json());
      }
      if (clientId) throw new Error("Akshu could not answer. Please retry.");
    } catch (err) {
      if (clientId) throw err;
    }
  }

  const tokens = params.question
    .toLowerCase()
    .split(/[^a-z0-9\u0900-\u097f]+/)
    .filter((t) => t.length >= 3);
  const scored = params.blocks
    .map((blk) => ({
      blk,
      score: tokens.filter((t) => blk.text.toLowerCase().includes(t)).length,
    }))
    .sort((a, b) => b.score - a.score);
  const best =
    (scored[0]?.score ?? 0) > 0
      ? scored[0]!.blk
      : params.blocks.find((b) => b.block_id === params.activeBlockId) ?? params.blocks[0];

  const cited = best ? [best.block_id] : [];
  const excerpt = best ? best.text.replace(/\s+/g, " ").trim().slice(0, 200) : "";
  const answer = best
    ? params.codeMix
      ? `'${params.documentTitle}' (${best.block_id}, p.${best.page_number}) ke mutabik: ${excerpt}`
      : `Grounded in '${params.documentTitle}' (${best.block_id}, p.${best.page_number}): ${excerpt}`
    : `No passage found in '${params.documentTitle}'.`;

  return {
    document_id: params.documentId,
    active_block_id: params.activeBlockId,
    question: params.question,
    answer_text: answer,
    cited_block_ids: cited,
    audio_url: `sample://qa/${params.documentId}/${Date.now()}`,
    duration_ms: 3400,
    provider: "offline-sample",
  };
}

export async function fetchOutline(documentId: string): Promise<{research:boolean;labels:Record<number,string>}> {
  const response = await apiFetch(API_BASE_URL + "/v1/documents/" + encodeURIComponent(documentId) + "/outline");
  if (!response.ok) throw new Error("Outline unavailable");
  return response.json();
}

// Block IDs encode one-based sections while the API uses zero-based indexes.
export function sourceChapter(blockId: string) {
  const match = /^ch(\d{2,})_p\d{3,}$/.exec(blockId);
  return match && Number(match[1]) > 0 ? Number(match[1]) - 1 : undefined;
}

export async function fetchSourceBlock(documentId: string, blockId: string, signal: AbortSignal) {
  const resp = await apiFetch(
    `${API_BASE_URL}/v1/documents/${encodeURIComponent(documentId)}/blocks/${encodeURIComponent(blockId)}`,
    { signal },
  );
  if (!resp.ok) throw new Error("Could not load the source passage.");
  return ContentBlockSchema.parse(await resp.json());
}

export async function searchDocument(documentId: string, query: string, offset: number, signal: AbortSignal) {
  const response = await apiFetch(`${API_BASE_URL}/v1/documents/${encodeURIComponent(documentId)}/search?offset=${offset}`, {
    method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify({query}), signal,
  });
  if (!response.ok) throw new Error("Search unavailable");
  return ContentBlockSchema.array().parse(await response.json());
}
