import { create } from "zustand";
import {
  createInitialSrsState,
  reviewSrsCard,
  type AudioMode,
  type ContentBlock,
  type DocumentSummary,
  type SrsRating,
  type SrsState,
} from "@akshara/schema";

export type ReaderMode = "read" | "comic" | "listen";
export type ReaderTheme = "parchment" | "light" | "night";
export type ReaderFontFamily = "serif" | "sans" | "indic";
export type LineHeightMode = "cozy" | "indic" | "airy";

export interface TypographySettings {
  fontSize: number; // 15..26
  lineHeightMode: LineHeightMode;
  fontFamily: ReaderFontFamily;
  focusBeam: boolean;
  theme: ReaderTheme;
}

export interface VaultItem {
  id: string;
  documentId: string;
  documentTitle: string;
  chapterIndex: number;
  pageNumber: number;
  blockId: string;
  kind: "vocab" | "term" | "sandhi" | "highlight" | "qa";
  sourceText: string;
  translatedText: string;
  contextSentence: string;
  sourceLanguage: string;
  targetLanguage: string;
  createdAt: string;
  srs: SrsState;
}

export interface ReadingProgress {
  blockId: string;
  chapterIndex: number;
  pageNumber: number;
  ratio: number; // 0..1
}

export interface UploadJobState {
  active: boolean;
  documentId: string | null;
  fileName: string;
  stage: "queued" | "parsing_layout" | "cleaning_blocks" | "rendering_previews" | "ready" | "failed";
  progressPercent: number;
  error: string | null;
}

export interface MiniPlayerSnapshot {
  documentId: string;
  documentTitle: string;
  mode: AudioMode;
  language: string;
  codeMix: boolean;
  isPlaying: boolean;
  positionMs: number;
  durationMs: number;
  playbackRate: number;
  amplitude: number;
  activeLine: string;
  controls: {
    toggle: () => void;
    skipBy: (deltaMs: number) => void;
    cycleRate: () => void;
  } | null;
}

interface AksharaState {
  // Navigation & shell
  sidebarCollapsed: boolean;
  setSidebarCollapsed: (collapsed: boolean) => void;
  toggleSidebar: () => void;

  // Library
  documents: DocumentSummary[];
  setDocuments: (docs: DocumentSummary[]) => void;
  upsertDocument: (doc: DocumentSummary) => void;

  // Cached blocks keyed by documentId
  blocksByDoc: Record<string, ContentBlock[]>;
  setDocumentBlocks: (documentId: string, blocks: ContentBlock[]) => void;

  // Shared reader sync across Read · Comic · Listen
  activeDocId: string | null;
  setActiveDocId: (docId: string | null) => void;
  activeBlockId: string | null;
  setActiveBlockId: (blockId: string | null) => void;
  readerMode: ReaderMode;
  setReaderMode: (mode: ReaderMode) => void;

  // Per-document reading progress
  progressByDoc: Record<string, ReadingProgress>;
  updateProgress: (documentId: string, progress: ReadingProgress) => void;

  // Typography & theme
  typography: TypographySettings;
  updateTypography: (patch: Partial<TypographySettings>) => void;

  // Bilingual translate target language
  targetLanguage: string;
  setTargetLanguage: (lang: string) => void;

  // Saved Vault items & SRS retention
  vaultItems: VaultItem[];
  saveToVault: (
    item: Omit<VaultItem, "id" | "createdAt" | "srs" | "chapterIndex" | "pageNumber" | "kind" | "contextSentence"> & {
      chapterIndex?: number;
      pageNumber?: number;
      kind?: VaultItem["kind"];
      contextSentence?: string;
    },
  ) => void;
  reviewVaultCard: (id: string, rating: SrsRating) => void;
  removeFromVault: (id: string) => void;
  streakDays: number;
  incrementStreak: () => void;

  // Offline Commute Pack IDs
  offlineDocIds: string[];
  setOfflineDocIds: (ids: string[]) => void;
  markDocOffline: (docId: string, cached: boolean) => void;

  // Upload status
  uploadJob: UploadJobState;
  setUploadJob: (patch: Partial<UploadJobState>) => void;
  resetUploadJob: () => void;

  // Persistent Mini-Player state
  miniPlayer: MiniPlayerSnapshot | null;
  setMiniPlayer: (patch: Partial<MiniPlayerSnapshot> | null) => void;
}

const INITIAL_UPLOAD_JOB: UploadJobState = {
  active: false,
  documentId: null,
  fileName: "",
  stage: "queued",
  progressPercent: 0,
  error: null,
};

export const LINE_HEIGHT_MULTIPLIERS: Record<LineHeightMode, number> = {
  cozy: 1.5,
  indic: 1.75,
  airy: 1.95,
};

