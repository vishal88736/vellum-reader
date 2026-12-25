"use client";

import React, { useState } from "react";
import { Check, Download, Plus, UploadCloud, X } from "lucide-react";
import { BULBUL_PERSONAS, SUPPORTED_LANGUAGES, type DocumentRecord } from "@/lib/schemas";
import { EditorialArt } from "./Artworks";
import { PostageStampLoader } from "./PostageStampLoader";

export function LibraryView({
  documents,
  targetLang,
  narratorPersona,
  uploadOpen,
  onToggleUpload,
  onChangeLang,
  onChangePersona,
  onOpenDoc,
  onDocumentUploaded,
}: {
  documents: DocumentRecord[];
  targetLang: string;
  narratorPersona: string;
  uploadOpen: boolean;
  onToggleUpload: (open: boolean) => void;
  onChangeLang: (code: string) => void;
  onChangePersona: (persona: string) => void;
  onOpenDoc: (docId: string) => void;
  onDocumentUploaded: (doc: DocumentRecord) => void;
}) {
  const [pillarFilter, setPillarFilter] = useState("all");
  const [uploadTitle, setUploadTitle] = useState("");
  const [pastedText, setPastedText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [stepLabel, setStepLabel] = useState("Running Sarvam Vision OCR…");

  const filtered = documents.filter((d) => {
    if (pillarFilter === "all") return true;
    return d.contentType === pillarFilter;
  });

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!file && !pastedText.trim()) return;
    setUploading(true);
    setStepLabel("Submitting to Sarvam Vision (sarvam-vision)…");
    const stepTimer = setTimeout(() => setStepLabel("Detecting language & extracting key facts…"), 1200);
    try {
      const fd = new FormData();
      if (file) fd.append("file", file);
      if (pastedText.trim()) fd.append("pastedText", pastedText.trim());
      if (uploadTitle.trim()) fd.append("title", uploadTitle.trim());
      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const data = await res.json();
      if (res.ok && data.document) {
        onDocumentUploaded(data.document);
        setFile(null);
        setPastedText("");
        setUploadTitle("");
        onToggleUpload(false);
      }
    } finally {
      clearTimeout(stepTimer);
      setUploading(false);
    }
  }

  return (
    <div className="px-4 pt-5 pb-28 space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="font-serif-en text-[34px] font-medium tracking-tight text-[#1A1916]">
          Library
        </h1>
        <button
          type="button"
          onClick={() => onToggleUpload(true)}
          className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full bg-[#1D4D4F] text-[#FAF6EE] text-[12.5px] font-semibold"
        >
          <Plus className="w-4 h-4" />
          Upload
        </button>
      </div>

      {/* 4-Pillar Filters */}
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1">
        {(
          [
            ["all", "All Shelf"],
            ["sanskrit_classic", "Sanskrit"],
            ["regional_classic", "Regional"],
            ["research_paper", "Papers"],
            ["nonfiction", "Books"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setPillarFilter(key)}
            className={`px-3.5 h-8 rounded-full text-[12px] font-semibold whitespace-nowrap border ${
              pillarFilter === key
                ? "bg-[#1A1916] border-[#1A1916] text-[#FAF6EE]"
                : "bg-[#F3EDE2] border-[#E6DFD1] text-[#6B675E]"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Seeded + Uploaded Shelf */}
      <div className="divide-y divide-[#E6DFD1]">
        {filtered.map((d) => (
          <button
            key={d.id}
            type="button"
            onClick={() => onOpenDoc(d.id)}
            className="w-full py-3.5 flex items-start gap-3.5 text-left group"
          >
            <div className="w-16 h-16 rounded-xl overflow-hidden shrink-0 border border-[#E6DFD1] shadow-xs">
              <EditorialArt artKey={d.coverArtKey} imageUrl={d.coverUrl} />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-[10.5px] font-bold uppercase tracking-[0.08em] text-[#1D4D4F]">
                {d.shelfLabel}
              </p>
              <h3 className="font-serif-en text-[18px] font-medium leading-snug text-[#1A1916] group-hover:text-[#1D4D4F]">
                {d.title}
              </h3>
              <p className="text-[12px] text-[#6B675E] truncate">{d.author} · {d.dateLabel}</p>
            </div>
            <span className="text-[11px] font-semibold text-[#6B675E] mt-1 shrink-0">
              {Math.round(d.chapters[0].masteryScore * 100)}%
            </span>
          </button>
        ))}
      </div>

      {/* Default Target Language Checklist */}
      <section className="rounded-3xl bg-[#F3EDE2] border border-[#E6DFD1] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-serif-en text-[20px] font-medium text-[#1A1916]">
            Language & Narrator
          </h2>
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1D4D4F]">
            <Download className="w-3.5 h-3.5" />
            PDF Export Ready
          </span>
        </div>

        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#6B675E] mb-1.5">
            Preferred Bulbul v4 Voice
          </p>
          <select
            value={narratorPersona}
            onChange={(e) => onChangePersona(e.target.value)}
            className="w-full h-10 px-3 rounded-xl bg-[#FFFDF8] border border-[#E6DFD1] text-[12.5px] text-[#1A1916]"
          >
            {BULBUL_PERSONAS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </div>

        <div className="divide-y divide-[#E6DFD1]/80 max-h-60 overflow-y-auto no-scrollbar">
          {SUPPORTED_LANGUAGES.map((l) => {
            const active = targetLang === l.code;
            return (
              <button
                key={l.code}
                type="button"
                onClick={() => onChangeLang(l.code)}
                className="w-full py-2.5 flex items-center justify-between text-left"
              >
                <span className="text-[13.5px] font-medium text-[#1A1916]">
                  {l.label}{" "}
                  <span className="text-[#6B675E] text-[12.5px]">· {l.nativeLabel}</span>
                </span>
                {active && <Check className="w-4 h-4 text-[#1D4D4F]" />}
              </button>
            );
          })}
        </div>
      </section>

      {/* Upload Anything Modal */}
      {uploadOpen && (
        <div
          className="absolute inset-0 z-50 bg-[#1A1916]/30 backdrop-blur-[2px] flex items-end"
          onClick={() => !uploading && onToggleUpload(false)}
        >
          <div
            className="w-full rounded-t-3xl bg-[#FAF6EE] border-t border-[#E6DFD1] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-serif-en text-[22px] font-medium text-[#1A1916]">
                Upload Anything
              </h2>
              <button
                type="button"
                onClick={() => onToggleUpload(false)}
                className="p-1 text-[#6B675E]"
                aria-label="Close upload modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {uploading ? (
              <PostageStampLoader
                title={uploadTitle || file?.name || "Ingesting your reading…"}
                stepText={stepLabel}
                artKey="aiStamp"
              />
            ) : (
              <form onSubmit={handleUpload} className="space-y-3">
                <label className="block border-[1.5px] border-dashed border-[#1D4D4F]/40 bg-[#F3EDE2] rounded-2xl p-4 text-center cursor-pointer hover:border-[#1D4D4F]">
                  <UploadCloud className="w-6 h-6 mx-auto text-[#1D4D4F] mb-1.5" />
                  <p className="text-[13px] font-semibold text-[#1A1916]">
                    {file ? file.name : "Choose PDF, Scan (JPG/PNG), EPUB, DOCX, or TXT"}
                  </p>
                  <p className="text-[11px] text-[#6B675E] mt-0.5">
                    Auto-parsed with Sarvam Vision (`sarvam-vision`)
                  </p>
                  <input
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png,.epub,.docx,.txt,.md"
                    className="sr-only"
                    onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                  />
                </label>

                <input
                  value={uploadTitle}
                  onChange={(e) => setUploadTitle(e.target.value)}
                  placeholder="Optional title"
                  className="w-full h-10 px-3 rounded-xl bg-[#FFFDF8] border border-[#E6DFD1] text-[13px] outline-none focus:border-[#1D4D4F]"
                />
                <textarea
                  rows={3}
                  value={pastedText}
                  onChange={(e) => setPastedText(e.target.value)}
                  placeholder="Or paste a Sanskrit shloka, poem, research abstract, or chapter excerpt…"
                  className="w-full p-3 rounded-xl bg-[#FFFDF8] border border-[#E6DFD1] text-[13px] outline-none focus:border-[#1D4D4F] resize-none"
                />
                <button
                  type="submit"
                  disabled={!file && !pastedText.trim()}
                  className="w-full h-11 rounded-full bg-[#1A1916] text-[#FAF6EE] text-[13.5px] font-semibold disabled:opacity-50"
                >
                  Parse & Add to Shelf
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
