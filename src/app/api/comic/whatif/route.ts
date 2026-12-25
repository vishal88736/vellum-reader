import { NextResponse } from "next/server";
import { z } from "zod";
import { getDocumentById } from "@/lib/db";
import { WhatIfLLMOutputSchema } from "@/lib/schemas";
import { isSarvamLive, sarvamStructuredJson } from "@/lib/sarvam";

const ReqSchema = z.object({
  documentId: z.string(),
  chapterId: z.string(),
  targetLang: z.string().default("en-IN"),
  decision: z.string().min(3).max(320),
});

export async function POST(req: Request) {
  try {
    const body = ReqSchema.parse(await req.json());
    const doc = getDocumentById(body.documentId);
    const ch = doc?.chapters.find((c) => c.id === body.chapterId);
    if (!doc || !ch) return NextResponse.json({ error: "Chapter not found" }, { status: 404 });

    if (isSarvamLive()) {
      try {
        const result = await sarvamStructuredJson({
          schema: WhatIfLLMOutputSchema,
          systemPrompt:
            "You are a literary storyboard writer. Given a chapter excerpt and an alternate character decision, rewrite the next 2 comic dialogue overlays strictly grounded in the chapter world. Return JSON: { summary, rewrittenPanels: [{ panelIndex, caption, bubbles: [{ speaker, text, position }] }] }.",
          userPrompt: `Book: ${doc.title} by ${doc.author}\nChapter: ${ch.title}\nSource text: ${ch.originalText}\nAlternate moment chosen by reader: "${body.decision}"\nWrite dialogue in BCP-47 language: ${body.targetLang}.`,
        });
        return NextResponse.json({ ...result, source: "sarvam-105b" });
      } catch (err) {
        console.warn("WhatIf fallback:", err instanceof Error ? err.message : err);
      }
    }

    // Deterministic grounded alternate branch for instant offline demo
    const leadSpeaker = ch.characterName ?? "Protagonist";
    const isHindi = body.targetLang === "hi-IN";
    return NextResponse.json({
      source: "demo-cache",
      summary: isHindi
        ? `यदि यह क्षण बदलता — "${body.decision}" — तो कथा का संतुलन तुरंत नए मोड़ पर पहुँचता।`
        : `If "${body.decision}" had unfolded instead, the emotional hinge of ${ch.title} would flip immediately.`,
      rewrittenPanels: [
        {
          panelIndex: 90,
          caption: isHindi
            ? "वैकल्पिक दृश्य १ · निर्णय के ठीक बाद आश्रम में एक नई चुप्पी उतरती है।"
            : "Alternate Beat 1 · The moment the decision shifts, tension breaks into surprise.",
          bubbles: [
            {
              speaker: leadSpeaker,
              text: isHindi
                ? `रुको! यदि मैंने सुना होता—"${body.decision}"—तो कोई शाप कभी न जन्मता।`
                : `Wait—if "${body.decision}" happens right here, we change everything that follows!`,
              position: "tl",
            },
          ],
        },
        {
          panelIndex: 91,
          caption: isHindi
            ? "वैकल्पिक दृश्य २ · अब स्मृति और विश्वास एक साथ बचे रहते हैं।"
            : "Alternate Beat 2 · Instead of heartbreak, recognition takes root early.",
          bubbles: [
            {
              speaker: "Narrator",
              text: isHindi
                ? "बिना किसी विस्मृति के, दोनों पात्र अपनी आगे की यात्रा साथ तय करते हैं।"
                : "Without the veil of forgetting, the story pivots toward direct truth rather than tragic irony.",
              position: "br",
            },
          ],
        },
      ],
    });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Bad request" }, { status: 400 });
  }
}
