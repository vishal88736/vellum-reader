import {
  AskAkshuResponseSchema,
  BlockDecodeResponseSchema,
  BlocksPageResponseSchema,
  ChapterAudioJobResponseSchema,
  ComicJobResponseSchema,
  DocumentListResponseSchema,
  DocumentStatusResponseSchema,
  PagePreviewResponseSchema,
  ProviderHealthResponseSchema,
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
  type TranscribeResponse,
  type TranslateBlockResponse,
  type UploadDocumentResponse,
} from "@akshara/schema";
import { colors } from "@akshara/tokens";

export const API_BASE_URL = (
  process.env.EXPO_PUBLIC_API_URL || "http://localhost:8000"
).replace(/\/$/, "");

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
    progress: 0.32,
    current_chapter: 0,
    current_page: 1,
    total_chapters: 1,
    total_blocks: 8,
  },
  {
    id: "sample_akshara_sanskrit",
    title: "अक्षर — Sound, Script & Clarity",
    author: "Classical Sanskrit Digest",
    source_type: "epub",
    detected_language: "sa",
    total_pages: 1,
    status: "ready",
    cover_color: colors.terracotta,
    created_at: "2026-12-18T14:30:00Z",
    stage: "ready",
    progress: 0.6,
    current_chapter: 0,
    current_page: 1,
    total_chapters: 1,
    total_blocks: 5,
  },
];

