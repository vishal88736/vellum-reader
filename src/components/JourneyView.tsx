"use client";

import React, { useState } from "react";
import { BookOpen, CheckCircle2, Cloud, Flame, Lock, MapPin, Shield, Sparkles } from "lucide-react";
import type { ChapterRecord, DiaryDay, DocumentRecord } from "@/lib/schemas";
import { EditorialArt } from "./Artworks";

function StampGlyph({ name }: { name: string }) {
  const cls = "w-5 h-5";
  switch (name) {
    case "flame": return <Flame className={cls} />;
    case "cloud": return <Cloud className={cls} />;
    case "shield": return <Shield className={cls} />;
    case "microchip": return <Sparkles className={cls} />;
    default: return <MapPin className={cls} />;
  }
}

export function JourneyView({
  documents,
  diary,
  onOpenChapter,
}: {
  documents: DocumentRecord[];
  diary: DiaryDay[];
  onOpenChapter: (docId: string, chapterId: string) => void;
}) {
  const [subTab, setSubTab] = useState<"map" | "diary">("map");
  const [selectedDocId, setSelectedDocId] = useState<string>("meghaduta");
  const [selectedChapter, setSelectedChapter] = useState<ChapterRecord | null>(null);
  const [selectedDiaryDate, setSelectedDiaryDate] = useState<number>(25);

  const activeDoc = documents.find((d) => d.id === selectedDocId) ?? documents[0];
  const activeDiary = diary.find((d) => d.date === selectedDiaryDate) ?? diary[diary.length - 1];
  const streak = diary.filter((d) => d.itemsCompleted > 0).length;

  return (
    <div className="px-4 pt-5 pb-28">
      <div className="flex items-center justify-between mb-4">
        <h1 className="font-serif-en text-[34px] font-medium tracking-tight text-[#1A1916]">
          Journey
        </h1>
        <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-[#DCE7E4] text-[#1D4D4F]">
          {streak}-day streak
        </span>
      </div>

      {/* Top Toggle: Book Journey Map vs Reading Diary */}
      <div className="grid grid-cols-2 p-1 rounded-full bg-[#F3EDE2] border border-[#E6DFD1] mb-5">
        <button
          type="button"
          onClick={() => setSubTab("map")}
          className={`h-8 rounded-full text-[12.5px] font-semibold transition-all ${
            subTab === "map" ? "bg-[#1D4D4F] text-[#FAF6EE]" : "text-[#6B675E]"
          }`}
        >
          Book Journey Map
        </button>
        <button
          type="button"
          onClick={() => setSubTab("diary")}
          className={`h-8 rounded-full text-[12.5px] font-semibold transition-all ${
            subTab === "diary" ? "bg-[#1D4D4F] text-[#FAF6EE]" : "text-[#6B675E]"
          }`}
        >
          Reading Diary
        </button>
      </div>

      {subTab === "map" ? (
        <>
          {/* Book selector pills */}
          <div className="flex gap-2 overflow-x-auto no-scrollbar pb-2 mb-4">
            {documents.map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => {
                  setSelectedDocId(d.id);
                  setSelectedChapter(null);
                }}
                className={`px-3.5 h-8 rounded-full text-[12px] font-semibold whitespace-nowrap border transition-colors ${
                  d.id === activeDoc.id
                    ? "bg-[#1A1916] border-[#1A1916] text-[#FAF6EE]"
                    : "bg-[#F3EDE2] border-[#E6DFD1] text-[#6B675E]"
                }`}
              >
                {d.title.split(":")[0]}
              </button>
            ))}
          </div>

          {/* Interactive Hand-Drawn Ink SVG Path */}
          <div className="relative rounded-3xl bg-[#F3EDE2] border border-[#E6DFD1] p-5 overflow-hidden">
            <p className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-[#1D4D4F] mb-1">
              {activeDoc.contentType === "research_paper" ? "Concept Route" : "Story Route"}
            </p>
            <h2 className="font-serif-en text-[22px] font-medium text-[#1A1916] mb-5">
              {activeDoc.title}
            </h2>

            <div className="relative pl-1">
              {/* Vertical hand-drawn dashed ink spine */}
              <svg
                className="absolute left-[26px] top-6 bottom-6 w-6 h-[calc(100%-48px)] pointer-events-none"
                viewBox="0 0 24 200"
                preserveAspectRatio="none"
              >
                <path
                  d="M12 0 C22 45 2 90 12 135 C18 165 8 185 12 200"
                  fill="none"
                  stroke="#1A1916"
                  strokeOpacity="0.28"
                  strokeWidth="2"
                  strokeDasharray="4 6"
                  strokeLinecap="round"
                />
              </svg>

              <div className="space-y-6 relative z-10">
                {activeDoc.chapters.map((ch) => {
                  const status = ch.journeyNode.status;
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => setSelectedChapter(ch)}
                      className="w-full flex items-start gap-4 text-left group"
                    >
                      <div
                        className={`w-12 h-12 rounded-2xl shrink-0 flex items-center justify-center border-[1.5px] transition-transform group-hover:scale-105 ${
                          status === "mastered"
                            ? "bg-[#1D4D4F] border-[#1A1916] text-[#FAF6EE] shadow-md"
                            : status === "unlocked"
                            ? "bg-[#FFFDF8] border-[#1A1916] text-[#C85A32]"
                            : "bg-[#FAF6EE]/60 border-dashed border-[#6B675E]/50 text-[#6B675E]/70"
                        }`}
                      >
                        {status === "mastered" ? (
                          <CheckCircle2 className="w-5 h-5" />
                        ) : status === "locked" ? (
                          <Lock className="w-4 h-4" />
                        ) : (
                          <StampGlyph name={ch.journeyNode.stampIcon} />
                        )}
                      </div>

                      <div className="flex-1 bg-[#FFFDF8] rounded-2xl p-3.5 border border-[#E6DFD1] group-hover:border-[#1D4D4F]/40 transition-colors">
                        <div className="flex items-center justify-between gap-2 mb-0.5">
                          <span className="text-[10.5px] font-bold uppercase tracking-[0.08em] text-[#C85A32]">
                            {ch.journeyNode.locationName}
                          </span>
                          <span className="text-[10.5px] font-semibold text-[#6B675E]">
                            {Math.round(ch.masteryScore * 100)}%
                          </span>
                        </div>
                        <p className="font-serif-en text-[17px] font-medium text-[#1A1916] leading-snug">
                          {ch.journeyNode.coreIdea}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Node Bottom Sheet */}
          {selectedChapter && (
            <div className="mt-4 rounded-3xl bg-[#FFFDF8] border border-[#1D4D4F]/25 shadow-lg p-5">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-[#1D4D4F]">
                  {selectedChapter.journeyNode.locationName} · Mastery {Math.round(selectedChapter.masteryScore * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedChapter(null)}
                  className="text-[12px] font-semibold text-[#6B675E]"
                >
                  Close
                </button>
              </div>
              <h3 className="font-serif-en text-[22px] font-medium text-[#1A1916] mb-3">
                {selectedChapter.title}
              </h3>
              <ul className="space-y-1.5 mb-3">
                {selectedChapter.journeyNode.summaryBullets.map((b, i) => (
                  <li key={i} className="text-[13px] text-[#1A1916] flex gap-2">
                    <span className="text-[#C85A32] font-bold">·</span>
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
              {selectedChapter.journeyNode.keyQuote && (
                <blockquote className="font-serif-en italic text-[14px] text-[#6B675E] border-l-2 border-[#C85A32] pl-3 mb-4">
                  {selectedChapter.journeyNode.keyQuote}
                </blockquote>
              )}
              <button
                type="button"
                onClick={() => onOpenChapter(activeDoc.id, selectedChapter.id)}
                className="w-full h-10 rounded-full bg-[#1A1916] text-[#FAF6EE] text-[13px] font-semibold inline-flex items-center justify-center gap-2"
              >
                <BookOpen className="w-4 h-4" />
                {selectedChapter.masteryScore < 0.75 ? "Review Chapter" : "Read Chapter"}
              </button>
            </div>
          )}
        </>
      ) : (
        /* Reading Diary Calendar */
        <div className="space-y-4">
          <div className="rounded-3xl bg-[#F3EDE2] border border-[#E6DFD1] p-4">
            <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-[#1D4D4F] mb-3">
              December 2026
            </p>
            <div className="grid grid-cols-7 gap-1.5">
              {diary.map((d) => {
                const selected = d.date === selectedDiaryDate;
                return (
                  <button
                    key={d.date}
                    type="button"
                    onClick={() => setSelectedDiaryDate(d.date)}
                    className="flex flex-col items-center gap-1"
                  >
                    <span className="text-[10px] font-medium text-[#6B675E]">{d.dayLabel}</span>
                    <div
                      className={`relative w-full aspect-[0.78] rounded-lg overflow-hidden border ${
                        selected
                          ? "border-[#C85A32] border-2 shadow-sm"
                          : "border-[#E6DFD1] bg-[#FAF6EE]"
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
                );
              })}
            </div>
          </div>

          <div className="rounded-2xl bg-[#FFFDF8] border border-[#E6DFD1] p-4">
            <h3 className="font-serif-en text-[22px] font-medium text-[#1A1916]">
              December {activeDiary.date}, 2026
            </h3>
            <p className="text-[12px] font-semibold text-[#1D4D4F] mt-1">
              {activeDiary.itemsCompleted} completed · {activeDiary.minutesRead} mins read
            </p>
            <p className="text-[13.5px] text-[#6B675E] mt-2">
              {activeDiary.completedDocTitle
                ? `Stamped with ${activeDiary.completedDocTitle}.`
                : "Rest day — open a chapter or daily micro-comic to stamp this square."}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
