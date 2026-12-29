import { namespace } from "@/lib/account";
import { useEffect, useState } from "react";
import type { ContentBlock, DocumentSummary } from "@akshara/schema";
import { Platform } from "react-native";

export interface OfflinePackMeta {
  documentId: string;
  title: string;
  blockCount: number;
  mediaFiles: number;
  bytesUsed: number;
  cachedAt: string;
}

export interface StorageQuotaSnapshot {
  usedBytes: number;
  quotaBytes: number;
  usedPercent: number;
  packs: OfflinePackMeta[];
}

const SOFT_QUOTA_BYTES = 150 * 1024 * 1024; // 150 MB commute pack budget
const WEB_INDEX_KEY = "akshara_offline_packs_v1";
const WEB_BLOCKS_PREFIX = "akshara_offline_blocks_";

const memoryPacks = new Map<string, OfflinePackMeta>();
const memoryBlocks = new Map<string, ContentBlock[]>();

function estimateBytes(blocks: ContentBlock[], mediaUrls: string[]): number {
  const irBytes = JSON.stringify(blocks).length;
  // Rough realistic estimate for cached comic WebPs + chapter WAV/MP3 audio segments
  const mediaBytes = mediaUrls.length * 48 * 1024;
  return irBytes + mediaBytes;
}

function readWebPacks(): OfflinePackMeta[] {
  if (Platform.OS === "web" && typeof window !== "undefined") {
    try {
      const raw = window.localStorage.getItem(namespace() + WEB_INDEX_KEY);
      if (raw) return JSON.parse(raw) as OfflinePackMeta[];
    } catch {
      // ignore storage errors
    }
  }
  return Array.from(memoryPacks.values());
}

function writeWebPacks(packs: OfflinePackMeta[]): void {
  memoryPacks.clear();
  for (const p of packs) memoryPacks.set(p.documentId, p);
  if (Platform.OS === "web" && typeof window !== "undefined") {
    try {
      window.localStorage.setItem(namespace() + WEB_INDEX_KEY, JSON.stringify(packs));
    } catch {
      // ignore quota exceeded
    }
  }
}

async function persistNativeSqlite(documentId: string, blocks: ContentBlock[]): Promise<void> {
  if (Platform.OS === "web") return;
  try {
    // Lazy import keeps Web SSR clean while using expo-sqlite on iOS/Android.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const SQLite = require("expo-sqlite") as {
      openDatabaseAsync: (name: string) => Promise<{
        execAsync: (sql: string) => Promise<void>;
        runAsync: (sql: string, params: unknown[]) => Promise<void>;
      }>;
    };
    const db = await SQLite.openDatabaseAsync(namespace() + "akshara_offline.db");
    await db.execAsync(
      "CREATE TABLE IF NOT EXISTS offline_blocks (document_id TEXT PRIMARY KEY, blocks_json TEXT NOT NULL, updated_at TEXT NOT NULL);",
    );
    await db.runAsync(
      "INSERT OR REPLACE INTO offline_blocks (document_id, blocks_json, updated_at) VALUES (?, ?, ?);",
      [documentId, JSON.stringify(blocks), new Date().toISOString()],
    );
  } catch {
    // Fallback cleanly to in-memory cache if native module unavailable in simulator
  }
}

async function loadNativeSqlite(documentId: string): Promise<ContentBlock[] | null> {
  if (Platform.OS === "web") return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const SQLite = require("expo-sqlite") as {
      openDatabaseAsync: (name: string) => Promise<{
        getFirstAsync: (sql: string, params: unknown[]) => Promise<{ blocks_json?: string } | null>;
      }>;
    };
    const db = await SQLite.openDatabaseAsync(namespace() + "akshara_offline.db");
    const row = await db.getFirstAsync(
      "SELECT blocks_json FROM offline_blocks WHERE document_id = ?;",
      [documentId],
    );
    return row?.blocks_json ? (JSON.parse(row.blocks_json) as ContentBlock[]) : null;
  } catch {
    return null;
  }
}

async function cacheNativeMediaFiles(documentId: string, mediaUrls: string[]): Promise<number> {
  if (Platform.OS === "web") return mediaUrls.length;
  let total = 0;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const FileSystem = require("expo-file-system") as {
      documentDirectory?: string;
      makeDirectoryAsync: (uri: string, opts?: { intermediates?: boolean }) => Promise<void>;
      downloadAsync: (url: string, dest: string) => Promise<{ uri: string }>;
    };
    const baseDir = `${FileSystem.documentDirectory ?? ""}akshara_commute/${namespace()}${documentId}/`;
    await FileSystem.makeDirectoryAsync(baseDir, { intermediates: true });
    for (let i = 0; i < mediaUrls.length; i += 1) {
      const url = mediaUrls[i]!;
      if (!url.startsWith("http://") && !url.startsWith("https://")) continue;
      const ext = url.endsWith(".webp") ? "webp" : url.endsWith(".mp3") ? "mp3" : "wav";
      await FileSystem.downloadAsync(url, `${baseDir}asset_${i}.${ext}`);
      total += 1;
    }
  } catch {
    return mediaUrls.length;
  }
  return total;
}

