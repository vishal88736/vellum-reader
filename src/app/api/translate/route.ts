import { NextResponse } from "next/server";
import { z } from "zod";
import { cacheGet, cacheSet, getDocumentById } from "@/lib/db";
import { getLanguageMeta } from "@/lib/schemas";
import { isSarvamLive, sarvamTranslate, sarvamTransliterate } from "@/lib/sarvam";

const ReqSchema = z.object({
  documentId: z.string(),
  chapterId: z.string(),
  targetLang: z.string(),
  tone: z.enum(["formal", "conversational"]).default("formal"),
});

export async function POST(req: Request) {
  try {
    const body = ReqSchema.parse(await req.json());
    const cacheKey = `tr:${body.chapterId}:${body.targetLang}:${body.tone}`;
    const cached = cacheGet<{ text: string; transliteration?: string; source: string }>(cacheKey);
    if (cached) return NextResponse.json({ ...cached, cached: true });

    const doc = getDocumentById(body.documentId);
    const ch = doc?.chapters.find((c) => c.id === body.chapterId);
    if (!doc || !ch) {
      return NextResponse.json({ error: "Chapter not found" }, { status: 404 });
    }

    // 1. Live Sarvam Translate when key is configured
    if (isSarvamLive()) {
      try {
        const text = await sarvamTranslate({
          input: ch.originalText,
          sourceLang: doc.sourceLanguage,
          targetLang: body.targetLang,
          tone: body.tone,
        });
        let transliteration = ch.transliteration;
        if (!transliteration && body.targetLang === "en-IN" && doc.sourceLanguage !== "en-IN") {
          try {
            transliteration = await sarvamTransliterate({
              input: ch.originalText,
              sourceLang: doc.sourceLanguage,
              targetLang: "en-IN",
            });
          } catch {
            // optional transliteration fallback
          }
        }
        const payload = {
          text,
          transliteration,
          source:
            body.tone === "conversational" && getLanguageMeta(body.targetLang).mayuraSupported
              ? "mayura:v1"
              : "sarvam-translate:v1",
        };
        cacheSet(cacheKey, payload);
        return NextResponse.json({ ...payload, cached: false });
      } catch (err) {
        console.warn("Sarvam translate fallback:", err instanceof Error ? err.message : err);
      }
    }

    // 2. Deterministic seeded / fallback bundle
    const bundle = ch.translations[body.targetLang] ?? ch.translations["en-IN"];
    const fallbackText =
      bundle?.[body.tone] ??
      `[${getLanguageMeta(body.targetLang).label} · Demo Preview — configure SARVAM_API_KEY for live translation]\n\n${bundle?.formal ?? ch.originalText}`;
    const payload = {
      text: fallbackText,
      transliteration: ch.transliteration ?? bundle?.transliteration,
      source: "demo-cache",
    };
    return NextResponse.json({ ...payload, cached: true });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Bad request" }, { status: 400 });
  }
}
