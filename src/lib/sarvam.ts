import { z } from "zod";
import { getLanguageMeta } from "./schemas";

const SARVAM_BASE = "https://api.sarvam.ai";

export function getSarvamKey(): string | null {
  const key = process.env.SARVAM_API_KEY?.trim();
  return key && key.length > 0 ? key : null;
}

export function isSarvamLive(): boolean {
  return getSarvamKey() !== null;
}

function authHeaders(extra?: Record<string, string>): Record<string, string> {
  const key = getSarvamKey();
  if (!key) throw new Error("SARVAM_API_KEY is not configured");
  return {
    "api-subscription-key": key,
    ...extra,
  };
}

/**
 * Strip markdown fences and safely extract JSON from an LLM reply.
 */
function extractJsonObject(raw: string): unknown {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start !== -1 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1));
    }
    throw new Error("No valid JSON object found in LLM output");
  }
}

/**
 * Calls Sarvam Chat Completions (`/v1/chat/completions`) using exact official parameters.
 * Gotcha handled: `reasoning_effort: null` disables reasoning budget steal for fast JSON extraction;
 * falls back to `reasoning_content` if `content` is ever null.
 */
export async function sarvamChat(opts: {
  model?: "sarvam-105b" | "sarvam-105b-conversations";
  messages: { role: "system" | "user" | "assistant"; content: string }[];
  maxTokens?: number;
  temperature?: number;
  disableReasoning?: boolean;
}): Promise<string> {
  const body: Record<string, unknown> = {
    model: opts.model ?? "sarvam-105b",
    messages: opts.messages,
    temperature: opts.temperature ?? 0.35,
  };
  if (opts.maxTokens) body.max_tokens = opts.maxTokens;
  if (opts.disableReasoning && body.model === "sarvam-105b") {
    body.reasoning_effort = null;
  }

  const res = await fetch(`${SARVAM_BASE}/v1/chat/completions`, {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(25000),
  });

  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`Sarvam Chat ${res.status}: ${txt.slice(0, 220)}`);
  }

  const data = (await res.json()) as {
    choices?: { message?: { content?: string | null; reasoning_content?: string | null } }[];
  };
  const msg = data.choices?.[0]?.message;
  const content = msg?.content?.trim() || msg?.reasoning_content?.trim() || "";
  if (!content) throw new Error("Empty content returned by Sarvam Chat");
  return content;
}

/**
 * Calls Sarvam 105B with strict Zod validation and 1 automatic retry on malformed JSON.
 */
export async function sarvamStructuredJson<T>(opts: {
  schema: z.ZodType<T>;
  systemPrompt: string;
  userPrompt: string;
  maxTokens?: number;
}): Promise<T> {
  let lastError = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    const extraFix =
      attempt === 1
        ? `\n\nPrevious output failed schema validation (${lastError}). Return ONLY valid JSON matching the exact schema, no markdown fences.`
        : "";
    const raw = await sarvamChat({
      model: "sarvam-105b",
      disableReasoning: true,
      maxTokens: opts.maxTokens ?? 1600,
      temperature: attempt === 0 ? 0.25 : 0.1,
      messages: [
        { role: "system", content: opts.systemPrompt },
        { role: "user", content: opts.userPrompt + extraFix },
      ],
    });
    try {
      const parsed = extractJsonObject(raw);
      return opts.schema.parse(parsed);
    } catch (err) {
      lastError = err instanceof Error ? err.message : "Invalid JSON";
    }
  }
  throw new Error(`Sarvam JSON validation failed after retry: ${lastError}`);
}

/**
 * Translates text using `sarvam-translate:v1` (formal/classical, 22+1 langs)
 * or `mayura:v1` (conversational/comic dialogue).
 */
export async function sarvamTranslate(opts: {
  input: string;
  sourceLang: string;
  targetLang: string;
  tone: "formal" | "conversational";
}): Promise<string> {
  if (opts.sourceLang === opts.targetLang && opts.tone === "formal") return opts.input;
  const langMeta = getLanguageMeta(opts.targetLang);
  const useMayura =
    opts.tone === "conversational" &&
    langMeta.mayuraSupported &&
    opts.sourceLang !== "sa-IN" &&
    opts.targetLang !== "sa-IN";

  const model = useMayura ? "mayura:v1" : "sarvam-translate:v1";
  const body: Record<string, unknown> = {
    input: opts.input.slice(0, useMayura ? 1000 : 1900),
    source_language_code: opts.sourceLang === "sa-IN" && useMayura ? "hi-IN" : opts.sourceLang,
    target_language_code: opts.targetLang,
    model,
    mode: useMayura ? "modern-colloquial" : "formal",
    enable_preprocessing: true,
  };

  const res = await fetch(`${SARVAM_BASE}/translate`, {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(18000),
  });
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`Sarvam Translate ${res.status}: ${txt.slice(0, 200)}`);
  }
  const data = (await res.json()) as { translated_text?: string };
  if (!data.translated_text) throw new Error("Missing translated_text");
  return data.translated_text;
}

