import { clientId, cloudStorage } from "./account";
import { Platform } from "react-native";
import { create } from "zustand";
import { createJSONStorage, persist, type StateStorage } from "zustand/middleware";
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
export type ReaderColumnWidth = "narrow" | "balanced" | "wide";

export interface TypographySettings {
  fontSize: number; // 14..28
  lineHeightMode: LineHeightMode;
  fontFamily: ReaderFontFamily;
  columnWidth: ReaderColumnWidth;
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

export type ActivityKind = "read" | "listen" | "review";

export interface ReadingHistoryEntry {
  date: string; // YYYY-MM-DD (local)
  docsOpened: number;
  listens: number;
  reviews: number;
  lastDocTitle?: string;
  coverVariant?: string;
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

export function toLocalDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getYesterdayKey(today: Date = new Date()): string {
  const prev = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  return toLocalDateKey(prev);
}

const memoryStorageMap = new Map<string, string>();

type KVStoreLike = {
  getItem: (key: string) => Promise<string | null> | string | null;
  setItem: (key: string, value: string) => Promise<void> | void;
  removeItem: (key: string) => Promise<void> | void;
};

let nativeKVPromise: Promise<KVStoreLike | null> | null = null;

async function getNativeKV(): Promise<KVStoreLike | null> {
  if (Platform.OS === "web") return null;
  if (!nativeKVPromise) {
    nativeKVPromise = (async () => {
      // First try expo-sqlite/kv-store when available in native builds.
      try {
        // Dynamic string avoids bundler hard-fail on web or unhoisted installs.
        const modName = "expo-sqlite/kv-store";
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const kv = require(modName) as { default?: KVStoreLike } & Partial<KVStoreLike>;
        const store = kv.default ?? kv;
        if (typeof store.getItem === "function" && typeof store.setItem === "function") {
          return store as KVStoreLike;
        }
      } catch {
        // fall through to raw expo-sqlite KV table
      }

      try {
        const modName = "expo-sqlite";
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const SQLite = require(modName) as {
          openDatabaseAsync: (name: string) => Promise<{
            execAsync: (sql: string) => Promise<void>;
            runAsync: (sql: string, params: unknown[]) => Promise<void>;
            getFirstAsync: (sql: string, params: unknown[]) => Promise<{ value?: string } | null>;
          }>;
        };
        const db = await SQLite.openDatabaseAsync("akshara_state.db");
        await db.execAsync(
          "CREATE TABLE IF NOT EXISTS akshara_kv (key TEXT PRIMARY KEY, value TEXT NOT NULL);",
        );
        return {
          getItem: async (key: string) => {
            const row = await db.getFirstAsync("SELECT value FROM akshara_kv WHERE key = ?;", [key]);
            return row?.value ?? null;
          },
          setItem: async (key: string, value: string) => {
            await db.runAsync(
              "INSERT OR REPLACE INTO akshara_kv (key, value) VALUES (?, ?);",
              [key, value],
            );
          },
          removeItem: async (key: string) => {
            await db.runAsync("DELETE FROM akshara_kv WHERE key = ?;", [key]);
          },
        };
      } catch {
        return null;
      }
    })();
  }
  return nativeKVPromise;
}

const durableStorage: StateStorage = {
  getItem: async (name: string): Promise<string | null> => {
    if (Platform.OS === "web") {
      if (typeof window === "undefined" || !window.localStorage) {
        return memoryStorageMap.get(name) ?? null;
      }
      try {
        return window.localStorage.getItem(name);
      } catch {
        return memoryStorageMap.get(name) ?? null;
      }
    }
    const kv = await getNativeKV();
    if (kv) {
      try {
        return await kv.getItem(name);
      } catch {
        // fallback below
      }
    }
    return memoryStorageMap.get(name) ?? null;
  },
  setItem: async (name: string, value: string): Promise<void> => {
    memoryStorageMap.set(name, value);
    if (Platform.OS === "web") {
      if (typeof window === "undefined" || !window.localStorage) return;
      try {
        window.localStorage.setItem(name, value);
      } catch {
        // ignore quota errors
      }
      return;
    }
    const kv = await getNativeKV();
    if (kv) {
      try {
        await kv.setItem(name, value);
      } catch {
        // ignore storage errors
      }
    }
  },
  removeItem: async (name: string): Promise<void> => {
    memoryStorageMap.delete(name);
    if (Platform.OS === "web") {
      if (typeof window === "undefined" || !window.localStorage) return;
      try {
        window.localStorage.removeItem(name);
      } catch {
        // ignore
      }
      return;
    }
    const kv = await getNativeKV();
    if (kv) {
      try {
        await kv.removeItem(name);
      } catch {
        // ignore
      }
    }
  },
};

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

