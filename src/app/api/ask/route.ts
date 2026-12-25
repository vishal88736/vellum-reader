import { NextResponse } from "next/server";
import { z } from "zod";
import { getDocumentById } from "@/lib/db";
import { isSarvamLive, sarvamChat } from "@/lib/sarvam";

const ReqSchema = z.object({
  documentId: z.string(),
  chapterId: z.string(),
  question: z.string().min(2).max(500),
  targetLang: z.string().default("en-IN"),
});

export async function POST(req: Request) {
  try {
    const body = ReqSchema.parse(await req.json());
    const doc = getDocumentById(body.documentId);
    const ch = doc?.chapters.find((c) => c.id === body.chapterId);
    if (!doc || !ch) return NextResponse.json({ error: "Chapter not found" }, { status: 404 });

    if (isSarvamLive()) {
      try {
        const answer = await sarvamChat({
          model: "sarvam-105b",
          maxTokens: 650,
          messages: [
            {
              role: "system",
              content: `Answer concisely (2–4 sentences) strictly grounded in the chapter below. Reply in BCP-47 language ${body.targetLang}. Cite a phrase from the text when helpful.`,
            },
            {
              role: "user",
              content: `Title: ${doc.title} — ${ch.title}\nText:\n${ch.originalText}\nEnglish context:\n${ch.translations["en-IN"]?.formal ?? ""}\n\nQuestion: ${body.question}`,
            },
          ],
        });
        return NextResponse.json({ answer, source: "sarvam-105b" });
      } catch (err) {
        console.warn("Ask fallback:", err instanceof Error ? err.message : err);
      }
    }

    const summary = ch.journeyNode.summaryBullets.join(" ");
    return NextResponse.json({
      source: "demo-cache",
      answer: `Grounded in “${ch.title}”: ${summary}${ch.journeyNode.keyQuote ? ` Key line: ${ch.journeyNode.keyQuote}` : ""}`,
    });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Bad request" }, { status: 400 });
  }
}