/**
 * Transliterates Indic script <-> Roman/IAST via `/transliterate`.
 */
export async function sarvamTransliterate(opts: {
  input: string;
  sourceLang: string;
  targetLang: string;
}): Promise<string> {
  const res = await fetch(`${SARVAM_BASE}/transliterate`, {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({
      input: opts.input.slice(0, 1000),
      source_language_code: opts.sourceLang === "sa-IN" ? "hi-IN" : opts.sourceLang,
      target_language_code: opts.targetLang,
      numerals_format: "international",
    }),
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`Sarvam Transliterate ${res.status}: ${txt.slice(0, 180)}`);
  }
  const data = (await res.json()) as { transliterated_text?: string };
  return data.transliterated_text ?? opts.input;
}

/**
 * Detects language via `/text-lid`.
 */
export async function sarvamDetectLanguage(input: string): Promise<string> {
  const res = await fetch(`${SARVAM_BASE}/text-lid`, {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ input: input.slice(0, 800) }),
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) return "en-IN";
  const data = (await res.json()) as { language_code?: string };
  return data.language_code ?? "en-IN";
}

/**
 * Splits long prose at sentence boundaries (`.!?।`) respecting Bulbul's 2,500-char REST cap.
 */
export function chunkForBulbul(text: string, maxLen = 2200): string[] {
  const sentences = text
    .replace(/\s+/g, " ")
    .trim()
    .split(/(?<=[.!?।॥])\s+/);
  const chunks: string[] = [];
  let buf = "";
  for (const s of sentences) {
    if ((buf + " " + s).trim().length > maxLen) {
      if (buf) chunks.push(buf.trim());
      buf = s.slice(0, maxLen);
    } else {
      buf = `${buf} ${s}`.trim();
    }
  }
  if (buf) chunks.push(buf.trim());
  return chunks.length ? chunks : [text.slice(0, maxLen)];
}

/**
 * Text-to-Speech via Bulbul v4 Flash (`bulbul:v4-flash`).
 * Always uses `en-IN` (never `en-US`) and verified `voice_language_style` personas.
 */
export async function sarvamTts(opts: {
  text: string;
  languageCode: string;
  speaker?: string;
  pace?: number;
}): Promise<string> {
  const meta = getLanguageMeta(opts.languageCode);
  const langCode = meta.ttsLangCode; // e.g. en-IN, hi-IN, ta-IN, ml-IN, od-IN
  const speaker = opts.speaker || meta.ttsSpeaker;
  const firstChunk = chunkForBulbul(opts.text, 2200)[0];

  const res = await fetch(`${SARVAM_BASE}/text-to-speech`, {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({
      text: firstChunk,
      language_code: langCode,
      model: "bulbul:v4-flash",
      speaker,
      pace: Math.max(0.5, Math.min(2.0, opts.pace ?? 1.0)),
      enable_preprocessing: true,
    }),
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`Bulbul TTS ${res.status}: ${txt.slice(0, 220)}`);
  }
  const data = (await res.json()) as { audios?: string[] };
  if (!data.audios?.[0]) throw new Error("Missing audio payload from Bulbul TTS");
  return data.audios[0]; // base64 wav
}

/**
 * Speech-to-Text via Saaras v4 (`saaras:v4`) with chapter `keyterms` (max 50 terms).
 */
export async function sarvamStt(opts: {
  file: Blob;
  filename: string;
  languageCode?: string;
  mode?: "transcribe" | "translate" | "codemix";
  keyterms?: string[];
}): Promise<{ transcript: string; languageCode?: string }> {
  const form = new FormData();
  form.append("file", opts.file, opts.filename);
  form.append("model", "saaras:v4");
  form.append("mode", opts.mode ?? "transcribe");
  if (opts.languageCode && opts.languageCode !== "unknown") {
    form.append("language_code", opts.languageCode);
  }
  if (opts.keyterms?.length) {
    form.append("keyterms", JSON.stringify(opts.keyterms.slice(0, 50).map((k) => k.slice(0, 64))));
  }

  const res = await fetch(`${SARVAM_BASE}/speech-to-text`, {
    method: "POST",
    headers: authHeaders(),
    body: form,
    signal: AbortSignal.timeout(25000),
  });
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`Saaras STT ${res.status}: ${txt.slice(0, 220)}`);
  }
  const data = (await res.json()) as { transcript?: string; language_code?: string };
  return {
    transcript: data.transcript ?? "",
    languageCode: data.language_code,
  };
}

/**
 * Clean Voice Reflection via Dictate (`POST /v2/dictate` — no trailing slash!).
 * Odia uses `or-IN`. Checks `degraded`.
 */
