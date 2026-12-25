import { NextResponse } from "next/server";
import { listDocuments, listNotes } from "@/lib/db";
import { isSarvamLive } from "@/lib/sarvam";

export async function GET() {
  return NextResponse.json({
    sarvamLive: isSarvamLive(),
    documents: listDocuments(),
    notes: listNotes(),
  });
}
