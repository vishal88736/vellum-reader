import fs from "node:fs";
import path from "node:path";
import type { DocumentRecord, SavedNote } from "./schemas";
import { SEED_DOCUMENTS, SEED_NOTES } from "./seed";

/* Minimal typed interface compatible with Node 22+/26 built-in node:sqlite DatabaseSync */
interface SqliteLike {
  exec(sql: string): void;
  prepare(sql: string): {
    run(...params: (string | number | null)[]): unknown;
    get(...params: (string | number | null)[]): Record<string, unknown> | undefined;
    all(...params: (string | number | null)[]): Record<string, unknown>[];
  };
}

const memCache = new Map<string, string>();
let dbInstance: SqliteLike | null = null;
let dbTried = false;

function getDb(): SqliteLike | null {
  if (dbTried) return dbInstance;
  dbTried = true;
  try {
    const dbPath = process.env.SQLITE_DB_PATH || path.join(process.cwd(), "data", "vellum.db");
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    // Dynamic require avoids bundler choke when node:sqlite is inspected statically
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const sqliteMod = require("node:sqlite") as { DatabaseSync: new (p: string) => SqliteLike };
    const db = new sqliteMod.DatabaseSync(dbPath);
    db.exec(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS cache (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS documents (
        id TEXT PRIMARY KEY,
        payload TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS notes (
        id TEXT PRIMARY KEY,
        payload TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS prefs (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
    `);
    dbInstance = db;

    // Seed documents and notes on first boot if empty
    const docCountRow = db.prepare("SELECT COUNT(*) as c FROM documents").get();
    if (!docCountRow || Number(docCountRow.c) === 0) {
      const insertDoc = db.prepare("INSERT OR IGNORE INTO documents (id, payload, updated_at) VALUES (?, ?, ?)");
      for (const doc of SEED_DOCUMENTS) {
        insertDoc.run(doc.id, JSON.stringify(doc), new Date().toISOString());
      }
    }
    const noteCountRow = db.prepare("SELECT COUNT(*) as c FROM notes").get();
    if (!noteCountRow || Number(noteCountRow.c) === 0) {
      const insertNote = db.prepare("INSERT OR IGNORE INTO notes (id, payload, created_at) VALUES (?, ?, ?)");
      for (const note of SEED_NOTES) {
        insertNote.run(note.id, JSON.stringify(note), note.createdAt);
      }
    }
    return dbInstance;
  } catch {
    dbInstance = null;
    return null;
  }
}

export function cacheGet<T>(key: string): T | null {
  const db = getDb();
  if (db) {
    const row = db.prepare("SELECT value FROM cache WHERE key = ?").get(key);
    if (row && typeof row.value === "string") {
      try {
        return JSON.parse(row.value) as T;
      } catch {
        return null;
      }
    }
    return null;
  }
  const hit = memCache.get(key);
  if (!hit) return null;
  try {
    return JSON.parse(hit) as T;
  } catch {
    return null;
  }
}

export function cacheSet<T>(key: string, value: T): void {
  const serialized = JSON.stringify(value);
  const db = getDb();
  if (db) {
    db.prepare(
      "INSERT INTO cache (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at"
    ).run(key, serialized, new Date().toISOString());
    return;
  }
  memCache.set(key, serialized);
}

export function listDocuments(): DocumentRecord[] {
  const db = getDb();
  if (!db) return [...SEED_DOCUMENTS];
  const rows = db.prepare("SELECT payload FROM documents ORDER BY updated_at DESC").all();
  if (!rows.length) return [...SEED_DOCUMENTS];
  const parsed: DocumentRecord[] = [];
  for (const r of rows) {
    if (typeof r.payload === "string") {
      try {
        parsed.push(JSON.parse(r.payload) as DocumentRecord);
      } catch {
        // skip corrupted row
      }
    }
  }
  // Keep seeded ordering intuitive while placing newly uploaded docs at the front
  const seedIds = new Set(SEED_DOCUMENTS.map((d) => d.id));
  const custom = parsed.filter((d) => !seedIds.has(d.id));
  const seeded = SEED_DOCUMENTS.map((s) => parsed.find((p) => p.id === s.id) ?? s);
  return [...custom, ...seeded];
}

export function saveDocument(doc: DocumentRecord): void {
  const db = getDb();
  if (!db) return;
  db.prepare(
    "INSERT INTO documents (id, payload, updated_at) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at"
  ).run(doc.id, JSON.stringify(doc), new Date().toISOString());
}

export function getDocumentById(id: string): DocumentRecord | null {
  const docs = listDocuments();
  return docs.find((d) => d.id === id) ?? null;
}

export function listNotes(): SavedNote[] {
  const db = getDb();
  if (!db) return [...SEED_NOTES];
  const rows = db.prepare("SELECT payload FROM notes ORDER BY created_at DESC").all();
  return rows
    .map((r) => {
      try {
        return JSON.parse(String(r.payload)) as SavedNote;
      } catch {
        return null;
      }
    })
    .filter((n): n is SavedNote => n !== null);
}

export function saveNote(note: SavedNote): void {
  const db = getDb();
  if (!db) return;
  db.prepare(
    "INSERT INTO notes (id, payload, created_at) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET payload = excluded.payload"
  ).run(note.id, JSON.stringify(note), note.createdAt);
}

export function updateChapterMastery(documentId: string, chapterId: string, score: number): DocumentRecord | null {
  const doc = getDocumentById(documentId);
  if (!doc) return null;
  const clamped = Math.max(0, Math.min(1, Number(score.toFixed(2))));
  const updated: DocumentRecord = {
    ...doc,
    chapters: doc.chapters.map((ch) =>
      ch.id === chapterId
        ? {
            ...ch,
            masteryScore: clamped,
            journeyNode: {
              ...ch.journeyNode,
              status: clamped >= 0.78 ? "mastered" : "unlocked",
            },
            nextReviewAt:
              clamped < 0.75
                ? new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
                : new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString(),
          }
        : ch
    ),
  };
  saveDocument(updated);
  return updated;
}
