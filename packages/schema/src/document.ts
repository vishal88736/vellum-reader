import { z } from "zod";

export const SourceTypeSchema = z.enum(["pdf", "epub", "url", "scan"]);
export type SourceType = z.infer<typeof SourceTypeSchema>;

export const DocumentStatusSchema = z.enum(["queued", "parsing", "ready", "failed"]);
export type DocumentStatus = z.infer<typeof DocumentStatusSchema>;

export const ProcessingStageSchema = z.enum([
  "queued",
  "parsing_layout",
  "cleaning_blocks",
  "rendering_previews",
  "ready",
  "failed",
]);
export type ProcessingStage = z.infer<typeof ProcessingStageSchema>;

export const ContentBlockTypeSchema = z.enum([
  "heading",
  "paragraph",
  "equation",
  "table",
  "figure",
  "quote",
  "footnote",
]);
export type ContentBlockType = z.infer<typeof ContentBlockTypeSchema>;

const unitCoord = z.number().finite().min(0).max(1);

export const BBoxSchema = z
  .tuple([unitCoord, unitCoord, unitCoord, unitCoord])
  .refine(([x0, y0, x1, y1]) => x0 <= x1 && y0 <= y1, {
    message: "Invalid bounding box ordering: expected x0 <= x1 and y0 <= y1",
  });
export type BBox = z.infer<typeof BBoxSchema>;

const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;
const BLOCK_ID_RE = /^ch\d{2,}_p\d{3,}$/;

export const DocumentRecordSchema = z
  .object({
    id: z.string().min(1).max(128),
    title: z.string().min(1).max(512),
    author: z.string().max(256).default("Unknown"),
    source_type: SourceTypeSchema,
    detected_language: z.string().min(2).max(32).default("und"),
    total_pages: z.number().int().min(0),
    status: DocumentStatusSchema,
    cover_color: z.string().regex(HEX_COLOR_RE),
    created_at: z.string().datetime({ offset: true }),
  })
  .strict();
export type DocumentRecord = z.infer<typeof DocumentRecordSchema>;

export const DocumentSummarySchema = DocumentRecordSchema.extend({
  stage: ProcessingStageSchema.default("queued"),
  progress: z.number().finite().min(0).max(1).default(0),
  current_chapter: z.number().int().min(0).default(0),
  current_page: z.number().int().min(0).default(0),
  total_chapters: z.number().int().min(0).default(0),
  total_blocks: z.number().int().min(0).default(0),
}).strict();
export type DocumentSummary = z.infer<typeof DocumentSummarySchema>;

export const ContentBlockSchema = z
  .object({
    block_id: z.string().regex(BLOCK_ID_RE),
    chapter_index: z.number().int().min(0),
    page_number: z.number().int().min(1),
    type: ContentBlockTypeSchema,
    text: z.string(),
    bbox: BBoxSchema.nullable().default(null),
    figure_url: z.string().nullable().default(null),
    citation_refs: z.array(z.string()).default([]),
  })
  .strict();
export type ContentBlock = z.infer<typeof ContentBlockSchema>;

export const UploadDocumentResponseSchema = z
  .object({
    document_id: z.string().min(1),
    status: DocumentStatusSchema,
    stage: ProcessingStageSchema,
    document: DocumentRecordSchema,
  })
  .strict();
export type UploadDocumentResponse = z.infer<typeof UploadDocumentResponseSchema>;

export const DocumentListResponseSchema = z
  .object({
    items: z.array(DocumentSummarySchema),
    total: z.number().int().min(0),
  })
  .strict();
export type DocumentListResponse = z.infer<typeof DocumentListResponseSchema>;

export const DocumentStatusResponseSchema = z
  .object({
    document_id: z.string().min(1),
    status: DocumentStatusSchema,
    stage: ProcessingStageSchema,
    progress_percent: z.number().int().min(0).max(100),
    total_pages: z.number().int().min(0),
    total_chapters: z.number().int().min(0),
    total_blocks: z.number().int().min(0),
    detected_language: z.string().nullable().default(null),
    error: z.string().nullable().default(null),
    updated_at: z.string().datetime({ offset: true }),
  })
  .strict();
export type DocumentStatusResponse = z.infer<typeof DocumentStatusResponseSchema>;

