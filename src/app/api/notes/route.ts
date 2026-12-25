import { NextResponse } from "next/server";
import { z } from "zod";
import { listNotes, saveNote } from "@/lib/db";

const CreateNoteSchema = z.object({
  documentId: z.string(),
  chapterId: z.string(),
  kind: z.enum(["voice_note", "shloka_card", "call_log", "highlight"]).default("highlight"),
  title: z.string().min(1),
  originalText: z.string().min(1),
  transliteration: z.string().optional(),
  translatedText: z.string().optional(),
  targetLang: z.string().default("en-IN"),
  masteryScore: z.number().min(0).max(1).optional(),
});

export async function GET() {
  return NextResponse.json({ notes: listNotes() });
}

export async function POST(req: Request) {
  try {
    const body = CreateNoteSchema.parse(await req.json());
    const note = {
      id: `note-${Date.now()}`,
      ...body,
      createdAt: new Date().toISOString(),
    };
    saveNote(note);
    return NextResponse.json({ note });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Bad request" }, { status: 400 });
  }
}
