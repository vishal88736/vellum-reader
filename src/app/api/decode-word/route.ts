import { NextResponse } from "next/server";
import { z } from "zod";
import { cacheGet, cacheSet, getDocumentById } from "@/lib/db";
import { WordDecodeLLMOutputSchema, type WordGlossaryEntry } from "@/lib/schemas";
import { isSarvamLive, sarvamStructuredJson } from "@/lib/sarvam";

const ReqSchema = z.object({
  documentId: z.string(),
  chapterId: z.string(),
  word: z.string().min(1).max(80),
  targetLang: z.string().default("en-IN"),
});

export async function POST(req: Request) {
  try {
    const body = ReqSchema.parse(await req.json());
    const cleanWord = body.word.replace(/[।॥,.;:!?'"“”()[\]]+/g, "").trim();
    const cacheKey = `decode:${body.chapterId}:${cleanWord}:${body.targetLang}`;
    const cached = cacheGet<WordGlossaryEntry>(cacheKey);
    if (cached) return NextResponse.json({ ...cached, cached: true });

    const doc = getDocumentById(body.documentId);
    const ch = doc?.chapters.find((c) => c.id === body.chapterId);
    const preset = ch?.glossary.find(
      (g) => g.word === cleanWord || cleanWord.includes(g.word) || g.word.includes(cleanWord)
    );
    if (preset) {
      return NextResponse.json({ ...preset, source: "glossary-cache" });
    }

    if (isSarvamLive() && doc && ch) {
      try {
        const entry = await sarvamStructuredJson({
          schema: WordDecodeLLMOutputSchema,
          systemPrompt:
            "You are a classical philologist and Indic scholar. Decode the requested word inside its passage context. Return JSON: { word, transliteration, sandhiSplit, rootMeaning, contextNote }.",
          userPrompt: `Source language: ${doc.sourceLanguage}\nPassage: ${ch.originalText}\nWord to decode: "${cleanWord}"\nExplain meaning in ${body.targetLang}.`,
        });
        cacheSet(cacheKey, entry);
        return NextResponse.json({ ...entry, source: "sarvam-105b" });
      } catch (err) {
        console.warn("Decode fallback:", err instanceof Error ? err.message : err);
      }
    }

    return NextResponse.json({
      word: cleanWord,
      transliteration: cleanWord,
      sandhiSplit: `${cleanWord} (contextual form)`,
      rootMeaning: "Key term in this passage — connect SARVAM_API_KEY for live sandhi-split & etymology via Sarvam 105B.",
      contextNote: `Appears inside "${ch?.title ?? "this chapter"}".`,
      source: "demo-cache",
    });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Bad request" }, { status: 400 });
  }
}