export const SAMPLE_BLOCKS: Record<string, ContentBlock[]> = {
  sample_attention: [
    {
      block_id: "ch01_p001",
      chapter_index: 0,
      page_number: 1,
      type: "heading",
      text: "Attention, Reflow, and Retention",
      bbox: [0.09, 0.08, 0.89, 0.14],
      figure_url: null,
      citation_refs: [],
    },
    {
      block_id: "ch01_p002",
      chapter_index: 0,
      page_number: 1,
      type: "paragraph",
      text: "Calm editorial typography lowers cognitive friction across long research papers and classic books. When multi-column PDFs are reflowed into a focused 65-character stream, reading speed and memory retention rise measurably [1].",
      bbox: [0.09, 0.17, 0.48, 0.31],
      figure_url: null,
      citation_refs: ["1"],
    },
    {
      block_id: "ch01_p003",
      chapter_index: 0,
      page_number: 1,
      type: "equation",
      text: "R(t) = e^(-t / S)",
      bbox: [0.09, 0.34, 0.48, 0.42],
      figure_url: null,
      citation_refs: [],
    },
    {
      block_id: "ch01_p004",
      chapter_index: 0,
      page_number: 1,
      type: "paragraph",
      text: "In the decay curve above, where R is retention score, t denotes time elapsed since last recall, and S represents memory stability strengthened by active questioning [2]. Tap any word here to inspect a bilingual translation and save it to your Vault.",
      bbox: [0.09, 0.45, 0.48, 0.59],
      figure_url: null,
      citation_refs: ["2"],
    },
    {
      block_id: "ch01_p005",
      chapter_index: 0,
      page_number: 1,
      type: "table",
      text: "| Layout | Line Height | Comprehension |\n| --- | --- | --- |\n| Raw 2-Col PDF | 1.15× | Baseline |\n| Reflow Latin | 1.55× | +18% |\n| Reflow Indic | 1.75× | +26% |",
      bbox: [0.53, 0.17, 0.91, 0.34],
      figure_url: null,
      citation_refs: [],
    },
    {
      block_id: "ch01_p006",
      chapter_index: 0,
      page_number: 1,
      type: "figure",
      text: "Figure 1.1 — Editorial focus beam highlighting a single paragraph while muting peripheral blocks.",
      bbox: [0.53, 0.38, 0.91, 0.58],
      figure_url: null,
      citation_refs: [],
    },
    {
      block_id: "ch01_p007",
      chapter_index: 0,
      page_number: 2,
      type: "quote",
      text: "To read well is to listen twice: once to the author's words, and once to the quiet geometry of the page.",
      bbox: [0.12, 0.14, 0.88, 0.25],
      figure_url: null,
      citation_refs: [],
    },
    {
      block_id: "ch01_p008",
      chapter_index: 0,
      page_number: 2,
      type: "footnote",
      text: "1. Line-height 1.75× preserves Devanagari matras, chandrabindu, and anusvara clearance across display densities.",
      bbox: [0.09, 0.84, 0.86, 0.91],
      figure_url: null,
      citation_refs: [],
    },
  ],
  sample_akshara_sanskrit: [
    {
      block_id: "ch01_p001",
      chapter_index: 0,
      page_number: 1,
      type: "heading",
      text: "अक्षर — न क्षरति इति अक्षरः",
      bbox: [0.1, 0.1, 0.9, 0.18],
      figure_url: null,
      citation_refs: [],
    },
    {
      block_id: "ch01_p002",
      chapter_index: 0,
      page_number: 1,
      type: "paragraph",
      text: "संस्कृत वाङ्मय में अक्षर का अर्थ है वह ध्वनि अथवा ज्ञान जो समय के साथ नष्ट न हो। पठन की स्पष्टता और स्थिर ध्यान से स्मृति गहरी होती है।",
      bbox: [0.1, 0.22, 0.9, 0.36],
      figure_url: null,
      citation_refs: [],
    },
    {
      block_id: "ch01_p003",
      chapter_index: 0,
      page_number: 1,
      type: "quote",
      text: "विद्यया अमृतम् अश्नुते — Through living knowledge, one tastes what endures beyond the moment.",
      bbox: [0.12, 0.4, 0.88, 0.52],
      figure_url: null,
      citation_refs: [],
    },
    {
      block_id: "ch01_p004",
      chapter_index: 0,
      page_number: 1,
      type: "paragraph",
      text: "Tap any word or sentence above to translate between Devanagari and English, or toggle the Ink Night theme in the AA sheet for quiet late-evening reading.",
      bbox: [0.1, 0.56, 0.9, 0.69],
      figure_url: null,
      citation_refs: [],
    },
    {
      block_id: "ch01_p005",
      chapter_index: 0,
      page_number: 1,
      type: "footnote",
      text: "Note: Indic typography defaults to 1.75× line-height so upper and lower diacritics never collide.",
      bbox: [0.1, 0.83, 0.88, 0.9],
      figure_url: null,
      citation_refs: [],
    },
  ],
};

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
    const resp = await fetch(`${API_BASE_URL}/v1/documents`);
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const parsed = DocumentListResponseSchema.parse(await resp.json());
    return parsed.items;
  } catch {
    return [];
  }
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
  const resp = await fetch(`${API_BASE_URL}/v1/documents/upload`, {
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
  const resp = await fetch(`${API_BASE_URL}/v1/documents/${documentId}/status`);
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
    const resp = await fetch(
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

  const resp = await fetch(`${API_BASE_URL}/v1/documents/${documentId}/page/${pageNumber}`);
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
  const isSample = params.documentId.startsWith("sample_");
  if (!isSample) {
    try {
      const resp = await fetch(
        `${API_BASE_URL}/v1/documents/${params.documentId}/translate-block`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            block_id: params.blockId,
            selection: params.selection,
            target_language: params.targetLanguage,
            source_language: params.sourceLanguage ?? null,
          }),
        },
      );
      if (resp.ok) {
        return TranslateBlockResponseSchema.parse(await resp.json());
      }
    } catch {
      // Fall through to deterministic offline glossary preview.
    }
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
  const step = Math.max(1, Math.ceil(blocks.length / 6));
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
  const resp = await fetch(
    `${API_BASE_URL}/v1/documents/${params.documentId}/chapters/${params.chapterIndex}/comic`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        style: params.style,
        target_language: params.targetLanguage,
        max_panels: params.maxPanels ?? 6,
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
  const resp = await fetch(
    `${API_BASE_URL}/v1/documents/${documentId}/chapters/${chapterIndex}/comic`,
  );
  if (resp.status === 404) return null;
  if (!resp.ok) throw new Error(`Failed to fetch comic status (HTTP ${resp.status})`);
  return ComicJobResponseSchema.parse(await resp.json());
}

export async function fetchProviderHealth(): Promise<ProviderHealthResponse> {
  const resp = await fetch(`${API_BASE_URL}/v1/health/providers`);
  if (!resp.ok) throw new Error(`Provider health check failed (HTTP ${resp.status})`);
  return ProviderHealthResponseSchema.parse(await resp.json());
}

export async function decodeFormulaBlock(
  documentId: string,
  blockId: string,
): Promise<BlockDecodeResponse> {
  const resp = await fetch(
    `${API_BASE_URL}/v1/documents/${documentId}/blocks/${blockId}/decode`,
    { method: "POST" },
  );
  if (!resp.ok) throw new Error(`Formula decode failed (HTTP ${resp.status})`);
  return BlockDecodeResponseSchema.parse(await resp.json());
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

  const resp = await fetch(`${API_BASE_URL}/v1/documents/${documentId}/transcribe`, {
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
  onProgress?: (job: ChapterAudioJobResponse) => void;
}): Promise<ChapterAudioResponse> {
  const postResp = await fetch(
    `${API_BASE_URL}/v1/documents/${params.documentId}/chapters/${params.chapterIndex}/audio`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mode: params.mode,
        language: params.language,
        code_mix: params.codeMix,
      }),
    },
  );
  if (!postResp.ok) throw new Error(`Audio synthesis failed (HTTP ${postResp.status})`);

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

  for (let attempt = 0; attempt < 60; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, delayMs));
    delayMs = Math.min(1800, Math.round(delayMs * 1.35));

    const pollResp = await fetch(
      `${API_BASE_URL}/v1/documents/${params.documentId}/chapters/${params.chapterIndex}/audio?${query}`,
    );
    if (!pollResp.ok) {
      if (pollResp.status === 404) continue;
      throw new Error(`Audio status check failed (HTTP ${pollResp.status})`);
    }
    const job = ChapterAudioJobResponseSchema.parse(await pollResp.json());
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
  if (!isSampleDocument(params.documentId)) {
    try {
      const resp = await fetch(`${API_BASE_URL}/v1/documents/${params.documentId}/ask`, {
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
    } catch {
      // Fall through to grounded local answer.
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
