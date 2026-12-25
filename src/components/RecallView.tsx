"use client";

import React, { useRef, useState } from "react";
import { Check, Mic, PhoneCall, PhoneOff, Send, Square, Volume2 } from "lucide-react";
import { getLanguageMeta, type ChapterRecord, type DocumentRecord, type SavedNote } from "@/lib/schemas";
import { EditorialArt } from "./Artworks";

interface CallTurn {
  role: "character" | "user";
  text: string;
}

export function RecallView({
  documents,
  notes,
  targetLang,
  initialCallTarget,
  onClearCallTarget,
  onPlayAudio,
  onRefreshState,
}: {
  documents: DocumentRecord[];
  notes: SavedNote[];
  targetLang: string;
  initialCallTarget: { docId: string; chapterId: string } | null;
  onClearCallTarget: () => void;
  onPlayAudio: (text: string, langCode: string) => void;
  onRefreshState: () => void;
}) {
  const [noteFilter, setNoteFilter] = useState<"all" | "voice_note" | "shloka_card" | "call_log" | "highlight">("all");

  // Call the Forgetful Character state
  const defaultCallDoc =
    documents.find((d) => d.id === (initialCallTarget?.docId || "shakuntalam")) ?? documents[0];
  const defaultCallChapter =
    defaultCallDoc.chapters.find((c) => c.id === initialCallTarget?.chapterId) ??
    defaultCallDoc.chapters[0];

  const [inCall, setInCall] = useState(Boolean(initialCallTarget));
  const [callTarget, setCallTarget] = useState<{ doc: DocumentRecord; ch: ChapterRecord }>({
    doc: defaultCallDoc,
    ch: defaultCallChapter,
  });
  const [callTurns, setCallTurns] = useState<CallTurn[]>([
    {
      role: "character",
      text: defaultCallChapter.keyFacts[0]
        ? `Help me remember… wasn’t it true that “${defaultCallChapter.keyFacts[0].muddledVersion}” My head is completely foggy!`
        : `I barely remember “${defaultCallChapter.title}” — can you remind me what really happened?`,
    },
  ]);
  const [memoryPct, setMemoryPct] = useState(12);
  const [callInput, setCallInput] = useState("");
  const [callBusy, setCallBusy] = useState(false);
  const [callCompleted, setCallCompleted] = useState(false);
  const [callMissing, setCallMissing] = useState<{ id: string; statement: string }[]>(
    defaultCallChapter.keyFacts.map((f) => ({ id: f.id, statement: f.statement }))
  );

  // 20-Second Voice Reflection state
  const [reflectDocId, setReflectDocId] = useState("atomic-habits");
  const [reflectText, setReflectText] = useState("");
  const [reflectBusy, setReflectBusy] = useState(false);
  const [reflectResult, setReflectResult] = useState<{
    cleanedText: string;
    masteryScore: number;
    missedConcepts: string[];
    queuedForMorning: boolean;
    source: string;
  } | null>(null);

  // Shared MediaRecorder for Saaras v4 / Dictate
  const [recordingFor, setRecordingFor] = useState<null | "call" | "reflect">(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  function startCall(doc: DocumentRecord, ch: ChapterRecord) {
    setCallTarget({ doc, ch });
    setInCall(true);
    setCallCompleted(false);
    setMemoryPct(10);
    setCallMissing(ch.keyFacts.map((f) => ({ id: f.id, statement: f.statement })));
    const opener = ch.keyFacts[0]
      ? `Forgive me—my memory is terribly muddled! Tell me, wasn’t it true that “${ch.keyFacts[0].muddledVersion}”`
      : `Remind me honestly—what was the heart of “${ch.title}”?`;
    setCallTurns([{ role: "character", text: opener }]);
  }

  async function sendCallTurn(opts: { message?: string; audio?: Blob }) {
    if (callBusy) return;
    setCallBusy(true);
    try {
      let res: Response;
      if (opts.audio) {
        const fd = new FormData();
        fd.append("documentId", callTarget.doc.id);
        fd.append("chapterId", callTarget.ch.id);
        fd.append("targetLang", targetLang);
        fd.append("history", JSON.stringify(callTurns));
        fd.append("audio", opts.audio, "reply.webm");
        res = await fetch("/api/recall/call", { method: "POST", body: fd });
      } else {
        res = await fetch("/api/recall/call", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            documentId: callTarget.doc.id,
            chapterId: callTarget.ch.id,
            targetLang,
            userMessage: opts.message || "",
            history: callTurns,
          }),
        });
      }
      const data = await res.json();
      if (!res.ok) return;
      setCallTurns((prev) => [
        ...prev,
        { role: "user", text: data.userTranscript || opts.message || "" },
        { role: "character", text: data.reply },
      ]);
      setMemoryPct(data.memoryRestoredPct ?? memoryPct);
      setCallMissing(data.missingFacts ?? []);
      setCallCompleted(Boolean(data.completed));
      setCallInput("");
      onPlayAudio(data.reply, targetLang);
      if (data.completed) onRefreshState();
    } finally {
      setCallBusy(false);
    }
  }

  async function submitReflection(opts: { text?: string; audio?: Blob }) {
    const doc = documents.find((d) => d.id === reflectDocId) ?? documents[0];
    const ch = doc.chapters[0];
    setReflectBusy(true);
    try {
      let res: Response;
      if (opts.audio) {
        const fd = new FormData();
        fd.append("documentId", doc.id);
        fd.append("chapterId", ch.id);
        fd.append("targetLang", targetLang);
        fd.append("audio", opts.audio, "reflection.webm");
        res = await fetch("/api/recall/reflect", { method: "POST", body: fd });
      } else {
        res = await fetch("/api/recall/reflect", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            documentId: doc.id,
            chapterId: ch.id,
            targetLang,
            text: opts.text || "",
          }),
        });
      }
      const data = await res.json();
      if (res.ok) {
        setReflectResult(data);
        setReflectText("");
        onRefreshState();
      }
    } finally {
      setReflectBusy(false);
    }
  }

  async function toggleMic(mode: "call" | "reflect") {
    if (recordingFor === mode && recorderRef.current) {
      recorderRef.current.stop();
      setRecordingFor(null);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      chunksRef.current = [];
      mr.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      mr.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: "audio/webm" });
        if (mode === "call") sendCallTurn({ audio: blob });
        else submitReflection({ audio: blob });
      };
      mr.start();
      recorderRef.current = mr;
      setRecordingFor(mode);
    } catch {
      alert("Microphone access was blocked — you can type your correction or takeaway below instead.");
    }
  }

  const filteredNotes = notes.filter((n) => noteFilter === "all" || n.kind === noteFilter);
  const callCandidates = documents.slice(0, 3);

  return (
    <div className="px-4 pt-5 pb-28 space-y-5">
      <h1 className="font-serif-en text-[34px] font-medium tracking-tight text-[#1A1916]">
        Recall
      </h1>

      {/* Mode A — Call the Forgetful Character */}
      {inCall ? (
        <section className="rounded-3xl bg-[#F3EDE2] border border-[#1D4D4F]/25 p-5 shadow-md">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-14 h-14 rounded-2xl overflow-hidden border-[1.5px] border-[#1A1916] shrink-0">
              <EditorialArt artKey={callTarget.ch.characterAvatarKey || "dushyantaAvatar"} />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#C85A32]">
                Incoming Memory Call
              </p>
              <h2 className="font-serif-en text-[21px] font-medium text-[#1A1916] truncate">
                {callTarget.ch.characterName || callTarget.doc.title}
              </h2>
              {/* Live waveform */}
              <div className="flex items-center gap-1 h-4 mt-1">
                {[0.1, 0.25, 0.05, 0.35, 0.2, 0.4, 0.15].map((delay, i) => (
                  <span
                    key={i}
                    className="w-1 h-3 rounded-full bg-[#1D4D4F] waveform-bar"
                    style={{ animationDelay: `${delay}s` }}
                  />
                ))}
                <span className="text-[10.5px] text-[#6B675E] ml-1.5">
                  {callBusy ? "Prism grading…" : "Listening"}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setInCall(false);
                onClearCallTarget();
              }}
              className="w-10 h-10 rounded-full bg-[#C85A32] text-[#FAF6EE] flex items-center justify-center shrink-0"
              aria-label="End call"
            >
              <PhoneOff className="w-4 h-4" />
            </button>
          </div>

          {/* Memory Restored Progress Bar */}
          <div className="mb-4">
            <div className="flex justify-between text-[11px] font-semibold mb-1.5">
              <span className="text-[#1D4D4F]">Memory Restored (Sarvam Prism)</span>
              <span className="text-[#1A1916]">{memoryPct}%</span>
            </div>
            <div className="h-2 rounded-full bg-[#E6DFD1] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#1D4D4F] transition-all duration-500"
                style={{ width: `${memoryPct}%` }}
              />
            </div>
          </div>

          {/* Live Transcript */}
          <div className="space-y-2 max-h-48 overflow-y-auto no-scrollbar mb-3">
            {callTurns.map((t, i) => (
              <div
                key={i}
                className={`p-3 rounded-2xl text-[13px] leading-snug ${
                  t.role === "character"
                    ? "bg-[#FFFDF8] border border-[#E6DFD1] text-[#1A1916] mr-5"
                    : "bg-[#1D4D4F] text-[#FAF6EE] ml-6"
                }`}
              >
                {t.text}
              </div>
            ))}
          </div>

          {callCompleted ? (
            <div className="p-3 rounded-xl bg-[#DCE7E4] text-[#1D4D4F] text-[12.5px] font-semibold flex items-center gap-2">
              <Check className="w-4 h-4" />
              All facts restored! Logged to your Recall notes & Journey map.
            </div>
          ) : (
            <>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (callInput.trim()) sendCallTurn({ message: callInput });
                }}
                className="flex items-center gap-2"
              >
                <button
                  type="button"
                  onClick={() => toggleMic("call")}
                  className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                    recordingFor === "call"
                      ? "bg-[#C85A32] text-[#FAF6EE] animate-pulse"
                      : "bg-[#1D4D4F] text-[#FAF6EE]"
                  }`}
                  aria-label="Speak correction"
                >
                  {recordingFor === "call" ? <Square className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                </button>
                <input
                  value={callInput}
                  onChange={(e) => setCallInput(e.target.value)}
                  placeholder="Correct the character in any language…"
                  className="flex-1 h-10 px-3 rounded-xl bg-[#FFFDF8] border border-[#E6DFD1] text-[12.5px] outline-none focus:border-[#1D4D4F]"
                />
                <button
                  type="submit"
                  disabled={callBusy}
                  className="w-10 h-10 rounded-full bg-[#1A1916] text-[#FAF6EE] flex items-center justify-center shrink-0"
                  aria-label="Send correction"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
              {callMissing.length > 0 && (
                <p className="text-[11px] text-[#6B675E] mt-2">
                  Still to jog: {callMissing.length} hidden chapter {callMissing.length === 1 ? "fact" : "facts"}.
                </p>
              )}
            </>
          )}
        </section>
      ) : (
        <section className="rounded-3xl bg-[#F3EDE2] border border-[#E6DFD1] p-4">
          <div className="flex items-center justify-between mb-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#C85A32]">
                Mode A · Fiction & Classics
              </p>
              <h2 className="font-serif-en text-[22px] font-medium text-[#1A1916]">
                Call a Forgetful Character
              </h2>
            </div>
            <PhoneCall className="w-5 h-5 text-[#1D4D4F]" />
          </div>
          <p className="text-[12.5px] text-[#6B675E] mb-3 leading-relaxed">
            They get 3 chapter facts wrong. Correct them by voice or text—Sarvam Prism grades memory live.
          </p>
          <div className="space-y-2">
            {callCandidates.map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => startCall(d, d.chapters[0])}
                className="w-full flex items-center gap-3 p-2.5 rounded-2xl bg-[#FFFDF8] border border-[#E6DFD1] hover:border-[#1D4D4F]/40 text-left"
              >
                <div className="w-11 h-11 rounded-xl overflow-hidden shrink-0 border border-[#E6DFD1]">
                  <EditorialArt artKey={d.chapters[0].characterAvatarKey || d.coverArtKey} imageUrl={d.coverUrl} />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-[13.5px] font-semibold text-[#1A1916] truncate">
                    {d.chapters[0].characterName || `${d.title} Guide`}
                  </p>
                  <p className="text-[11.5px] text-[#6B675E] truncate">{d.title}</p>
                </div>
                <span className="text-[11px] font-semibold px-3 py-1.5 rounded-full bg-[#1D4D4F] text-[#FAF6EE]">
                  Call
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Mode B — 20-Second Voice Reflection */}
      <section className="rounded-3xl bg-[#F3EDE2] border border-[#E6DFD1] p-4">
        <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#1D4D4F]">
          Mode B · Papers, Non-Fiction & Vedas
        </p>
        <h2 className="font-serif-en text-[22px] font-medium text-[#1A1916] mb-1">
          20-Second Voice Reflection
        </h2>
        <p className="text-[12.5px] text-[#6B675E] mb-3">
          Explain the core takeaway in your own words. Dictate cleans fillers; Prism scores mastery.
        </p>

        <select
          value={reflectDocId}
          onChange={(e) => setReflectDocId(e.target.value)}
          className="w-full h-9 px-3 mb-2.5 rounded-xl bg-[#FFFDF8] border border-[#E6DFD1] text-[12.5px] font-medium text-[#1A1916]"
        >
          {documents.map((d) => (
            <option key={d.id} value={d.id}>
              {d.title}
            </option>
          ))}
        </select>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => toggleMic("reflect")}
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
              recordingFor === "reflect"
                ? "bg-[#C85A32] text-[#FAF6EE] animate-pulse"
                : "bg-[#1D4D4F] text-[#FAF6EE]"
            }`}
            aria-label="Record 20-second reflection"
          >
            {recordingFor === "reflect" ? <Square className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </button>
          <input
            value={reflectText}
            onChange={(e) => setReflectText(e.target.value)}
            placeholder="Or type your 1-sentence takeaway…"
            className="flex-1 h-10 px-3 rounded-xl bg-[#FFFDF8] border border-[#E6DFD1] text-[12.5px] outline-none focus:border-[#1D4D4F]"
          />
          <button
            type="button"
            disabled={reflectBusy || !reflectText.trim()}
            onClick={() => submitReflection({ text: reflectText })}
            className="px-3.5 h-10 rounded-xl bg-[#1A1916] text-[#FAF6EE] text-[12px] font-semibold disabled:opacity-50"
          >
            {reflectBusy ? "…" : "Grade"}
          </button>
        </div>

        {reflectResult && (
          <div className="mt-3 p-3.5 rounded-2xl bg-[#FFFDF8] border border-[#E6DFD1] space-y-1.5">
            <div className="flex justify-between items-center">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#1D4D4F]">
                Mastery Score
              </span>
              <span className="text-[14px] font-bold text-[#1A1916]">
                {Math.round(reflectResult.masteryScore * 100)}%
              </span>
            </div>
            <p className="text-[12.5px] text-[#1A1916] leading-snug">{reflectResult.cleanedText}</p>
            <p className="text-[11px] font-medium text-[#C85A32]">
              {reflectResult.queuedForMorning
                ? "Below 75% — queued automatically into tomorrow’s Morning Report."
                : "Mastered! Next spaced check in 5 days."}
            </p>
          </div>
        )}
      </section>

      {/* Saved Notes & Bilingual Shloka Cards */}
      <section>
        <h2 className="font-serif-en text-[22px] font-medium text-[#1A1916] mb-2.5">
          Saved Notes & Shloka Cards
        </h2>
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-2 mb-3">
          {(
            [
              ["all", "All"],
              ["shloka_card", "Shloka Cards"],
              ["voice_note", "Voice Notes"],
              ["call_log", "Call Logs"],
              ["highlight", "Highlights"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setNoteFilter(id)}
              className={`px-3 h-7 rounded-full text-[11.5px] font-semibold whitespace-nowrap border ${
                noteFilter === id
                  ? "bg-[#1D4D4F] border-[#1D4D4F] text-[#FAF6EE]"
                  : "bg-[#F3EDE2] border-[#E6DFD1] text-[#6B675E]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="space-y-3">
          {filteredNotes.map((n) => {
            const langMeta = getLanguageMeta(n.targetLang);
            return (
              <div
                key={n.id}
                className="rounded-2xl bg-[#FFFDF8] border border-[#E6DFD1] p-4 shadow-xs"
              >
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-[10.5px] font-bold uppercase tracking-[0.08em] text-[#1D4D4F]">
                    {n.title}
                  </span>
                  <button
                    type="button"
                    onClick={() => onPlayAudio(n.originalText, n.kind === "shloka_card" ? "hi-IN" : langMeta.code)}
                    className="p-1.5 rounded-full bg-[#DCE7E4] text-[#1D4D4F]"
                    aria-label="Play audio"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p
                  className={`${
                    n.kind === "shloka_card" ? "font-serif-sanskrit text-[17px]" : "font-serif-en text-[15px]"
                  } text-[#1A1916] leading-relaxed`}
                >
                  {n.originalText}
                </p>
                {n.transliteration && (
                  <p className="font-serif-en italic text-[12.5px] text-[#6B675E] mt-1">
                    {n.transliteration}
                  </p>
                )}
                {n.translatedText && n.translatedText !== n.originalText && (
                  <p className="text-[12.5px] text-[#4E4A41] mt-2 pt-2 border-t border-[#E6DFD1]">
                    {n.translatedText}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
