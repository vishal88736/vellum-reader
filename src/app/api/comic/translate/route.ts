import { NextResponse } from "next/server";
import { z } from "zod";
import { cacheGet, cacheSet, getDocumentById } from "@/lib/db";
import { getLanguageMeta, type ComicOverlay } from "@/lib/schemas";
import { isSarvamLive, sarvamTranslate } from "@/lib/sarvam";

const ReqSchema = z.object({
  documentId: z.string(),
  chapterId: z.string(),
  targetLang: z.string(),
});

export async function POST(req: Request) {
  try {
    const body = ReqSchema.parse(await req.json());
    const cacheKey = `comic-ov:${body.chapterId}:${body.targetLang}`;
    const cached = cacheGet<{ overlays: Record<number, ComicOverlay>; source: string }>(cacheKey);
    if (cached) return NextResponse.json({ ...cached, cached: true });

    const doc = getDocumentById(body.documentId);
    const ch = doc?.chapters.find((c) => c.id === body.chapterId);
    if (!doc || !ch) return NextResponse.json({ error: "Chapter not found" }, { status: 404 });

    const overlays: Record<number, ComicOverlay> = {};
    let usedLive = false;

    for (const panel of ch.comicPanels) {
      const preset = panel.overlays[body.targetLang];
      if (preset) {
        overlays[panel.panelIndex] = preset;
        continue;
      }
      const base = panel.overlays["en-IN"] ?? Object.values(panel.overlays)[0];
      if (!base) continue;

      if (isSarvamLive()) {
        try {
          const cap = await sarvamTranslate({
            input: base.caption,
            sourceLang: "en-IN",
            targetLang: body.targetLang,
            tone: "conversational",
          });
          const bubbles = await Promise.all(
            base.bubbles.map(async (b) => ({
              ...b,
              text: await sarvamTranslate({
                input: b.text,
                sourceLang: "en-IN",
                targetLang: body.targetLang,
                tone: "conversational",
              }),
            }))
          );
          overlays[panel.panelIndex] = { caption: cap, bubbles };
          usedLive = true;
          continue;
        } catch {
          // fall through to demo prefix
        }
      }

      const langLabel = getLanguageMeta(body.targetLang).nativeLabel;
      overlays[panel.panelIndex] = {
        caption: `${langLabel} · ${base.caption}`,
        bubbles: base.bubbles,
      };
    }

    const result = { overlays, source: usedLive ? "mayura:v1" : "demo-cache" };
    if (usedLive) cacheSet(cacheKey, result);
    return NextResponse.json({ ...result, cached: !usedLive });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Bad request" }, { status: 400 });
  }
}
