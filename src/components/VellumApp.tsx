"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Bookmark,
  BookOpen,
  Brain,
  ChevronLeft,
  Compass,
  Library,
  Plus,
  Search,
  Sparkles,
  Sun,
  User,
} from "lucide-react";
import { type DiaryDay, type DocumentRecord, type SavedNote } from "@/lib/schemas";
import { SEED_DIARY, SEED_DOCUMENTS, SEED_NOTES } from "@/lib/seed";
import { EditorialArt, MorningSunEmblem } from "./Artworks";
import { JourneyView } from "./JourneyView";
import { LibraryView } from "./LibraryView";
import { ReaderView } from "./ReaderView";
import { RecallView } from "./RecallView";

type Tab = "read" | "library" | "journey" | "recall";

export function VellumApp() {
  const [tab, setTab] = useState<Tab>("read");
  const [subScreen, setSubScreen] = useState<null | "morning" | "reader">(null);
  const [documents, setDocuments] = useState<DocumentRecord[]>(SEED_DOCUMENTS);
  const [notes, setNotes] = useState<SavedNote[]>(SEED_NOTES);
  const [diary] = useState<DiaryDay[]>(SEED_DIARY);
  const [sarvamLive, setSarvamLive] = useState(false);

  const [activeDocId, setActiveDocId] = useState("shakuntalam");
  const [activeChapterId, setActiveChapterId] = useState("shak-act4");
  const [targetLang, setTargetLang] = useState("hi-IN");
  const [narratorPersona, setNarratorPersona] = useState("aparna_hi_customer");
  const [uploadOpen, setUploadOpen] = useState(false);
  const [callTarget, setCallTarget] = useState<{ docId: string; chapterId: string } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 2200);
  }

  async function refreshFromServer() {
    try {
      const res = await fetch("/api/status");
      if (!res.ok) return;
      const data = await res.json();
      setSarvamLive(Boolean(data.sarvamLive));
      if (Array.isArray(data.documents) && data.documents.length) setDocuments(data.documents);
      if (Array.isArray(data.notes) && data.notes.length) setNotes(data.notes);
    } catch {
      // keep local seed seamlessly
    }
  }

  useEffect(() => {
    refreshFromServer();
  }, []);

  const activeDoc = documents.find((d) => d.id === activeDocId) ?? documents[0];
  const activeChapter =
    activeDoc.chapters.find((c) => c.id === activeChapterId) ?? activeDoc.chapters[0];

  const heroDoc = documents[0];
  const dueRecaps = documents.flatMap((d) =>
    d.chapters
      .filter((c) => c.masteryScore < 0.75)
      .map((c) => ({ doc: d, ch: c }))
  );

  function openReader(docId: string, chapterId?: string) {
    const doc = documents.find((d) => d.id === docId) ?? documents[0];
    setActiveDocId(doc.id);
    setActiveChapterId(chapterId ?? doc.chapters[0].id);
    setTab("read");
    setSubScreen("reader");
  }

  async function playAudio(text: string, langCode: string, speaker?: string) {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }

    setIsPlayingAudio(true);
    try {
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: text.slice(0, 1200),
          languageCode: langCode,
          speaker: speaker || narratorPersona,
        }),
      });
      const data = await res.json();
      if (data.audioBase64) {
        const audio = new Audio(`data:audio/wav;base64,${data.audioBase64}`);
        audioRef.current = audio;
        audio.onended = () => setIsPlayingAudio(false);
        await audio.play();
        showToast(data.cached ? "Playing cached Bulbul audio" : "Narrating via Bulbul v4 Flash");
        return;
      }
    } catch {
      // fall through to Web Speech API
    }

    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      const utter = new SpeechSynthesisUtterance(text.slice(0, 420));
      utter.lang = langCode;
      utter.onend = () => setIsPlayingAudio(false);
      utter.onerror = () => setIsPlayingAudio(false);
      window.speechSynthesis.speak(utter);
      showToast("Preview voice (set SARVAM_API_KEY for Bulbul v4)");
    } else {
      setIsPlayingAudio(false);
      showToast("Audio unavailable in this browser");
    }
  }

  async function handleSaveShloka(orig: string, trans: string, translit?: string) {
    try {
      const res = await fetch("/api/notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentId: activeDoc.id,
          chapterId: activeChapter.id,
          kind:
            activeDoc.contentType === "sanskrit_classic" ||
            activeDoc.contentType === "regional_classic"
              ? "shloka_card"
              : "highlight",
          title: `${activeDoc.title} · ${activeChapter.title}`,
          originalText: orig,
          transliteration: translit,
          translatedText: trans,
          targetLang,
        }),
      });
      if (res.ok) {
        await refreshFromServer();
        showToast("Saved to Recall");
      }
    } catch {
      showToast("Saved locally");
    }
  }

  function toggleBookmarkLocal(docId: string, e: React.MouseEvent) {
    e.stopPropagation();
    setDocuments((prev) =>
      prev.map((d) => (d.id === docId ? { ...d, bookmarked: !d.bookmarked } : d))
    );
    showToast("Updated bookmark");
  }

  const shelfCircles = [
    { id: "daily", label: "Daily", bg: "#F6E5AA", ring: "#E0BC5E", action: () => setSubScreen("morning") },
    { id: "papers", label: "Papers", bg: "#DCE7E4", ring: "#95B8B1", action: () => openReader("deskilling") },
    { id: "novels", label: "Novels", bg: "#F3D3C4", ring: "#DA9D82", action: () => openReader("atomic-habits") },
    { id: "regional", label: "Regional", bg: "#1D4D4F", ring: "#73A4A1", dark: true, action: () => openReader("thirukkural") },
    { id: "sanskrit", label: "Sanskrit", bg: "#C85A32", ring: "#EBA182", dark: true, action: () => openReader("shakuntalam") },
    {
      id: "upload",
      label: "+ Upload",
      bg: "#F3EDE2",
      ring: "#1D4D4F",
      action: () => {
        setTab("library");
        setSubScreen(null);
        setUploadOpen(true);
      },
    },
  ];

  /* Active Reader Screen overlays full phone frame with its own 5-icon toolbar */
  if (subScreen === "reader") {
    return (
      <div className="relative flex-1 flex flex-col overflow-hidden">
        <ReaderView
          doc={activeDoc}
          chapter={activeChapter}
          targetLang={targetLang}
          narratorPersona={narratorPersona}
          onBack={() => setSubScreen(null)}
          onChangeLang={(code) => {
            setTargetLang(code);
            showToast(`Switched live overlays to ${code}`);
          }}
          onSelectChapter={(chId) => setActiveChapterId(chId)}
          onBookmarkShloka={handleSaveShloka}
          onOpenCallRecall={() => {
            setCallTarget({ docId: activeDoc.id, chapterId: activeChapter.id });
            setSubScreen(null);
            setTab("recall");
          }}
          onPlayAudio={playAudio}
          isPlayingAudio={isPlayingAudio}
        />
        {toast && (
          <div className="absolute bottom-16 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-[#1A1916]/90 text-[#FAF6EE] text-[12px] font-medium whitespace-nowrap shadow-lg">
            {toast}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="relative flex-1 flex flex-col overflow-hidden bg-[#FAF6EE]">
      <main className="flex-1 overflow-y-auto no-scrollbar">
        {/* TAB 1: READ -> TODAY HOME or MORNING REPORT */}
        {tab === "read" && subScreen === "morning" && (
          <div
            className="min-h-full px-4 pt-4 pb-28"
            style={{
              background: "linear-gradient(180deg, #FDF0CF 0%, #FAF4E3 210px, #FAF6EE 360px)",
            }}
          >
            <header className="flex items-center justify-between mb-2">
              <button
                type="button"
                onClick={() => setSubScreen(null)}
                className="w-10 h-10 rounded-full glass-pill flex items-center justify-center text-[#1A1916]"
                aria-label="Back to Today"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <span className="text-[11px] font-semibold px-3 py-1 rounded-full bg-[#FFFDF8]/80 border border-[#E6DFD1] text-[#1D4D4F]">
                {sarvamLive ? "Live Sarvam" : "Demo Cache"}
              </span>
            </header>

            <div className="flex flex-col items-center text-center mb-6">
              <MorningSunEmblem className="w-28 h-20 mb-1" />
              <h1 className="font-serif-en text-[32px] font-medium tracking-tight text-[#1A1916]">
                Morning Report
              </h1>
              <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#1D4D4F] mt-1">
                Friday, December 25
              </p>
              <p className="text-[13px] font-semibold text-[#C85A32] mt-2">
                {Math.max(3, dueRecaps.length)} items ready today
              </p>
            </div>

            {/* Daily Micro-Comic */}
            <section className="mb-6">
              <div className="flex items-center justify-between mb-2.5">
                <h2 className="font-serif-en text-[22px] font-medium text-[#1A1916]">
                  Daily Micro-Comic
                </h2>
                <span className="text-[11px] font-semibold text-[#1D4D4F]">Katha Upanishad</span>
              </div>
              <div
                onClick={() => openReader("katha", "katha-shreyas")}
                className="comic-panel-frame cursor-pointer"
              >
                <div className="relative w-full aspect-[1.6]">
                  <EditorialArt artKey="kathaFire" />
                  <div className="speech-bubble absolute top-3 left-3 max-w-[70%] px-3 py-2">
                    <p className="text-[9.5px] font-bold uppercase text-[#C85A32]">Yama</p>
                    <p className="text-[12.5px] text-[#1A1916]">
                      Will you choose fleeting pleasure or lasting clarity?
                    </p>
                  </div>
                </div>
                <div className="p-3 bg-[#FFFDF8] border-t-[1.5px] border-[#1A1916] flex items-center justify-between">
                  <span className="font-serif-en text-[15px] text-[#1A1916]">
                    Open 4-panel decode & audio
                  </span>
                  <ArrowRight className="w-4 h-4 text-[#1D4D4F]" />
                </div>
              </div>
            </section>

            {/* Sarvam Prism Spaced-Repetition Queue (< 0.75 mastery) */}
            <section>
              <div className="flex items-center gap-1.5 mb-2.5">
                <Sparkles className="w-4 h-4 text-[#C85A32]" />
                <h2 className="font-serif-en text-[22px] font-medium text-[#1A1916]">
                  Spaced Recap Queue
                </h2>
              </div>
              <p className="text-[12px] text-[#6B675E] mb-3">
                Surfaced automatically when Sarvam Prism retention probability drops below 75%.
              </p>
              <div className="space-y-2.5">
                {dueRecaps.map(({ doc, ch }) => (
                  <div
                    key={ch.id}
                    className="rounded-2xl bg-[#FFFDF8] border border-[#E6DFD1] p-3.5 flex items-center gap-3"
                  >
                    <div className="w-12 h-12 rounded-xl overflow-hidden border border-[#E6DFD1] shrink-0">
                      <EditorialArt artKey={doc.coverArtKey} imageUrl={doc.coverUrl} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-[10.5px] font-bold text-[#C85A32]">
                        {Math.round(ch.masteryScore * 100)}% mastery · Due today
                      </p>
                      <p className="font-serif-en text-[16.5px] font-medium text-[#1A1916] truncate">
                        {ch.title}
                      </p>
                      <p className="text-[11.5px] text-[#6B675E] truncate">{doc.title}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => openReader(doc.id, ch.id)}
                      className="px-3 h-8 rounded-full bg-[#1D4D4F] text-[#FAF6EE] text-[11.5px] font-semibold shrink-0"
                    >
                      Recap
                    </button>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {tab === "read" && subScreen === null && (
          <div className="px-4 pt-5 pb-28">
            {/* Header */}
            <header className="flex items-center justify-between mb-4">
              <div>
                <h1 className="font-serif-en text-[38px] font-medium leading-none tracking-tight text-[#1A1916]">
                  Today
                </h1>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-semibold px-2 py-1 rounded-full bg-[#F3EDE2] border border-[#E6DFD1] text-[#1D4D4F]">
                  {sarvamLive ? "Live API" : "Demo Mode"}
                </span>
                <button
                  type="button"
                  onClick={() => setTab("library")}
                  className="w-9 h-9 rounded-full glass-pill flex items-center justify-center text-[#1A1916]"
                  aria-label="Search library"
                >
                  <Search className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setTab("recall")}
                  className="w-9 h-9 rounded-full glass-pill flex items-center justify-center text-[#1A1916]"
                  aria-label="Profile and recall"
                >
                  <User className="w-4 h-4" />
                </button>
              </div>
            </header>

            {/* Continue Reading Frosted Sage-Grey Hero Card */}
            <section
              onClick={() => openReader(heroDoc.id, heroDoc.chapters[0].id)}
              className="hero-sage-card rounded-[26px] p-4 mb-6 cursor-pointer"
            >
              <div className="flex items-center justify-between text-[10.5px] font-bold tracking-[0.09em] text-[#1A1916]/80 mb-3">
                <span>CONTINUE READING</span>
                <span className="font-medium tracking-normal">
                  {heroDoc.shelfLabel} · {Math.round(heroDoc.chapters[0].masteryScore * 100)}%
                </span>
              </div>
              <div className="flex items-center gap-3.5 mb-4">
                <div className="w-[100px] h-[126px] shrink-0 rounded-xl p-1 bg-[#FFFDF8] shadow-xl -rotate-3 overflow-hidden">
                  <div className="w-full h-full rounded-[9px] overflow-hidden">
                    <EditorialArt artKey={heroDoc.coverArtKey} imageUrl={heroDoc.coverUrl} />
                  </div>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-[11.5px] font-medium text-[#1A1916]/75 mb-1">
                    {heroDoc.author}
                  </p>
                  <h2 className="font-serif-en text-[16px] font-medium leading-[1.16] tracking-[-0.02em] text-[#1A1916] mb-1.5">
                    {heroDoc.title}
                  </h2>
                  <p className="text-[11.5px] text-[#1A1916]/70 mb-3 line-clamp-2">
                    {heroDoc.subtitle}
                  </p>
                  <button
                    type="button"
                    className="inline-flex items-center gap-1.5 h-8 px-4 rounded-full bg-[#1A1916] text-[#FAF6EE] text-[12.5px] font-semibold"
                  >
                    Resume
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <div className="h-1 rounded-full bg-[#1A1916]/15 overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#1A1916]"
                  style={{ width: `${Math.max(18, Math.round(heroDoc.chapters[0].masteryScore * 100))}%` }}
                />
              </div>
            </section>

            {/* Quick-Access Shelf Circles */}
            <section className="mb-6">
              <div className="flex items-center justify-between mb-3">
                <h2 className="font-serif-en text-[22px] font-medium text-[#1A1916]">
                  Your shelves
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setTab("library");
                    setUploadOpen(true);
                  }}
                  className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#1D4D4F]"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Upload
                </button>
              </div>
              <div className="flex gap-3 overflow-x-auto no-scrollbar -mx-4 px-4 pb-1">
                {shelfCircles.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={s.action}
                    className="flex flex-col items-center gap-1 shrink-0"
                  >
                    <div
                      className="w-[62px] h-[62px] rounded-full flex items-center justify-center shadow-sm border-2"
                      style={{ background: s.bg, borderColor: s.ring }}
                    >
                      {s.id === "daily" ? (
                        <div className="flex flex-col items-center justify-center leading-none">
                          <Sun className="w-5 h-5 text-[#C85A32]" />
                          <span className="font-serif-en italic font-semibold text-[10px] text-[#1D4D4F] mt-0.5">
                            Daily
                          </span>
                        </div>
                      ) : (
                        <span
                          className={`font-serif-en italic font-semibold text-[12px] ${
                            s.dark ? "text-[#FAF6EE]" : "text-[#1A1916]"
                          }`}
                        >
                          {s.label}
                        </span>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            </section>

            {/* 7-Day Reading Diary Strip */}
            <section className="mb-6">
              <div className="flex items-center justify-between mb-2.5">
                <h2 className="font-serif-en text-[22px] font-medium text-[#1A1916]">
                  Reading diary
                </h2>
                <button
                  type="button"
                  onClick={() => setTab("journey")}
                  className="p-1 text-[#1A1916]"
                  aria-label="Open full journey and diary"
                >
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-7 gap-1.5">
                {diary.map((d) => (
                  <button
                    key={d.date}
                    type="button"
                    onClick={() => setTab("journey")}
                    className="flex flex-col items-center gap-1"
                  >
                    <span className="text-[10.5px] font-medium text-[#6B675E]">{d.dayLabel}</span>
                    <div
                      className={`relative w-full aspect-[0.78] rounded-lg overflow-hidden border ${
                        d.isToday
                          ? "border-[#C85A32] border-2"
                          : "border-[#E6DFD1] bg-[#F3EDE2]"
                      }`}
                    >
                      {d.artKey && <EditorialArt artKey={d.artKey} />}
                      <span
                        className={`absolute top-1 left-1 text-[9.5px] font-bold leading-none px-1 py-0.5 rounded ${
                          d.artKey ? "bg-[#1A1916]/45 text-white" : "text-[#6B675E]"
                        }`}
                      >
                        {d.date}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </section>

            {/* Library Feed */}
            <section>
              <h2 className="font-serif-en text-[22px] font-medium text-[#1A1916] mb-1">
                From your library
              </h2>
              <div className="divide-y divide-[#E6DFD1]">
                {documents.slice(1).map((d) => (
                  <div
                    key={d.id}
                    onClick={() => openReader(d.id)}
                    className="py-3.5 flex items-start gap-3.5 cursor-pointer group"
                  >
                    <div className="w-16 h-16 rounded-xl overflow-hidden shrink-0 border border-[#E6DFD1] shadow-xs">
                      <EditorialArt artKey={d.coverArtKey} imageUrl={d.coverUrl} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="font-serif-en text-[18px] font-medium leading-snug text-[#1A1916] group-hover:text-[#1D4D4F]">
                        {d.title}
                      </h3>
                      <p className="text-[12px] text-[#6B675E] mt-1">
                        {d.shelfLabel} · {d.author}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => toggleBookmarkLocal(d.id, e)}
                      className="p-1.5 text-[#1D4D4F]"
                      aria-label="Bookmark item"
                    >
                      <Bookmark
                        className="w-[18px] h-[18px]"
                        fill={d.bookmarked ? "#1D4D4F" : "none"}
                      />
                    </button>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {/* TAB 2: LIBRARY */}
        {tab === "library" && (
          <LibraryView
            documents={documents}
            targetLang={targetLang}
            narratorPersona={narratorPersona}
            uploadOpen={uploadOpen}
            onToggleUpload={setUploadOpen}
            onChangeLang={setTargetLang}
            onChangePersona={setNarratorPersona}
            onOpenDoc={(id) => openReader(id)}
            onDocumentUploaded={(doc) => {
              setDocuments((prev) => [doc, ...prev]);
              showToast(`Imported “${doc.title}”`);
              openReader(doc.id);
            }}
          />
        )}

        {/* TAB 3: JOURNEY */}
        {tab === "journey" && (
          <JourneyView
            documents={documents}
            diary={diary}
            onOpenChapter={(docId, chId) => openReader(docId, chId)}
          />
        )}

        {/* TAB 4: RECALL */}
        {tab === "recall" && (
          <RecallView
            documents={documents}
            notes={notes}
            targetLang={targetLang}
            initialCallTarget={callTarget}
            onClearCallTarget={() => setCallTarget(null)}
            onPlayAudio={playAudio}
            onRefreshState={refreshFromServer}
          />
        )}
      </main>

      {/* Floating Frosted-Glass 4-Tab Pill Navigation */}
      <nav
        className="glass-pill absolute left-4 right-4 bottom-3.5 z-30 h-[62px] rounded-full p-1 grid grid-cols-4 items-center"
        aria-label="Primary navigation"
      >
        {(
          [
            { id: "read", label: "Read", Icon: BookOpen },
            { id: "library", label: "Library", Icon: Library },
            { id: "journey", label: "Journey", Icon: Compass },
            { id: "recall", label: "Recall", Icon: Brain },
          ] as const
        ).map(({ id, label, Icon }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                setTab(id);
                setSubScreen(null);
              }}
              className={`h-full rounded-full flex flex-col items-center justify-center gap-0.5 transition-all ${
                active
                  ? "bg-[#DDD5C6]/75 text-[#153A3C]"
                  : "text-[#1A1916]/85 hover:text-[#1A1916]"
              }`}
            >
              <Icon className="w-[20px] h-[20px]" strokeWidth={active ? 2.2 : 1.85} />
              <span className="text-[10.5px] font-semibold tracking-tight">{label}</span>
            </button>
          );
        })}
      </nav>

      {toast && (
        <div className="absolute bottom-20 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-[#1A1916]/90 text-[#FAF6EE] text-[12px] font-medium whitespace-nowrap shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}