  // Saved Vault items, streak, and rolling reading diary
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
  lastReadDate: string | null;
  readingHistory: Record<string, ReadingHistoryEntry>;
  recordActivity: (kind: ActivityKind, meta?: { docTitle?: string; coverVariant?: string }) => void;
  incrementStreak: () => void;

  // Offline Commute Pack IDs
  hiddenSamples: string[];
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

function applyActivityUpdate(
  state: Pick<AksharaState, "streakDays" | "lastReadDate" | "readingHistory">,
  kind: ActivityKind,
  meta?: { docTitle?: string; coverVariant?: string },
) {
  const now = new Date();
  const todayKey = toLocalDateKey(now);
  const yesterdayKey = getYesterdayKey(now);
  const prevEntry = state.readingHistory[todayKey] ?? {
    date: todayKey,
    docsOpened: 0,
    listens: 0,
    reviews: 0,
  };

  const nextEntry: ReadingHistoryEntry = {
    ...prevEntry,
    docsOpened: prevEntry.docsOpened + (kind === "read" ? 1 : 0),
    listens: prevEntry.listens + (kind === "listen" ? 1 : 0),
    reviews: prevEntry.reviews + (kind === "review" ? 1 : 0),
    lastDocTitle: meta?.docTitle ?? prevEntry.lastDocTitle,
    coverVariant: meta?.coverVariant ?? prevEntry.coverVariant,
  };

  let nextStreak = state.streakDays;
  if (state.lastReadDate !== todayKey) {
    if (state.lastReadDate === yesterdayKey) {
      nextStreak = Math.max(1, state.streakDays + 1);
    } else {
      nextStreak = 1;
    }
  } else if (nextStreak === 0) {
    nextStreak = 1;
  }

  return {
    streakDays: nextStreak,
    lastReadDate: todayKey,
    readingHistory: {
      ...state.readingHistory,
      [todayKey]: nextEntry,
    },
  };
}

export const useAksharaStore = create<AksharaState>()(
  persist(
    (set) => ({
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
        columnWidth: "balanced",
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

      streakDays: 0,
      lastReadDate: null,
      readingHistory: {},
      recordActivity: (kind, meta) => set((s) => applyActivityUpdate(s, kind, meta)),
      incrementStreak: () => set((s) => applyActivityUpdate(s, "review")),

      hiddenSamples: [],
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
    }),
    {
      name: "akshara-client-state-v1",
      storage: createJSONStorage(() => clientId ? cloudStorage : durableStorage),
      partialize: (state) => ({
        vaultItems: state.vaultItems,
        streakDays: state.streakDays,
        lastReadDate: state.lastReadDate,
        readingHistory: state.readingHistory,
        progressByDoc: state.progressByDoc,
        typography: state.typography,
        targetLanguage: state.targetLanguage,
        activeDocId: state.activeDocId,
        activeBlockId: state.activeBlockId,
        hiddenSamples: state.hiddenSamples,
        offlineDocIds: state.offlineDocIds,
      }),
    },
  ),
);
