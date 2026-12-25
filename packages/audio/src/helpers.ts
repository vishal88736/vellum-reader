import type { AudioAlignmentEntry, AudioMode, ChapterAudioResponse, ContentBlock } from "@akshara/schema";

export const PLAYBACK_SPEEDS = [0.75, 1, 1.25, 1.5, 2] as const;
export type PlaybackSpeed = (typeof PLAYBACK_SPEEDS)[number];

export function clampAmplitude(value: number): number {
  if (!Number.isFinite(value)) return 0;
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

export function formatTimeMs(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

export function findActiveSentenceIndex(
  alignment: readonly AudioAlignmentEntry[],
  positionMs: number,
): number {
  if (alignment.length === 0) return -1;
  const clamped = Math.max(0, positionMs);
  for (let i = 0; i < alignment.length; i += 1) {
    const entry = alignment[i]!;
    if (clamped >= entry.start_ms && clamped < entry.end_ms) {
      return i;
    }
  }
  return clamped >= (alignment[alignment.length - 1]?.end_ms ?? 0)
    ? alignment.length - 1
    : 0;
}

export function nextPlaybackSpeed(current: number): PlaybackSpeed {
  const idx = PLAYBACK_SPEEDS.findIndex((s) => Math.abs(s - current) < 0.01);
  return PLAYBACK_SPEEDS[(idx + 1) % PLAYBACK_SPEEDS.length]!;
}

function splitSentences(text: string): string[] {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (!cleaned) return [];
  return cleaned
    .split(/(?<=[.?!।॥])\s+(?=[^\s])/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function buildSampleChapterAudio(params: {
  documentId: string;
  documentTitle: string;
  chapterIndex: number;
  blocks: ContentBlock[];
  mode: AudioMode;
  language: string;
  codeMix: boolean;
}): ChapterAudioResponse {
  const { documentId, documentTitle, chapterIndex, blocks, mode, language, codeMix } = params;
  const alignment: AudioAlignmentEntry[] = [];
  let cursor = 0;

  if (mode === "verbatim") {
    let sentenceIdx = 0;
    for (const blk of blocks) {
      const chunks = blk.type === "table" ? ["Comparison table summarizing reading comprehension across layouts."] : splitSentences(blk.text);
      for (const chunk of chunks) {
        const dur = Math.max(1800, Math.min(7200, chunk.split(/\s+/).length * 360));
        alignment.push({
          block_id: blk.block_id,
          sentence_index: sentenceIdx,
          text: chunk,
          speaker: "Narrator",
          start_ms: cursor,
          end_ms: cursor + dur,
        });
        cursor += dur;
        sentenceIdx += 1;
      }
    }
  } else {
    const first = blocks[0];
    const turns: Array<{ block_id: string; speaker: string; text: string }> = [];
    if (first) {
      turns.push({
        block_id: first.block_id,
        speaker: "Host",
        text: codeMix
          ? `Aaj hum '${documentTitle}' ka quick Paper Podcast sun rahe hain — ready?`
          : `Welcome to the Paper Podcast for '${documentTitle}'. Let's unpack the core ideas.`,
      });
    }
    blocks.slice(0, 8).forEach((blk, idx) => {
      const snippet = blk.text.replace(/\s+/g, " ").trim();
      const short = snippet.length > 150 ? `${snippet.slice(0, 147)}…` : snippet;
      turns.push({
        block_id: blk.block_id,
        speaker: idx % 2 === 0 ? "Explainer" : "Host",
        text:
          blk.type === "equation"
            ? `In ${blk.block_id}, the equation ${short} captures how recall decays over elapsed time.`
            : blk.type === "table"
              ? `Look at ${blk.block_id}: moving from raw 2-column PDF to 1.75× Indic reflow lifts comprehension sharply.`
              : codeMix
                ? `Takeaway (${blk.block_id}): ${short}`
                : `From ${blk.block_id}: ${short}`,
      });
    });
    turns.forEach((turn, idx) => {
      const dur = Math.max(2400, Math.min(7500, turn.text.split(/\s+/).length * 380));
      alignment.push({
        block_id: turn.block_id,
        sentence_index: idx,
        text: turn.text,
        speaker: turn.speaker,
        start_ms: cursor,
        end_ms: cursor + dur,
      });
      cursor += dur;
    });
  }

  return {
    document_id: documentId,
    chapter_index: chapterIndex,
    mode,
    language,
    code_mix: codeMix,
    audio_url: `sample://audio/${documentId}/${mode}/${language}`,
    duration_ms: Math.max(1000, cursor),
    provider: "offline-sample",
    alignment,
    updated_at: new Date().toISOString(),
  };
}
