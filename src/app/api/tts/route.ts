import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { cacheGet, cacheSet } from "@/lib/db";
import { getLanguageMeta } from "@/lib/schemas";
import { isSarvamLive, sarvamTts } from "@/lib/sarvam";

const ReqSchema = z.object({
  text: z.string().min(1).max(3000),
  languageCode: z.string().default("en-IN"),
  speaker: z.string().optional(),
  pace: z.number().min(0.5).max(2.0).optional(),
});

export async function POST(req: Request) {
  try {
    const body = ReqSchema.parse(await req.json());
    const meta = getLanguageMeta(body.languageCode);
    const speaker = body.speaker || meta.ttsSpeaker;
    const hash = crypto
      .createHash("sha1")
      .update(`${body.text.slice(0, 2200)}|${meta.ttsLangCode}|${speaker}|${body.pace ?? 1}`)
      .digest("hex")
      .slice(0, 16);
    const cacheKey = `tts:${hash}`;

    const cached = cacheGet<{ audioBase64: string; speaker: string }>(cacheKey);
    if (cached) {
      return NextResponse.json({ ...cached, cached: true, fallback: false, source: "bulbul:v4-flash" });
    }

    if (isSarvamLive()) {
      try {
        const audioBase64 = await sarvamTts({
          text: body.text,
          languageCode: meta.ttsLangCode,
          speaker,
          pace: body.pace ?? 1.0,
        });
        const payload = { audioBase64, speaker };
        cacheSet(cacheKey, payload);
        return NextResponse.json({ ...payload, cached: false, fallback: false, source: "bulbul:v4-flash" });
      } catch (err) {
        console.warn("Bulbul TTS fallback:", err instanceof Error ? err.message : err);
      }
    }

    return NextResponse.json({
      audioBase64: null,
      speaker,
      cached: false,
      fallback: true,
      source: "browser-speech-fallback",
    });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Bad request" }, { status: 400 });
  }
}