export const useAksharaStore = create<AksharaState>((set) => ({
  sidebarCollapsed: false,
  setSidebarCollapsed: (collapsed) => set({ sidebarCollapsed: collapsed }),
  toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),

  documents: [],
  setDocuments: (docs) => set({ documents: docs }),
  upsertDocument: (doc) =>
    set((s) => {
      const idx = s.documents.findIndex((d) => d.id === doc.id);
      if (idx === -1) return { documents: [doc, ...s.documents] };
      const next = [...s.documents];
      next[idx] = doc;
      return { documents: next };
    }),

  blocksByDoc: {},
  setDocumentBlocks: (documentId, blocks) =>
    set((s) => ({ blocksByDoc: { ...s.blocksByDoc, [documentId]: blocks } })),

  activeDocId: null,
  setActiveDocId: (docId) => set({ activeDocId: docId }),
  activeBlockId: null,
  setActiveBlockId: (blockId) => set({ activeBlockId: blockId }),
  readerMode: "read",
  setReaderMode: (mode) => set({ readerMode: mode }),

  progressByDoc: {},
  updateProgress: (documentId, progress) =>
    set((s) => ({
      progressByDoc: { ...s.progressByDoc, [documentId]: progress },
      documents: s.documents.map((doc) =>
        doc.id === documentId
          ? {
              ...doc,
              progress: progress.ratio,
              current_chapter: progress.chapterIndex,
              current_page: progress.pageNumber,
            }
          : doc,
      ),
    })),

  typography: {
    fontSize: 18,
    lineHeightMode: "indic",
    fontFamily: "serif",
    focusBeam: false,
    theme: "parchment",
  },
  updateTypography: (patch) =>
    set((s) => ({ typography: { ...s.typography, ...patch } })),

  targetLanguage: "hi",
  setTargetLanguage: (lang) => set({ targetLanguage: lang }),

  vaultItems: [
    {
      id: "seed_vault_1",
      documentId: "sample_akshara_sanskrit",
      documentTitle: "अक्षर — Sound, Script & Clarity",
      chapterIndex: 0,
      pageNumber: 1,
      blockId: "ch01_p001",
      kind: "sandhi",
      sourceText: "अक्षरः",
      translatedText: "that which does not perish or decay (न + क्षरति)",
      contextSentence: "अक्षर — न क्षरति इति अक्षरः।",
      sourceLanguage: "sa",
      targetLanguage: "en",
      createdAt: "2026-12-20T09:00:00Z",
      srs: createInitialSrsState(new Date("2026-12-20T09:00:00Z")),
    },
    {
      id: "seed_vault_2",
      documentId: "sample_attention",
      documentTitle: "Attention & Long-Form Memory",
      chapterIndex: 0,
      pageNumber: 1,
      blockId: "ch01_p004",
      kind: "term",
      sourceText: "memory stability (S)",
      translatedText: "स्मृति-स्थिरता — how slowly recall decays over elapsed time",
      contextSentence:
        "In the decay curve above, where R is retention score, t denotes time elapsed since last recall, and S represents memory stability strengthened by active questioning [2].",
      sourceLanguage: "en",
      targetLanguage: "hi",
      createdAt: "2026-12-21T11:30:00Z",
      srs: createInitialSrsState(new Date("2026-12-21T11:30:00Z")),
    },
  ],
  saveToVault: (item) =>
    set((s) => {
      const exists = s.vaultItems.some(
        (v) =>
          v.documentId === item.documentId &&
          v.blockId === item.blockId &&
          v.sourceText === item.sourceText &&
          v.targetLanguage === item.targetLanguage,
      );
      if (exists) return s;
      const entry: VaultItem = {
        id: `vault_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        documentId: item.documentId,
        documentTitle: item.documentTitle,
        chapterIndex: item.chapterIndex ?? 0,
        pageNumber: item.pageNumber ?? 1,
        blockId: item.blockId,
        kind: item.kind ?? "vocab",
        sourceText: item.sourceText,
        translatedText: item.translatedText,
        contextSentence: item.contextSentence ?? item.sourceText,
        sourceLanguage: item.sourceLanguage,
        targetLanguage: item.targetLanguage,
        createdAt: new Date().toISOString(),
        srs: createInitialSrsState(),
      };
      return { vaultItems: [entry, ...s.vaultItems] };
    }),
  reviewVaultCard: (id, rating) =>
    set((s) => ({
      vaultItems: s.vaultItems.map((item) =>
        item.id === id ? { ...item, srs: reviewSrsCard(item.srs, rating) } : item,
      ),
    })),
  removeFromVault: (id) =>
    set((s) => ({ vaultItems: s.vaultItems.filter((v) => v.id !== id) })),
  streakDays: 4,
  incrementStreak: () => set((s) => ({ streakDays: s.streakDays + 1 })),

  offlineDocIds: [],
  setOfflineDocIds: (ids) => set({ offlineDocIds: ids }),
  markDocOffline: (docId, cached) =>
    set((s) => ({
      offlineDocIds: cached
        ? Array.from(new Set([...s.offlineDocIds, docId]))
        : s.offlineDocIds.filter((id) => id !== docId),
    })),

  uploadJob: INITIAL_UPLOAD_JOB,
  setUploadJob: (patch) => set((s) => ({ uploadJob: { ...s.uploadJob, ...patch } })),
  resetUploadJob: () => set({ uploadJob: INITIAL_UPLOAD_JOB }),

  miniPlayer: null,
  setMiniPlayer: (patch) =>
    set((s) => {
      if (patch === null) return { miniPlayer: null };
      if (!s.miniPlayer) {
        return {
          miniPlayer: {
            documentId: patch.documentId ?? "",
            documentTitle: patch.documentTitle ?? "Akshara Audio",
            mode: patch.mode ?? "verbatim",
            language: patch.language ?? "en",
            codeMix: patch.codeMix ?? false,
            isPlaying: patch.isPlaying ?? false,
            positionMs: patch.positionMs ?? 0,
            durationMs: patch.durationMs ?? 0,
            playbackRate: patch.playbackRate ?? 1,
            amplitude: patch.amplitude ?? 0,
            activeLine: patch.activeLine ?? "",
            controls: patch.controls ?? null,
          },
        };
      }
      return { miniPlayer: { ...s.miniPlayer, ...patch } };
    }),
}));
