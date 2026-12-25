"use client";

import React, { useEffect, useState } from "react";
import {
  Bookmark,
  ChevronDown,
  ChevronLeft,
  Globe,
  Headphones,
  List,
  MessageSquareText,
  PhoneCall,
  Sparkles,
  Volume2,
  X,
} from "lucide-react";
import {
  getLanguageMeta,
  SUPPORTED_LANGUAGES,
  type ChapterRecord,
  type ComicOverlay,
  type DocumentRecord,
  type WordGlossaryEntry,
} from "@/lib/schemas";
import { EditorialArt } from "./Artworks";

type ReaderMode = "original" | "translated" | "comic";

export function ReaderView({
  doc,
  chapter,
  targetLang,
  narratorPersona,
  onBack,
  onChangeLang,
  onSelectChapter,
  onBookmarkShloka,
  onOpenCallRecall,
  onPlayAudio,
  isPlayingAudio,
}: {
  doc: DocumentRecord;
  chapter: ChapterRecord;
  targetLang: string;
  narratorPersona: string;
  onBack: () => void;
  onChangeLang: (code: string) => void;
  onSelectChapter: (chId: string) => void;
  onBookmarkShloka: (orig: string, trans: string, translit?: string) => void;
  onOpenCallRecall: () => void;
  onPlayAudio: (text: string, langCode: string, speaker?: string) => void;
  isPlayingAudio: boolean;
}) {
  const [mode, setMode] = useState<ReaderMode>("original");
  const [tone, setTone] = useState<"formal" | "conversational">("formal");
  const [dualView, setDualView] = useState(true);
  const [showTranslit, setShowTranslit] = useState(true);
  const [fontScale, setFontScale] = useState(1);
  const [showRawPdf, setShowRawPdf] = useState(false);

  const [translatedText, setTranslatedText] = useState("");
  const [translitText, setTranslitText] = useState(chapter.transliteration || "");
  const [trSource, setTrSource] = useState("demo-cache");
  const [trLoading, setTrLoading] = useState(false);

  const [comicOverlays, setComicOverlays] = useState<Record<number, ComicOverlay>>({});
  const [whatIfInput, setWhatIfInput] = useState("");
  const [whatIfResult, setWhatIfResult] = useState<{
    summary: string;
    rewrittenPanels: { panelIndex: number; caption: string; bubbles: { speaker: string; text: string; position: "tl" | "tr" | "bl" | "br" }[] }[];
  } | null>(null);
  const [whatIfLoading, setWhatIfLoading] = useState(false);

  const [wordEntry, setWordEntry] = useState<WordGlossaryEntry | null>(null);
  const [wordLoading, setWordLoading] = useState(false);

  const [drawer, setDrawer] = useState<null | "lang" | "toc" | "aa" | "chat" | "player">(null);
  const [chatInput, setChatInput] = useState("");
  const [chatMessages, setChatMessages] = useState<{ role: "user" | "bot"; text: string }[]>([]);
  const [chatLoading, setChatLoading] = useState(false);

  const sourceLangMeta = getLanguageMeta(doc.sourceLanguage);
  const targetLangMeta = getLanguageMeta(targetLang);

  /* Load translation cleanly via SQLite-cached Sarvam API */
  useEffect(() => {
    let active = true;
    const preset = chapter.translations[targetLang]?.[tone];
    if (preset) {
      setTranslatedText(preset);
      setTrSource("cached-seed");
      return;
    }
    setTrLoading(true);
    fetch("/api/translate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        documentId: doc.id,
        chapterId: chapter.id,
        targetLang,
        tone,
      }),
    })
      .then((r) => r.json())
      .then((d) => {
        if (!active) return;
        setTranslatedText(d.text || chapter.translations["en-IN"]?.formal || chapter.originalText);
        if (d.transliteration) setTranslitText(d.transliteration);
        setTrSource(d.source || "demo-cache");
      })
      .catch(() => {
        if (active) setTranslatedText(chapter.translations["en-IN"]?.formal || chapter.originalText);
      })
      .finally(() => {
        if (active) setTrLoading(false);
      });
    return () => {
      active = false;
    };
  }, [doc.id, chapter, targetLang, tone]);

  /* Translate ONLY live comic speech-bubble overlays (never regenerate images!) */
  useEffect(() => {
    let active = true;
    const seedOverlays: Record<number, ComicOverlay> = {};
    let needsFetch = false;
    for (const p of chapter.comicPanels) {
      if (p.overlays[targetLang]) seedOverlays[p.panelIndex] = p.overlays[targetLang];
      else {
        needsFetch = true;
        const base = p.overlays["en-IN"] ?? Object.values(p.overlays)[0];
        if (base) seedOverlays[p.panelIndex] = base;
      }
    }
    setComicOverlays(seedOverlays);
    if (!needsFetch || chapter.comicPanels.length === 0) return;

    fetch("/api/comic/translate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ documentId: doc.id, chapterId: chapter.id, targetLang }),
    })
      .then((r) => r.json())
      .then((d) => {
        if (active && d.overlays) setComicOverlays(d.overlays);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [doc.id, chapter, targetLang]);

  async function handleTapWord(rawWord: string) {
    const clean = rawWord.replace(/[।॥,.;:!?'"“”()[\]—]+/g, "").trim();
    if (!clean || clean.length < 2) return;
    setWordLoading(true);
    setWordEntry({
      word: clean,
      transliteration: "…",
      sandhiSplit: "Decoding via Sarvam 105B…",
      rootMeaning: "",
      contextNote: "",
    });
    try {
      const res = await fetch("/api/decode-word", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ documentId: doc.id, chapterId: chapter.id, word: clean, targetLang }),
      });
      const data = await res.json();
      setWordEntry(data);
    } catch {
      setWordEntry(null);
    } finally {
      setWordLoading(false);
    }
  }

  async function handleAskBook(e: React.FormEvent) {
    e.preventDefault();
    const q = chatInput.trim();
    if (!q || chatLoading) return;
    setChatMessages((m) => [...m, { role: "user", text: q }]);
    setChatInput("");
    setChatLoading(true);
    try {
      const res = await fetch("/api/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ documentId: doc.id, chapterId: chapter.id, question: q, targetLang }),
      });
      const data = await res.json();
      setChatMessages((m) => [...m, { role: "bot", text: data.answer || "No reply available." }]);
    } catch {
      setChatMessages((m) => [...m, { role: "bot", text: "Unable to reach the assistant right now." }]);
    } finally {
      setChatLoading(false);
    }
  }

  async function handleWhatIf(e: React.FormEvent) {
    e.preventDefault();
    const d = whatIfInput.trim();
    if (!d || whatIfLoading) return;
    setWhatIfLoading(true);
    try {
      const res = await fetch("/api/comic/whatif", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ documentId: doc.id, chapterId: chapter.id, targetLang, decision: d }),
      });
      const data = await res.json();
      setWhatIfResult({ summary: data.summary, rewrittenPanels: data.rewrittenPanels || [] });
    } finally {
      setWhatIfLoading(false);
    }
  }

  function renderTappableText(text: string, fontClass: string) {
    return (
      <div className={`${fontClass} text-[#1A1916]`} style={{ fontSize: `${18 * fontScale}px` }}>
        {text.split("\n\n").map((para, pi) => (
          <p key={pi} className="mb-5 leading-[1.82]">
            {para.split(/(\s+)/).map((tok, ti) =>
              /\s+/.test(tok) ? (
                tok
              ) : (
                <span
                  key={ti}
                  onClick={() => handleTapWord(tok)}
                  className="cursor-pointer rounded px-[1px] hover:bg-[#DCE7E4] active:bg-[#C85A32]/20 transition-colors"
                  title="Tap to decode word"
                >
                  {tok}
                </span>
              )
            )}
          </p>
        ))}
      </div>
    );
  }

  const bubblePosClass = {
    tl: "top-2.5 left-2.5",
    tr: "top-2.5 right-2.5",
    bl: "bottom-2.5 left-2.5",
    br: "bottom-2.5 right-2.5",
  };

  return (
    <div className="flex flex-col h-full bg-[#FAF6EE] relative">
      {/* Top Bar */}
      <header className="sticky top-0 z-20 bg-[#FAF6EE]/92 backdrop-blur-md border-b border-[#E6DFD1] px-3 pt-3 pb-2.5">
        <div className="flex items-center gap-2 mb-2">
          <button
            type="button"
            onClick={onBack}
            className="w-8 h-8 rounded-full flex items-center justify-center text-[#1D4D4F] hover:bg-[#1D4D4F]/10"
            aria-label="Back"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => setDrawer("toc")}
            className="inline-flex items-center gap-0.5 text-[12px] font-medium text-[#6B675E] px-1.5 py-1 rounded-md hover:bg-[#F3EDE2]"
          >
            {chapter.index} / {doc.chapters.length}
            <ChevronDown className="w-3.5 h-3.5" />
          </button>
          <span className="flex-1 min-w-0 truncate text-[13px] font-medium text-[#1A1916]">
            {chapter.title}
          </span>
          <button
            type="button"
            onClick={() => setDrawer("lang")}
            className="inline-flex items-center gap-1 h-7 px-2.5 rounded-full bg-[#DCE7E4] text-[#1D4D4F] text-[11px] font-semibold tracking-wide shrink-0"
            aria-label="Choose target language"
          >
            <Globe className="w-3 h-3" />
            {targetLangMeta.label}
          </button>
        </div>

        {/* 3-Mode Segmented Switcher */}
        <div className="grid grid-cols-3 p-0.5 rounded-full bg-[#F3EDE2] border border-[#E6DFD1]">
          {(["original", "translated", "comic"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={`h-7 rounded-full text-[12px] font-semibold capitalize transition-all ${
                mode === m ? "bg-[#1D4D4F] text-[#FAF6EE] shadow-sm" : "text-[#6B675E] hover:text-[#1A1916]"
              }`}
            >
              {m}
            </button>
          ))}
        </div>
      </header>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto no-scrollbar pb-24">
        {mode === "original" && (
          <div className="px-5 pt-5">
            {doc.contentType === "research_paper" && (
              <div className="flex justify-end mb-3">
                <button
                  type="button"
                  onClick={() => setShowRawPdf((v) => !v)}
                  className="text-[11px] font-semibold px-3 py-1 rounded-full border border-[#E6DFD1] bg-[#F3EDE2] text-[#1D4D4F]"
                >
                  {showRawPdf ? "Editorial View" : "Raw PDF Sheet"}
                </button>
              </div>
            )}

            {showRawPdf ? (
              <div className="bg-white border border-[#DCD6CA] rounded-md shadow-sm p-5 text-[#1A1916]">
                <div className="w-20 h-1 bg-[#1D4D4F] mb-3" />
                <div className="flex items-center justify-between border-b border-gray-200 pb-2 mb-3">
                  <span className="font-bold text-[14px] tracking-tight">{doc.shelfLabel}</span>
                  <span className="text-[10px] text-[#C85A32] font-semibold">Open Access</span>
                </div>
                <h2 className="font-bold text-[15px] leading-snug mb-1">{doc.title}</h2>
                <p className="text-[11px] text-gray-500 mb-3">{doc.author}</p>
                <p className="text-[11px] leading-[1.6] text-gray-800 whitespace-pre-line">{chapter.originalText}</p>
              </div>
            ) : (
              <>
                <div className="w-full aspect-[1.55] rounded-2xl overflow-hidden border border-[#E6DFD1] mb-5 shadow-sm">
                  <EditorialArt artKey={doc.coverArtKey} imageUrl={doc.coverUrl} />
                </div>
                <p className="text-center text-[11px] font-semibold uppercase tracking-[0.12em] text-[#1D4D4F] mb-2">
                  {doc.title} · {doc.author}
                </p>
                <h1 className="font-serif-en text-[28px] font-medium leading-[1.16] text-center text-[#1A1916] mb-3">
                  {chapter.title}
                </h1>
                <p className="text-center text-[11.5px] text-[#6B675E] mb-6">
                  Tap any word for sandhi-split & etymology · {sourceLangMeta.nativeLabel}
                </p>

                {renderTappableText(chapter.originalText, sourceLangMeta.fontClass)}

                {showTranslit && chapter.transliteration && (
                  <div className="mt-4 p-4 rounded-xl bg-[#F3EDE2] border border-[#E6DFD1]">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[#6B675E] mb-1.5">
                      IAST / Transliteration
                    </p>
                    <p className="font-serif-en italic text-[14.5px] leading-relaxed text-[#4E4A41] whitespace-pre-line">
                      {chapter.transliteration}
                    </p>
                  </div>
                )}
              </>
            )}

            {/* Quick Recall trigger */}
            <div className="mt-7 p-4 rounded-2xl bg-[#F3EDE2] border border-[#E6DFD1] flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#1D4D4F]">
                  Active Recall Ready
                </p>
                <p className="text-[13px] text-[#1A1916] mt-0.5">
                  {chapter.characterName ? `Call ${chapter.characterName} to lock it in.` : "Record a 20s voice takeaway."}
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenCallRecall}
                className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-full bg-[#1A1916] text-[#FAF6EE] text-[12px] font-semibold shrink-0"
              >
                <PhoneCall className="w-3.5 h-3.5" />
                Test
              </button>
            </div>
          </div>
        )}

        {mode === "translated" && (
          <div className="px-5 pt-5">
            <div className="flex items-center justify-between mb-4">
              <span className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#1D4D4F]">
                {targetLangMeta.label} · {tone === "formal" ? "Literary" : "Conversational"}
              </span>
              <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-[#F3EDE2] border border-[#E6DFD1] text-[#6B675E]">
                {trSource}
              </span>
            </div>

            {dualView && (
              <div className="p-4 rounded-2xl bg-[#F3EDE2] border border-[#E6DFD1] mb-5">
                <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-[#6B675E] mb-2">
                  Original · {sourceLangMeta.nativeLabel}
                </p>
                <div className={`${sourceLangMeta.fontClass} text-[15.5px] text-[#1A1916] whitespace-pre-line`}>
                  {chapter.originalText}
                </div>
                {showTranslit && translitText && (
                  <p className="font-serif-en italic text-[13px] text-[#6B675E] mt-2.5 pt-2.5 border-t border-[#E6DFD1] whitespace-pre-line">
                    {translitText}
                  </p>
                )}
              </div>
            )}

            {trLoading ? (
              <p className="text-[13px] text-[#6B675E] py-6 animate-pulse">
                Translating via Sarvam AI…
              </p>
            ) : (
              <div
                className={`${targetLangMeta.fontClass} text-[#1A1916] whitespace-pre-line`}
                style={{ fontSize: `${18 * fontScale}px`, lineHeight: 1.78 }}
              >
                {translatedText}
              </div>
            )}
          </div>
        )}

        {mode === "comic" && (
          <div className="px-[10px] pt-3 space-y-4">
            <div className="px-2 flex items-center justify-between text-[11px] text-[#6B675E]">
              <span>
                {doc.contentType === "research_paper" || doc.contentType === "nonfiction"
                  ? "Illustrated Visual Explainer"
                  : "Webtoon Storybook Mode"}
              </span>
              <span className="font-semibold text-[#1D4D4F]">
                Live overlay: {targetLangMeta.nativeLabel}
              </span>
            </div>

            {(chapter.comicPanels.length
              ? chapter.comicPanels
              : [
                  {
                    panelIndex: 0,
                    artKey: doc.coverArtKey,
                    imageUrl: doc.coverUrl || `svg:${doc.coverArtKey}`,
                    visualPrompt: "",
                    overlays: {
                      "en-IN": {
                        caption: chapter.journeyNode.coreIdea,
                        bubbles: [{ speaker: chapter.characterName || "Guide", text: chapter.journeyNode.summaryBullets[0] || chapter.title, position: "tl" as const }],
                      },
                    },
                  },
                ]
            ).map((panel) => {
              const overlay =
                comicOverlays[panel.panelIndex] ??
                panel.overlays[targetLang] ??
                panel.overlays["en-IN"] ??
                Object.values(panel.overlays)[0];
              return (
                <div key={panel.panelIndex} className="comic-panel-frame">
                  <div className="relative w-full aspect-[4/3]">
                    <EditorialArt artKey={panel.artKey} imageUrl={panel.imageUrl} />
                    {/* Live DOM speech-bubble overlays (zero baked-in text!) */}
                    {overlay?.bubbles.map((b, bi) => (
                      <div
                        key={bi}
                        className={`speech-bubble absolute ${bubblePosClass[b.position]} max-w-[74%] px-3 py-2`}
                      >
                        <p className="text-[9.5px] font-bold uppercase tracking-[0.08em] text-[#C85A32] mb-0.5">
                          {b.speaker}
                        </p>
                        <p className={`${targetLangMeta.fontClass} text-[12.5px] leading-snug text-[#1A1916]`}>
                          {b.text}
                        </p>
                      </div>
                    ))}
                  </div>
                  {overlay?.caption && (
                    <div className="px-3.5 py-2.5 bg-[#FFFDF8] border-t-[1.5px] border-[#1A1916] flex items-start justify-between gap-2">
                      <p className={`${targetLangMeta.fontClass} text-[12.5px] leading-snug text-[#1A1916]`}>
                        {overlay.caption}
                      </p>
                      <button
                        type="button"
                        onClick={() =>
                          onPlayAudio(
                            `${overlay.caption}. ${overlay.bubbles.map((b) => `${b.speaker}: ${b.text}`).join(". ")}`,
                            targetLang,
                            narratorPersona
                          )
                        }
                        className="p-1.5 rounded-full text-[#1D4D4F] hover:bg-[#DCE7E4] shrink-0"
                        aria-label="Play panel narration"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}

            {/* Rewritten What-If Panels */}
            {whatIfResult && (
              <div className="p-3.5 rounded-2xl bg-[#F7E1D7]/70 border border-[#C85A32]/40 space-y-3">
                <p className="text-[10.5px] font-bold uppercase tracking-[0.08em] text-[#C85A32]">
                  Alternate Branch · Grounded What If?
                </p>
                <p className="text-[12.5px] text-[#1A1916] leading-relaxed">{whatIfResult.summary}</p>
                {whatIfResult.rewrittenPanels.map((rp) => (
                  <div key={rp.panelIndex} className="comic-panel-frame p-3 bg-[#FFFDF8]">
                    <p className="text-[11.5px] font-semibold text-[#1D4D4F] mb-2">{rp.caption}</p>
                    {rp.bubbles.map((b, bi) => (
                      <div key={bi} className="bg-[#F3EDE2] rounded-xl px-3 py-2 mb-1.5 border border-[#E6DFD1]">
                        <span className="text-[9.5px] font-bold uppercase text-[#C85A32]">{b.speaker}: </span>
                        <span className="text-[12.5px] text-[#1A1916]">{b.text}</span>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            )}

            {/* Bonus 1-Button "Change One Moment" (What If?) */}
            <form
              onSubmit={handleWhatIf}
              className="mx-0.5 p-4 rounded-2xl bg-[#F3EDE2] border border-[#E6DFD1]"
            >
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.08em] text-[#C85A32] mb-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                Change One Moment · What If?
              </div>
              <p className="text-[12px] text-[#6B675E] mb-2.5">
                Type an alternate choice and watch the next 2 comic dialogue overlays rewrite.
              </p>
              <div className="flex gap-2">
                <input
                  value={whatIfInput}
                  onChange={(e) => setWhatIfInput(e.target.value)}
                  placeholder="e.g. Shakuntala greets Durvasa right away..."
                  className="flex-1 h-9 px-3 rounded-xl bg-[#FFFDF8] border border-[#E6DFD1] text-[12.5px] text-[#1A1916] outline-none focus:border-[#1D4D4F]"
                />
                <button
                  type="submit"
                  disabled={whatIfLoading}
                  className="px-3.5 h-9 rounded-xl bg-[#C85A32] text-[#FAF6EE] text-[12px] font-semibold shrink-0 disabled:opacity-60"
                >
                  {whatIfLoading ? "…" : "Rewrite"}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>

      {/* Tap-Any-Word Sandhi / Glossary Popover */}
      {wordEntry && (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-28px)] max-w-[396px] rounded-2xl bg-[#FFFDF8] border border-[#1D4D4F]/25 shadow-2xl p-4">
          <div className="flex items-start justify-between gap-2 mb-1.5">
            <div>
              <h4 className={`${sourceLangMeta.fontClass} text-[20px] font-semibold text-[#1A1916]`}>
                {wordEntry.word}
              </h4>
              <p className="font-serif-en italic text-[12.5px] text-[#1D4D4F]">
                {wordEntry.transliteration}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setWordEntry(null)}
              className="p-1 rounded-full text-[#6B675E] hover:bg-[#F3EDE2]"
              aria-label="Close decode popover"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          {!wordLoading && (
            <div className="space-y-1 text-[12.5px]">
              <p><span className="font-semibold text-[#6B675E]">Split:</span> {wordEntry.sandhiSplit}</p>
              <p><span className="font-semibold text-[#6B675E]">Meaning:</span> {wordEntry.rootMeaning}</p>
              <p className="text-[#6B675E] leading-snug pt-0.5">{wordEntry.contextNote}</p>
            </div>
          )}
        </div>
      )}

      {/* Bottom 5-Icon Utility Toolbar */}
      <footer className="absolute bottom-0 left-0 right-0 z-20 glass-pill !rounded-none !border-x-0 !border-b-0 border-t border-[#E6DFD1] px-2 h-14 flex items-center justify-around">
        <button
          type="button"
          onClick={() => setDrawer("chat")}
          className="flex flex-col items-center gap-0.5 text-[#1D4D4F] p-2"
          aria-label="Ask the Book"
        >
          <MessageSquareText className="w-[19px] h-[19px]" />
        </button>
        <button
          type="button"
          onClick={() => setDrawer("toc")}
          className="flex flex-col items-center gap-0.5 text-[#1D4D4F] p-2"
          aria-label="Table of contents"
        >
          <List className="w-[19px] h-[19px]" />
        </button>
        <button
          type="button"
          onClick={() => setDrawer("player")}
          className={`flex items-center justify-center w-9 h-9 rounded-full transition-colors ${
            isPlayingAudio ? "bg-[#C85A32] text-[#FAF6EE]" : "text-[#1D4D4F] hover:bg-[#DCE7E4]"
          }`}
          aria-label="Listen with Bulbul audio"
        >
          <Headphones className="w-[19px] h-[19px]" />
        </button>
        <button
          type="button"
          onClick={() => setDrawer("aa")}
          className="font-serif-en text-[16px] font-semibold text-[#1D4D4F] px-2.5 py-1.5"
          aria-label="Typography and decode settings"
        >
          AA
        </button>
        <button
          type="button"
          onClick={() =>
            onBookmarkShloka(
              chapter.originalText.split("\n")[0],
              translatedText.split("\n")[0] || chapter.journeyNode.coreIdea,
              translitText?.split("\n")[0]
            )
          }
          className="flex flex-col items-center gap-0.5 text-[#1D4D4F] p-2"
          aria-label="Save shloka card or highlight"
        >
          <Bookmark className="w-[19px] h-[19px]" />
        </button>
      </footer>

      {/* Contextual Bottom Sheets */}
      {drawer && (
        <div
          className="absolute inset-0 z-50 bg-[#1A1916]/25 backdrop-blur-[2px] flex items-end"
          onClick={() => setDrawer(null)}
        >
          <div
            className="w-full max-h-[75%] overflow-y-auto rounded-t-3xl bg-[#FAF6EE] border-t border-[#E6DFD1] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-serif-en text-[21px] font-medium text-[#1A1916]">
                {drawer === "lang" && "Target Language"}
                {drawer === "toc" && "Chapters & Sections"}
                {drawer === "aa" && "Reading & Decode"}
                {drawer === "chat" && "Ask the Book"}
                {drawer === "player" && "Bulbul Audio Narrator"}
              </h3>
              <button type="button" onClick={() => setDrawer(null)} className="text-[13px] font-semibold text-[#1D4D4F]">
                Done
              </button>
            </div>

            {drawer === "lang" && (
              <div className="grid grid-cols-2 gap-2">
                {SUPPORTED_LANGUAGES.map((l) => (
                  <button
                    key={l.code}
                    type="button"
                    onClick={() => {
                      onChangeLang(l.code);
                      setDrawer(null);
                    }}
                    className={`p-3 rounded-xl border text-left transition-colors ${
                      targetLang === l.code
                        ? "bg-[#1D4D4F] border-[#1D4D4F] text-[#FAF6EE]"
                        : "bg-[#F3EDE2] border-[#E6DFD1] text-[#1A1916]"
                    }`}
                  >
                    <p className="text-[13.5px] font-semibold">{l.nativeLabel}</p>
                    <p className="text-[11px] opacity-75">{l.label}</p>
                  </button>
                ))}
              </div>
            )}

            {drawer === "toc" && (
              <div className="space-y-2">
                {doc.chapters.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      onSelectChapter(c.id);
                      setDrawer(null);
                    }}
                    className={`w-full text-left p-3.5 rounded-xl border ${
                      c.id === chapter.id
                        ? "bg-[#DCE7E4] border-[#1D4D4F]/30 text-[#1D4D4F]"
                        : "bg-[#F3EDE2] border-[#E6DFD1] text-[#1A1916]"
                    }`}
                  >
                    <p className="text-[11px] uppercase tracking-wider font-semibold opacity-70">
                      Section {c.index} · {Math.round(c.masteryScore * 100)}% Mastery
                    </p>
                    <p className="font-serif-en text-[17px] font-medium mt-0.5">{c.title}</p>
                  </button>
                ))}
              </div>
            )}

            {drawer === "aa" && (
              <div className="space-y-4">
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setFontScale((s) => Math.max(0.85, +(s - 0.08).toFixed(2)))}
                    className="flex-1 h-10 rounded-xl bg-[#F3EDE2] border border-[#E6DFD1] font-serif-en text-[14px] font-semibold"
                  >
                    A−
                  </button>
                  <button
                    type="button"
                    onClick={() => setFontScale(1)}
                    className="flex-1 h-10 rounded-xl bg-[#F3EDE2] border border-[#E6DFD1] text-[12px] font-semibold"
                  >
                    Reset
                  </button>
                  <button
                    type="button"
                    onClick={() => setFontScale((s) => Math.min(1.25, +(s + 0.08).toFixed(2)))}
                    className="flex-1 h-10 rounded-xl bg-[#F3EDE2] border border-[#E6DFD1] font-serif-en text-[19px] font-semibold"
                  >
                    A+
                  </button>
                </div>

                <label className="flex items-center justify-between p-3 rounded-xl bg-[#F3EDE2] border border-[#E6DFD1]">
                  <span className="text-[13.5px] font-medium">Dual-View (Original above Translation)</span>
                  <input type="checkbox" checked={dualView} onChange={(e) => setDualView(e.target.checked)} className="accent-[#1D4D4F] w-4 h-4" />
                </label>

                <label className="flex items-center justify-between p-3 rounded-xl bg-[#F3EDE2] border border-[#E6DFD1]">
                  <span className="text-[13.5px] font-medium">IAST / Roman Transliteration</span>
                  <input type="checkbox" checked={showTranslit} onChange={(e) => setShowTranslit(e.target.checked)} className="accent-[#1D4D4F] w-4 h-4" />
                </label>

                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6B675E] mb-2">
                    Translation Tone
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {(["formal", "conversational"] as const).map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setTone(t)}
                        className={`h-10 rounded-xl text-[12.5px] font-semibold border ${
                          tone === t
                            ? "bg-[#1D4D4F] border-[#1D4D4F] text-[#FAF6EE]"
                            : "bg-[#F3EDE2] border-[#E6DFD1] text-[#1A1916]"
                        }`}
                      >
                        {t === "formal" ? "Formal / Literary" : "Conversational"}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {drawer === "chat" && (
              <div className="space-y-3">
                <div className="space-y-2 max-h-56 overflow-y-auto">
                  {chatMessages.length === 0 && (
                    <p className="text-[13px] text-[#6B675E] bg-[#F3EDE2] p-3 rounded-xl border border-[#E6DFD1]">
                      Ask anything about “{chapter.title}” — grounded strictly in this chapter via Sarvam 105B.
                    </p>
                  )}
                  {chatMessages.map((m, i) => (
                    <div
                      key={i}
                      className={`p-3 rounded-2xl text-[13px] leading-relaxed ${
                        m.role === "user"
                          ? "bg-[#1D4D4F] text-[#FAF6EE] ml-8"
                          : "bg-[#F3EDE2] text-[#1A1916] mr-6 border border-[#E6DFD1]"
                      }`}
                    >
                      {m.text}
                    </div>
                  ))}
                  {chatLoading && <p className="text-[12px] text-[#6B675E]">Thinking…</p>}
                </div>
                <form onSubmit={handleAskBook} className="flex gap-2">
                  <input
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    placeholder="Why did this happen?"
                    className="flex-1 h-10 px-3 rounded-xl bg-[#FFFDF8] border border-[#E6DFD1] text-[13px] outline-none focus:border-[#1D4D4F]"
                  />
                  <button
                    type="submit"
                    className="px-4 h-10 rounded-xl bg-[#1A1916] text-[#FAF6EE] text-[12.5px] font-semibold"
                  >
                    Ask
                  </button>
                </form>
              </div>
            )}

            {drawer === "player" && (
              <div className="space-y-3">
                <p className="text-[13px] text-[#6B675E]">
                  Narrating via <strong className="text-[#1A1916]">bulbul:v4-flash</strong> ({targetLangMeta.nativeLabel}) · Persona: {narratorPersona}
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => onPlayAudio(chapter.originalText, doc.sourceLanguage, narratorPersona)}
                    className="h-11 rounded-xl bg-[#F3EDE2] border border-[#E6DFD1] text-[13px] font-semibold text-[#1A1916]"
                  >
                    Chant / Original
                  </button>
                  <button
                    type="button"
                    onClick={() => onPlayAudio(translatedText || chapter.journeyNode.coreIdea, targetLang, narratorPersona)}
                    className="h-11 rounded-xl bg-[#1D4D4F] text-[#FAF6EE] text-[13px] font-semibold"
                  >
                    Play Translation
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