export async function sarvamDictate(opts: {
  file: Blob;
  filename: string;
  languageCode?: string;
  vocabulary?: string[];
  outputRules?: string;
}): Promise<{ text: string; transcript: string; degraded: string | null }> {
  const form = new FormData();
  form.append("file", opts.file, opts.filename);
  if (opts.languageCode) {
    const meta = getLanguageMeta(opts.languageCode);
    form.append("language_code", meta.dictateLangCode);
  } else {
    form.append("language_code", "auto");
  }
  form.append("style", JSON.stringify({ preset: "clean" }));
  if (opts.vocabulary?.length) {
    form.append(
      "vocabulary",
      JSON.stringify(opts.vocabulary.slice(0, 100).map((word) => ({ word })))
    );
  }
  if (opts.outputRules) {
    form.append("output_rules", opts.outputRules.slice(0, 3500));
  }

  const res = await fetch(`${SARVAM_BASE}/v2/dictate`, {
    method: "POST",
    headers: authHeaders(),
    body: form,
    signal: AbortSignal.timeout(25000),
  });
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`Sarvam Dictate ${res.status}: ${txt.slice(0, 220)}`);
  }
  const data = (await res.json()) as {
    text?: string;
    transcript?: string;
    degraded?: string | null;
  };
  return {
    text: data.text || data.transcript || "",
    transcript: data.transcript || "",
    degraded: data.degraded ?? null,
  };
}

export interface PrismQuestion {
  type: "noul" | "choice" | "score";
  instructions: string;
  criteria?: Record<string, string> | string[];
}

export interface PrismAnswer {
  type: "noul" | "choice" | "score";
  noul?: number;
  choice?: string;
  score?: number;
  probabilities?: Record<string, number>;
  legend?: Record<string, string>;
}

/**
 * Calibrated single-pass recall grading via Sarvam Prism (`POST /v2/systemone`).
 * Note: uses `noul` (never `yes_no`), `criteria.true/false`, output tokens = 0.
 */
export async function sarvamPrism(opts: {
  state: Record<string, unknown> | string;
  questions: Record<string, PrismQuestion>;
}): Promise<Record<string, PrismAnswer>> {
  const res = await fetch(`${SARVAM_BASE}/v2/systemone`, {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({
      model: "sarvam-prism",
      state: opts.state,
      questions: opts.questions,
    }),
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`Sarvam Prism ${res.status}: ${txt.slice(0, 220)}`);
  }
  const data = (await res.json()) as { answers?: Record<string, PrismAnswer> };
  if (!data.answers) throw new Error("Missing answers from Sarvam Prism");
  return data.answers;
}

/**
 * Async Document AI Parse (`POST /doc-ai/v1/job/parse` — `language`, NOT `language_code`).
 * Submits file, polls up to ~40s, fetches ZIP download URL.
 */
export async function sarvamDocAiParse(opts: {
  file: Blob;
  filename: string;
  language?: string;
  outputFormat?: "md" | "html" | "json";
}): Promise<{ jobId: string; status: string; downloadUrl?: string }> {
  const form = new FormData();
  form.append("file", opts.file, opts.filename);
  if (opts.language) form.append("language", opts.language);
  form.append("output_format", opts.outputFormat ?? "md");

  const submitRes = await fetch(`${SARVAM_BASE}/doc-ai/v1/job/parse`, {
    method: "POST",
    headers: authHeaders(),
    body: form,
    signal: AbortSignal.timeout(25000),
  });
  if (!submitRes.ok) {
    const txt = await submitRes.text();
    throw new Error(`Doc AI Parse ${submitRes.status}: ${txt.slice(0, 220)}`);
  }
  const job = (await submitRes.json()) as { job_id: string };
  const terminal = new Set(["completed", "partially_completed", "failed", "rejected"]);

  let status = "accepted";
  for (let i = 0; i < 8; i++) {
    await new Promise((r) => setTimeout(r, 3500));
    const stRes = await fetch(`${SARVAM_BASE}/doc-ai/v1/job/${job.job_id}/status`, {
      headers: authHeaders(),
    });
    if (!stRes.ok) continue;
    const st = (await stRes.json()) as { status?: string };
    status = (st.status ?? "processing").toLowerCase();
    if (terminal.has(status)) break;
  }

  if (status === "completed" || status === "partially_completed") {
    const dlRes = await fetch(`${SARVAM_BASE}/doc-ai/v1/job/${job.job_id}/download`, {
      headers: authHeaders(),
    });
    if (dlRes.ok) {
      const dl = (await dlRes.json()) as { url?: string };
      return { jobId: job.job_id, status, downloadUrl: dl.url };
    }
  }
  return { jobId: job.job_id, status };
}

/**
 * Clean ImageProvider seam for optional live text-free panel generation.
 */
export async function generatePanelArtwork(prompt: string): Promise<string | null> {
  const apiUrl = process.env.IMAGE_PROVIDER_URL;
  const apiKey = process.env.IMAGE_PROVIDER_API_KEY;
  if (!apiUrl || !apiKey) return null;
  try {
    const res = await fetch(apiUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        prompt: `${prompt}. Editorial storybook gouache illustration, warm cream and forest teal palette, NO text, NO letters, NO speech bubbles.`,
        aspect_ratio: "4:3",
      }),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { url?: string; image_url?: string };
    return data.url || data.image_url || null;
  } catch {
    return null;
  }
}
