import { z } from "zod";

export const AudioModeSchema = z.enum(["verbatim", "podcast"]);
export type AudioMode = z.infer<typeof AudioModeSchema>;

export const AudioJobStatusSchema = z.enum(["queued", "generating", "ready", "failed"]);
export type AudioJobStatus = z.infer<typeof AudioJobStatusSchema>;

export const AudioAlignmentEntrySchema = z
  .object({
    block_id: z.string().min(1),
    sentence_index: z.number().int().min(0),
    text: z.string().min(1),
    speaker: z.string().min(1).max(64).default("Narrator"),
    start_ms: z.number().int().min(0),
    end_ms: z.number().int().min(0),
  })
  .strict();
export type AudioAlignmentEntry = z.infer<typeof AudioAlignmentEntrySchema>;

export const GenerateAudioRequestSchema = z
  .object({
    mode: AudioModeSchema.default("verbatim"),
    language: z.string().min(2).max(16).default("en"),
    code_mix: z.boolean().default(false),
  })
  .strict();
export type GenerateAudioRequest = z.infer<typeof GenerateAudioRequestSchema>;

export const ChapterAudioResponseSchema = z
  .object({
    document_id: z.string().min(1),
    chapter_index: z.number().int().min(0),
    mode: AudioModeSchema,
    language: z.string().min(2).max(16),
    code_mix: z.boolean().default(false),
    audio_url: z.string().min(1),
    duration_ms: z.number().int().min(0),
    provider: z.string().min(1),
    fallback_used: z.boolean().optional(),
    alignment: z.array(AudioAlignmentEntrySchema).min(1),
    updated_at: z.string().datetime({ offset: true }),
  })
  .strict();
export type ChapterAudioResponse = z.infer<typeof ChapterAudioResponseSchema>;

export const ChapterAudioJobResponseSchema = z
  .object({
    document_id: z.string().min(1),
    chapter_index: z.number().int().min(0),
    mode: AudioModeSchema,
    language: z.string().min(2).max(16),
    code_mix: z.boolean().default(false),
    status: AudioJobStatusSchema,
    progress: z.number().int().min(0).max(100),
    error: z.string().nullable().default(null),
    track: ChapterAudioResponseSchema.nullable().default(null),
    fallback_used: z.boolean().optional(),
    updated_at: z.string().datetime({ offset: true }),
  })
  .strict();
export type ChapterAudioJobResponse = z.infer<typeof ChapterAudioJobResponseSchema>;

export const AskAkshuRequestSchema = z
  .object({
    question: z.string().min(1).max(1200),
    active_block_id: z.string().nullable().optional(),
    language: z.string().min(2).max(16).default("en"),
    code_mix: z.boolean().default(false),
  })
  .strict();
export type AskAkshuRequest = z.infer<typeof AskAkshuRequestSchema>;

export const AskAkshuResponseSchema = z
  .object({
    document_id: z.string().min(1),
    active_block_id: z.string().nullable().default(null),
    question: z.string().min(1),
    answer_text: z.string().min(1),
    sources: z.array(z.object({ block_id: z.string(), page_number: z.number().int().nullable(), text: z.string() })).optional(),
    cited_block_ids: z.array(z.string()).default([]),
    audio_url: z.string(),
    duration_ms: z.number().int().min(0),
    provider: z.string().min(1),
    fallback_used: z.boolean().optional(),
  })
  .strict();
export type AskAkshuResponse = z.infer<typeof AskAkshuResponseSchema>;

export const TranscribeResponseSchema = z
  .object({
    transcript: z.string(),
    language_code: z.string().min(2).max(16),
    provider: z.string().min(1),
    fallback_used: z.boolean().optional(),
  })
  .strict();
export type TranscribeResponse = z.infer<typeof TranscribeResponseSchema>;