export async function downloadDocumentForOffline(
  doc: DocumentSummary,
  blocks: ContentBlock[],
  mediaUrls: string[] = [],
): Promise<OfflinePackMeta> {
  memoryBlocks.set(doc.id, blocks);
  if (Platform.OS === "web" && typeof window !== "undefined") {
    try {
      window.localStorage.setItem(`${namespace()}${WEB_BLOCKS_PREFIX}${doc.id}`, JSON.stringify(blocks));
    } catch {
      // ignore quota exceeded
    }
  } else {
    await persistNativeSqlite(doc.id, blocks);
    await cacheNativeMediaFiles(doc.id, mediaUrls);
  }

  const meta: OfflinePackMeta = {
    documentId: doc.id,
    title: doc.title,
    blockCount: blocks.length,
    mediaFiles: mediaUrls.length,
    bytesUsed: estimateBytes(blocks, mediaUrls),
    cachedAt: new Date().toISOString(),
  };

  const existing = readWebPacks().filter((p) => p.documentId !== doc.id);
  writeWebPacks([meta, ...existing]);
  return meta;
}

export async function getOfflineBlocks(documentId: string): Promise<ContentBlock[] | null> {
  const mem = memoryBlocks.get(documentId);
  if (mem) return mem;

  if (Platform.OS === "web" && typeof window !== "undefined") {
    try {
      const raw = window.localStorage.getItem(`${namespace()}${WEB_BLOCKS_PREFIX}${documentId}`);
      if (raw) {
        const parsed = JSON.parse(raw) as ContentBlock[];
        memoryBlocks.set(documentId, parsed);
        return parsed;
      }
    } catch {
      return null;
    }
  }
  return loadNativeSqlite(documentId);
}

export async function removeOfflineDocument(documentId: string): Promise<void> {
  memoryBlocks.delete(documentId);
  if (Platform.OS === "web" && typeof window !== "undefined") {
    try {
      window.localStorage.removeItem(`${namespace()}${WEB_BLOCKS_PREFIX}${documentId}`);
    } catch {
      // ignore
    }
  } else {
    try {
      const SQLite = await import("expo-sqlite");
      const db = await SQLite.openDatabaseAsync(namespace() + "akshara_offline.db");
      await db.runAsync("DELETE FROM offline_blocks WHERE document_id = ?", documentId);
    } catch {
      // The cache table only exists after a successful offline download.
    }
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const FileSystem = require("expo-file-system") as {
        documentDirectory?: string;
        deleteAsync: (uri: string, opts?: { idempotent?: boolean }) => Promise<void>;
      };
      await FileSystem.deleteAsync(
        `${FileSystem.documentDirectory ?? ""}akshara_commute/${namespace()}${documentId}/`,
        { idempotent: true },
      );
    } catch {
      // ignore
    }
  }
  const remaining = readWebPacks().filter((p) => p.documentId !== documentId);
  writeWebPacks(remaining);
}

export async function clearAllOfflineCache(): Promise<void> {
  const packs = readWebPacks();
  for (const pack of packs) {
    await removeOfflineDocument(pack.documentId);
  }
  writeWebPacks([]);
}

export function getStorageQuotaSnapshot(): StorageQuotaSnapshot {
  const packs = readWebPacks();
  const usedBytes = packs.reduce((acc, p) => acc + p.bytesUsed, 0);
  return {
    usedBytes,
    quotaBytes: SOFT_QUOTA_BYTES,
    usedPercent: Math.min(100, Math.round((usedBytes / SOFT_QUOTA_BYTES) * 100)),
    packs,
  };
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/** Reactive cross-platform offline detection hook (Web navigator.onLine + optional expo-network). */
export function useIsOffline(): boolean {
  // Always start online so SSR HTML matches initial client hydration (avoids React #418).
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    if (Platform.OS === "web" && typeof window !== "undefined") {
      if (typeof navigator !== "undefined") {
        setOffline(!navigator.onLine);
      }
      const goOnline = () => setOffline(false);
      const goOffline = () => setOffline(true);
      window.addEventListener("online", goOnline);
      window.addEventListener("offline", goOffline);
      return () => {
        window.removeEventListener("online", goOnline);
        window.removeEventListener("offline", goOffline);
      };
    }

    let active = true;
    const poll = async () => {
      try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const Network = require("expo-network") as {
          getNetworkStateAsync: () => Promise<{ isConnected?: boolean; isInternetReachable?: boolean }>;
        };
        const st = await Network.getNetworkStateAsync();
        if (active) {
          setOffline(st.isConnected === false || st.isInternetReachable === false);
        }
      } catch {
        // Keep online assumption if module unavailable
      }
    };
    void poll();
    const timer = setInterval(() => void poll(), 10000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  return offline;
}
