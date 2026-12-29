import { z } from "zod";

export const ComicStyleSchema = z.enum(["editorial_ink", "webtoon", "whiteboard"]);
export type ComicStyle = z.infer<typeof ComicStyleSchema>;

export const ComicGenerationStatusSchema = z.enum([
  "queued",
  "planning_script",
  "rendering_panels",
  "ready",
  "failed",
]);
export type ComicGenerationStatus = z.infer<typeof ComicGenerationStatusSchema>;

const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;

export const ComicDialogueLineSchema = z
  .object({
    speaker: z.string().min(1).max(80),
    line: z.string().min(1).max(400),
  })
  .strict();
export type ComicDialogueLine = z.infer<typeof ComicDialogueLineSchema>;

export const ContinuityAnchorSchema = z
  .object({
    name: z.string().min(1).max(80),
    role: z.string().min(1).max(120),
    visual_description: z.string().min(1).max(400),
    palette_hex: z.string().regex(HEX_COLOR_RE),
  })
  .strict();
export type ContinuityAnchor = z.infer<typeof ContinuityAnchorSchema>;

export const ContinuityBibleSchema = z
  .object({
    setting_style: z.string().min(1).max(300),
    color_palette: z.array(z.string()).min(1).max(8),
    entities: z.array(ContinuityAnchorSchema).min(1),
    summary: z.string().min(1).max(600),
  })
  .strict();
export type ContinuityBible = z.infer<typeof ContinuityBibleSchema>;

export const ComicPanelSchema = z
  .object({
    panel_id: z.string().min(1).max(64),
    source_block_ids: z.array(z.string().min(1)).min(1),
    scene_prompt: z.string().min(1).max(1200),
    significance: z.string().max(500).optional(),
    caption: z.string().min(1).max(500),
    dialogue: z.array(ComicDialogueLineSchema).default([]),
    is_twist_or_key_insight: z.boolean().default(false),
    image_url: z.string().min(1),
    diagram_steps: z.array(z.string()).max(5).optional(),
    figure_page: z.number().int().nullish(),
    aspect_ratio: z.number().positive().nullish(),
  })
  .strict();
export type ComicPanel = z.infer<typeof ComicPanelSchema>;

export const ComicChapterSchema = z
  .object({
    document_id: z.string().min(1),
    chapter_index: z.number().int().min(0),
    style: ComicStyleSchema,
    target_language: z.string().min(2).max(16),
    continuity_bible: ContinuityBibleSchema,
    panels: z.array(ComicPanelSchema).min(1),
    fallback_used: z.boolean().optional(),
  })
  .strict();
export type ComicChapter = z.infer<typeof ComicChapterSchema>;

export const GenerateComicRequestSchema = z
  .object({
    style: ComicStyleSchema.default("editorial_ink"),
    target_language: z.string().min(2).max(16).default("en"),
    max_panels: z.number().int().min(1).max(24).nullable().optional(),
  })
  .strict();
export type GenerateComicRequest = z.infer<typeof GenerateComicRequestSchema>;

export const ComicJobResponseSchema = z
  .object({
    document_id: z.string().min(1),
    chapter_index: z.number().int().min(0),
    status: ComicGenerationStatusSchema,
    style: ComicStyleSchema,
    target_language: z.string().min(2).max(16),
    total_panels: z.number().int().min(0),
    rendered_panels: z.number().int().min(0),
    progress_percent: z.number().int().min(0).max(100),
    comic: ComicChapterSchema.nullable().default(null),
    error: z.string().nullable().default(null),
    updated_at: z.string().datetime({ offset: true }),
  })
  .strict();
export type ComicJobResponse = z.infer<typeof ComicJobResponseSchema>;
