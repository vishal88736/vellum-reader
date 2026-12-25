import { NextResponse } from "next/server";
import { getDocumentById, saveNote, updateChapterMastery } from "@/lib/db";
import { isSarvamLive, sarvamDictate, sarvamPrism, type PrismQuestion } from "@/lib/sarvam";

/**
 * 20-Second Voice Reflection:
 * 1. Audio -> Sarvam Dictate (`/v2/dictate`, filler-free clean text + raw transcript)
 * 2. Evaluate concept mastery via Sarvam Prism (`score` + per-fact `noul`)
 * 3. Persist note + schedule into Morning Report if mastery < 0.75
 */
export async function POST(req: Request) {
  try {
    const contentType = req.headers.get("content-type") || "";
    let documentId = "";
    let chapterId = "";
    let targetLang = "en-IN";
    let typedReflection = "";
    let audioBlob: Blob | null = null;

    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      documentId = String(form.get("documentId") || "");
      chapterId = String(form.get("chapterId") || "");
      targetLang = String(form.get("targetLang") || "en-IN");
      typedReflection = String(form.get("text") || "");
      const audio = form.get("audio");
      if (audio instanceof Blob && audio.size > 0) audioBlob = audio;
    } else {
      const body = (await req.json()) as {
        documentId: string;
        chapterId: string;
        targetLang?: string;
        text?: string;
      };
      documentId = body.documentId;
      chapterId = body.chapterId;
      targetLang = body.targetLang || "en-IN";
      typedReflection = body.text || "";
    }

    const doc = getDocumentById(documentId);
    const ch = doc?.chapters.find((c) => c.id === chapterId);
    if (!doc || !ch) return NextResponse.json({ error: "Chapter not found" }, { status: 404 });

    let cleanedText = typedReflection.trim();
    let rawTranscript = typedReflection.trim();
    let degraded: string | null = null;
    let usedDictate = false;

    if (audioBlob && isSarvamLive()) {
      try {
        const res = await sarvamDictate({
          file: audioBlob,
          filename: "reflection.webm",
          languageCode: targetLang,
          vocabulary: ch.keyterms,
        });
        cleanedText = res.text;
        rawTranscript = res.transcript;
        degraded = res.degraded;
        usedDictate = true;
      } catch (err) {
        console.warn("Dictate fallback:", err instanceof Error ? err.message : err);
      }
    }

    if (!cleanedText) {
      cleanedText = typedReflection.trim() || "Voice note recorded — please speak clearly or type a brief takeaway.";
    }

    const facts = ch.keyFacts.length
      ? ch.keyFacts
      : [{ id: "core", statement: ch.journeyNode.coreIdea, muddledVersion: "" }];

    let masteryScore = 0;
    const missedConcepts: string[] = [];
    let usedPrism = false;

    if (isSarvamLive()) {
      try {
        const questions: Record<string, PrismQuestion> = {
          overall: {
            type: "score",
            instructions: `Rate how accurately the reader explained the core takeaway of "${ch.title}": ${ch.journeyNode.coreIdea}`,
            criteria: ["off_topic", "partial_vague", "mostly_accurate", "strong_clear", "masterful"],
          },
        };
        for (const f of facts) {
          questions[f.id] = {
            type: "noul",
            instructions: `Does the reflection capture this concept: "${f.statement}"?`,
            criteria: { true: "Captured accurately", false: "Missed or incorrect" },
          };
        }
        const answers = await sarvamPrism({
          state: { chapter: ch.title, summary: ch.journeyNode.summaryBullets, reflection: cleanedText },
          questions,
        });
        masteryScore = Math.min(1, Number(((answers.overall?.score ?? 2) / 4).toFixed(2)));
        for (const f of facts) {
          if ((answers[f.id]?.noul ?? 0) < 0.58) missedConcepts.push(f.statement);
        }
        usedPrism = true;
      } catch (err) {
        console.warn("Prism reflection fallback:", err instanceof Error ? err.message : err);
      }
    }

    if (!usedPrism) {
      const lower = cleanedText.toLowerCase();
      let matched = 0;
      for (const f of facts) {
        const kws = f.statement.toLowerCase().replace(/[^a-z0-9\s]/g, "").split(/\s+/).filter((w) => w.length >= 4);
        const hits = kws.filter((k) => lower.includes(k)).length;
        if (hits >= 1) matched++;
        else missedConcepts.push(f.statement);
      }
      masteryScore = Math.min(0.95, Number((0.32 + (matched / Math.max(1, facts.length)) * 0.6).toFixed(2)));
    }

    const queuedForMorning = masteryScore < 0.75;
    updateChapterMastery(doc.id, ch.id, masteryScore);

    const saved = {
      id: `voice-${Date.now()}`,
      documentId: doc.id,
      chapterId: ch.id,
      kind: "voice_note" as const,
      title: `20s Reflection · ${ch.title}`,
      originalText: cleanedText,
      translatedText: queuedForMorning
        ? "Queued for tomorrow’s Morning Report spaced recap."
        : "Mastered — scheduled for 5-day retention check.",
      targetLang,
      masteryScore,
      createdAt: new Date().toISOString(),
    };
    saveNote(saved);

    return NextResponse.json({
      cleanedText,
      rawTranscript,
      degraded,
      masteryScore,
      missedConcepts,
      queuedForMorning,
      note: saved,
      source: usedDictate || usedPrism ? "dictate + sarvam-prism" : "demo-cache",
    });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Bad request" }, { status: 400 });
  }
}
