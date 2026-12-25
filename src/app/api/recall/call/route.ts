import { NextResponse } from "next/server";
import { getDocumentById, saveNote, updateChapterMastery } from "@/lib/db";
import {
  isSarvamLive,
  sarvamChat,
  sarvamPrism,
  sarvamStt,
  type PrismQuestion,
} from "@/lib/sarvam";

interface HistoryTurn {
  role: "character" | "user";
  text: string;
}

/**
 * Call the Forgetful Character:
 * 1. Optional audio upload -> Saaras v4 STT (`keyterms` boosted)
 * 2. Evaluate all chapter facts in ONE Sarvam Prism `/v2/systemone` forward pass (`noul`)
 * 3. Generate natural in-character reply via `sarvam-105b-conversations`
 * 4. Persist mastery score & save call log once complete
 */
export async function POST(req: Request) {
  try {
    const contentType = req.headers.get("content-type") || "";
    let documentId = "";
    let chapterId = "";
    let targetLang = "en-IN";
    let userMessage = "";
    let history: HistoryTurn[] = [];
    let audioBlob: Blob | null = null;

    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      documentId = String(form.get("documentId") || "");
      chapterId = String(form.get("chapterId") || "");
      targetLang = String(form.get("targetLang") || "en-IN");
      userMessage = String(form.get("userMessage") || "");
      history = JSON.parse(String(form.get("history") || "[]")) as HistoryTurn[];
      const audio = form.get("audio");
      if (audio instanceof Blob && audio.size > 0) audioBlob = audio;
    } else {
      const body = (await req.json()) as {
        documentId: string;
        chapterId: string;
        targetLang?: string;
        userMessage?: string;
        history?: HistoryTurn[];
      };
      documentId = body.documentId;
      chapterId = body.chapterId;
      targetLang = body.targetLang || "en-IN";
      userMessage = body.userMessage || "";
      history = body.history || [];
    }

    const doc = getDocumentById(documentId);
    const ch = doc?.chapters.find((c) => c.id === chapterId);
    if (!doc || !ch) return NextResponse.json({ error: "Chapter not found" }, { status: 404 });

    // Step 1: STT via Saaras v4 when audio clip provided
    let transcribedText = userMessage.trim();
    if (audioBlob && isSarvamLive()) {
      try {
        const stt = await sarvamStt({
          file: audioBlob,
          filename: "reply.webm",
          languageCode: targetLang === "en-IN" ? "unknown" : targetLang,
          mode: "codemix",
          keyterms: ch.keyterms.length ? ch.keyterms : [doc.title, ch.title, doc.author],
        });
        if (stt.transcript) transcribedText = stt.transcript;
      } catch (err) {
        console.warn("Saaras STT fallback:", err instanceof Error ? err.message : err);
      }
    }

    if (!transcribedText) {
      return NextResponse.json({ error: "Please say or type a correction first." }, { status: 400 });
    }

    const facts = ch.keyFacts.length
      ? ch.keyFacts
      : [
          {
            id: "core-1",
            statement: ch.journeyNode.coreIdea,
            muddledVersion: `I thought ${ch.title} meant the exact opposite.`,
          },
        ];

    const updatedHistory: HistoryTurn[] = [...history, { role: "user", text: transcribedText }];
    const transcriptState = updatedHistory.map((h) => `${h.role === "user" ? "Reader" : ch.characterName ?? "Character"}: ${h.text}`).join("\n");

    // Step 2: Single-pass Sarvam Prism grading across all chapter facts (`noul`, output tokens = 0)
    const factScores: Record<string, number> = {};
    let usedPrism = false;

    if (isSarvamLive()) {
      try {
        const questions: Record<string, PrismQuestion> = {};
        for (const f of facts) {
          questions[f.id] = {
            type: "noul",
            instructions: `Has the Reader accurately recalled or corrected the character about this fact: "${f.statement}"?`,
            criteria: {
              true: "The Reader clearly stated or corrected the core fact accurately in any language.",
              false: "The Reader has not accurately mentioned this fact yet or agreed with the wrong version.",
            },
          };
        }
        const answers = await sarvamPrism({
          state: { chapter: ch.title, conversation: transcriptState },
          questions,
        });
        for (const f of facts) {
          factScores[f.id] = Number((answers[f.id]?.noul ?? 0).toFixed(2));
        }
        usedPrism = true;
      } catch (err) {
        console.warn("Prism call grading fallback:", err instanceof Error ? err.message : err);
      }
    }

    // Deterministic lexical fallback when Prism is unavailable / unconfigured
    if (!usedPrism) {
      const lower = transcriptState.toLowerCase();
      for (const f of facts) {
        const keywords = f.statement
          .toLowerCase()
          .replace(/[^a-z0-9\s]/g, "")
          .split(/\s+/)
          .filter((w) => w.length >= 4);
        const hits = keywords.filter((kw) => lower.includes(kw)).length;
        const ratio = keywords.length ? hits / Math.min(3, keywords.length) : 0.4;
        factScores[f.id] = Math.min(0.96, Number((0.18 + ratio * 0.78).toFixed(2)));
      }
    }

    const recalledFacts = facts.filter((f) => (factScores[f.id] ?? 0) >= 0.62);
    const missingFacts = facts.filter((f) => (factScores[f.id] ?? 0) < 0.62);
    const memoryRestoredPct = Math.round(
      (Object.values(factScores).reduce((a, b) => a + b, 0) / facts.length) * 100
    );

    // Step 3: Natural character reply via `sarvam-105b-conversations`
    let replyText = "";
    if (isSarvamLive()) {
      try {
        const charName = ch.characterName ?? "Story Character";
        replyText = await sarvamChat({
          model: "sarvam-105b-conversations",
          maxTokens: 280,
          temperature: 0.55,
          messages: [
            {
              role: "system",
              content: `You are ${charName} from "${doc.title}". You are warmly calling the reader because your memory of "${ch.title}" is hazy.
Keep replies short (1–3 spoken sentences) in BCP-47 language ${targetLang}.
${
  missingFacts.length
    ? `You now remember: ${recalledFacts.map((f) => f.statement).join(" | ") || "nothing yet"}.
You are STILL confused about this wrong idea: "${missingFacts[0].muddledVersion}". React naturally to what the user just said and gently ask them to jog your memory about that confused point.`
    : `All facts are now restored! Thank the reader warmly with emotion and relief, confirming you finally remember clearly.`
}`,
            },
            ...updatedHistory.slice(-6).map((t) => ({
              role: (t.role === "user" ? "user" : "assistant") as "user" | "assistant",
              content: t.text,
            })),
          ],
        });
      } catch (err) {
        console.warn("Conversations fallback:", err instanceof Error ? err.message : err);
      }
    }

    if (!replyText) {
      if (missingFacts.length === 0) {
        replyText = `Ah—yes! It all rushes back now. Thank you for helping me piece together ${ch.title}. Every memory feels crystal clear again!`;
      } else {
        const ack = recalledFacts.length
          ? `Wait… yes, that rings a bell! `
          : `Hmm, my head is still foggy… `;
        replyText = `${ack}But I still swear "${missingFacts[0].muddledVersion}" — wasn’t that how it happened?`;
      }
    }

    // Step 4: Persist mastery score & save call log when complete
    const newMastery = Math.max(ch.masteryScore, memoryRestoredPct / 100);
    updateChapterMastery(doc.id, ch.id, newMastery);

    if (missingFacts.length === 0) {
      saveNote({
        id: `call-${Date.now()}`,
        documentId: doc.id,
        chapterId: ch.id,
        kind: "call_log",
        title: `Memory Call · ${ch.characterName ?? doc.title}`,
        originalText: `Restored ${facts.length}/${facts.length} facts in conversation (${memoryRestoredPct}%).`,
        translatedText: replyText,
        targetLang,
        masteryScore: newMastery,
        createdAt: new Date().toISOString(),
      });
    }

    return NextResponse.json({
      userTranscript: transcribedText,
      reply: replyText,
      factScores,
      recalledIds: recalledFacts.map((f) => f.id),
      missingFacts: missingFacts.map((f) => ({ id: f.id, statement: f.statement })),
      memoryRestoredPct,
      completed: missingFacts.length === 0,
      source: usedPrism ? "sarvam-prism + sarvam-105b-conversations" : "demo-cache",
    });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Bad request" }, { status: 400 });
  }
}
