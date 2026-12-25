import { z } from "zod";

/** 1 = Again, 2 = Hard, 3 = Good, 4 = Easy (FSRS / SM-2 standard rating scale). */
export const SrsRatingSchema = z.union([
  z.literal(1),
  z.literal(2),
  z.literal(3),
  z.literal(4),
]);
export type SrsRating = z.infer<typeof SrsRatingSchema>;

export const SrsStateSchema = z
  .object({
    ease_factor: z.number().finite().min(1.3).max(4.0),
    interval_days: z.number().finite().min(0),
    repetitions: z.number().int().min(0),
    lapses: z.number().int().min(0),
    stability_days: z.number().finite().min(0.1),
    last_reviewed_at: z.string().datetime({ offset: true }).nullable(),
    due_at: z.string().datetime({ offset: true }),
  })
  .strict();
export type SrsState = z.infer<typeof SrsStateSchema>;

export const VaultHighlightSchema = z
  .object({
    id: z.string().min(1),
    document_id: z.string().min(1),
    document_title: z.string().min(1),
    chapter_index: z.number().int().min(0).default(0),
    page_number: z.number().int().min(1).default(1),
    block_id: z.string().min(1),
    kind: z.enum(["vocab", "term", "sandhi", "highlight", "qa"]).default("vocab"),
    source_text: z.string().min(1),
    translated_text: z.string().min(1),
    context_sentence: z.string().default(""),
    source_language: z.string().min(2).max(16).default("en"),
    target_language: z.string().min(2).max(16).default("hi"),
    created_at: z.string().datetime({ offset: true }),
    srs: SrsStateSchema,
  })
  .strict();
export type VaultHighlight = z.infer<typeof VaultHighlightSchema>;

const DAY_MS = 86_400_000;

export function createInitialSrsState(now: Date = new Date()): SrsState {
  return {
    ease_factor: 2.5,
    interval_days: 0,
    repetitions: 0,
    lapses: 0,
    stability_days: 1.0,
    last_reviewed_at: null,
    due_at: now.toISOString(),
  };
}

/**
 * Deterministic hybrid SM-2 / FSRS stability updater.
 * - Rating 1 (Again): resets reps, logs lapse, schedules 10 min retry, cuts stability.
 * - Rating 2 (Hard): gentle growth, slightly lowers ease factor.
 * - Rating 3 (Good): standard SM-2 progression (1d -> 6d -> interval * EF).
 * - Rating 4 (Easy): accelerated growth, boosts ease factor & stability.
 */
export function reviewSrsCard(
  current: SrsState,
  rating: SrsRating,
  now: Date = new Date(),
): SrsState {
  let { ease_factor, interval_days, repetitions, lapses, stability_days } = current;

  if (rating === 1) {
    repetitions = 0;
    lapses += 1;
    ease_factor = Math.max(1.3, ease_factor - 0.2);
    interval_days = 0.007; // ~10 minutes
    stability_days = Math.max(0.2, stability_days * 0.45);
  } else if (rating === 2) {
    ease_factor = Math.max(1.3, ease_factor - 0.14);
    repetitions += 1;
    interval_days = repetitions === 1 ? 0.5 : Math.max(1, interval_days * 1.2);
    stability_days = Math.max(0.5, stability_days * 1.25);
  } else if (rating === 3) {
    repetitions += 1;
    if (repetitions === 1) interval_days = 1;
    else if (repetitions === 2) interval_days = 6;
    else interval_days = Math.max(2, Math.round(interval_days * ease_factor));
    stability_days = Math.max(1, interval_days * 1.15);
  } else {
    ease_factor = Math.min(4.0, ease_factor + 0.15);
    repetitions += 1;
    if (repetitions === 1) interval_days = 4;
    else if (repetitions === 2) interval_days = 10;
    else interval_days = Math.max(4, Math.round(interval_days * ease_factor * 1.3));
    stability_days = Math.max(2, interval_days * 1.4);
  }

  const dueAt = new Date(now.getTime() + interval_days * DAY_MS).toISOString();
  return {
    ease_factor: Number(ease_factor.toFixed(2)),
    interval_days: Number(interval_days.toFixed(3)),
    repetitions,
    lapses,
    stability_days: Number(stability_days.toFixed(2)),
    last_reviewed_at: now.toISOString(),
    due_at: dueAt,
  };
}

/**
 * FSRS-style retrievability estimate R(t) = exp(-t / (S * 3.0)) scaled to 0..100%.
 * Unreviewed cards contribute baseline 35% (fresh encoding, awaiting first recall).
 */
export function computeCardRetention(state: SrsState, now: Date = new Date()): number {
  if (!state.last_reviewed_at) return 0.35;
  const elapsedDays = Math.max(0, (now.getTime() - new Date(state.last_reviewed_at).getTime()) / DAY_MS);
  const decayConstant = Math.max(0.5, state.stability_days * 3.0);
  return Math.max(0, Math.min(1, Math.exp(-elapsedDays / decayConstant)));
}

export function computeMemoryRestoredPercent(
  states: readonly SrsState[],
  now: Date = new Date(),
): number {
  if (states.length === 0) return 0;
  const sum = states.reduce((acc, st) => acc + computeCardRetention(st, now), 0);
  return Math.round((sum / states.length) * 100);
}

export function isCardDue(state: SrsState, now: Date = new Date()): boolean {
  return new Date(state.due_at).getTime() <= now.getTime();
}

export function formatIntervalLabel(intervalDays: number): string {
  if (intervalDays < 0.04) return "10m";
  if (intervalDays < 1) return `${Math.max(1, Math.round(intervalDays * 24))}h`;
  if (intervalDays < 30) return `${Math.round(intervalDays)}d`;
  return `${(intervalDays / 30).toFixed(1)}mo`;
}