export const BlocksPageResponseSchema = z
  .object({
    document_id: z.string().min(1),
    chapter: z.number().int().min(0),
    page: z.number().int().min(1),
    page_size: z.number().int().min(1).max(200),
    total_blocks: z.number().int().min(0),
    total_pages: z.number().int().min(1),
    has_next: z.boolean(),
    items: z.array(ContentBlockSchema),
  })
  .strict();
export type BlocksPageResponse = z.infer<typeof BlocksPageResponseSchema>;

export const PagePreviewBlockSchema = z
  .object({
    block_id: z.string().regex(BLOCK_ID_RE),
    type: ContentBlockTypeSchema,
    bbox: BBoxSchema,
    text_preview: z.string(),
  })
  .strict();
export type PagePreviewBlock = z.infer<typeof PagePreviewBlockSchema>;

export const PagePreviewResponseSchema = z
  .object({
    document_id: z.string().min(1),
    page_number: z.number().int().min(1),
    image_url: z.string().min(1),
    width: z.number().int().positive(),
    height: z.number().int().positive(),
    blocks: z.array(PagePreviewBlockSchema),
  })
  .strict();
export type PagePreviewResponse = z.infer<typeof PagePreviewResponseSchema>;

export const TranslateBlockRequestSchema = z
  .object({
    block_id: z.string().regex(BLOCK_ID_RE),
    text: z.string().max(4000).nullable().optional(),
    selection: z.string().max(500).nullable().optional(),
    target_language: z.string().min(2).max(16).default("hi"),
    source_language: z.string().min(2).max(16).nullable().optional(),
  })
  .strict();
export type TranslateBlockRequest = z.infer<typeof TranslateBlockRequestSchema>;

export const TranslateBlockResponseSchema = z
  .object({
    document_id: z.string().min(1),
    block_id: z.string().regex(BLOCK_ID_RE),
    source_text: z.string(),
    translated_text: z.string(),
    source_language: z.string(),
    target_language: z.string(),
    provider: z.enum(["sarvam-translate", "offline-fallback"]),
    fallback_used: z.boolean().optional(),
    note: z.string().nullable().default(null),
  })
  .strict();
export type TranslateBlockResponse = z.infer<typeof TranslateBlockResponseSchema>;

export const FormulaSymbolSchema = z
  .object({
    symbol: z.string().min(1).max(64),
    meaning: z.string().min(1).max(400),
    source: z.enum(["context", "glossary", "llm"]).default("context"),
  })
  .strict();
export type FormulaSymbol = z.infer<typeof FormulaSymbolSchema>;

export const BlockDecodeResponseSchema = z
  .object({
    document_id: z.string().min(1),
    block_id: z.string().regex(BLOCK_ID_RE),
    equation: z.string().min(1),
    summary: z.string().min(1),
    symbols: z.array(FormulaSymbolSchema).min(1),
    provider: z.string().min(1),
    fallback_used: z.boolean().optional(),
  })
  .strict();
export type BlockDecodeResponse = z.infer<typeof BlockDecodeResponseSchema>;

export const SimulateBlockRequestSchema = z
  .object({
    language: z.string().min(2).max(16).default("en"),
  })
  .strict();
export type SimulateBlockRequest = z.infer<typeof SimulateBlockRequestSchema>;

export const SimulateBlockResponseSchema = z
  .object({
    document_id: z.string().min(1),
    block_id: z.string().regex(BLOCK_ID_RE),
    language: z.string().min(2).max(16),
    bcp47: z.string().min(4).max(16),
    rtl: z.boolean().default(false),
    should_simulate: z.boolean().default(true),
    prism_probability: z.number().nullable().default(null),
    title: z.string().min(1),
    html: z.string().min(1),
    provider: z.string().min(1),
    cached: z.boolean().default(false),
    fallback_used: z.boolean().default(false),
    latency_ms: z.number().int().min(0),
    note: z.string().nullable().default(null),
  })
  .strict();
export type SimulateBlockResponse = z.infer<typeof SimulateBlockResponseSchema>;

export const ProviderHealthResponseSchema = z
  .object({
    provider_mode: z.enum(["mock", "live"]),
    sarvam_configured: z.boolean(),
    image_provider: z.string().min(1),
    tts_indic: z.string().min(1),
    stt_indic: z.string().min(1),
    ocr_provider: z.string().min(1),
    warnings: z.array(z.string()).default([]),
  })
  .strict();
export type ProviderHealthResponse = z.infer<typeof ProviderHealthResponseSchema>;
