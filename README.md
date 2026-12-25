# Akshara · अक्षरा

**Turn dense books, multi-column research papers, and Indic scans into calm, verifiable reading, grounded comics, and interactive audio — synced across Web, iOS, and Android.**

Every reflowed paragraph, decoded formula, comic panel, translation, and spoken sentence carries a deterministic block ID (`ch01_p004`) and normalized bounding box back to the original page.

---

## Features

- **Layout-Aware Reflow Reader** — Multi-column PDF parsing via PyMuPDF recursive XY-cut sorting (strips repeating headers/footers/page numbers, merges hyphenated line breaks while preserving compounds and Indic joiners), EPUB chapter extraction, and OCR adapter fallback for scanned PDFs/images.
- **Decode Formula & Original Page Peek** — Tap any equation block for a plain-language symbol breakdown grounded in surrounding context; tap **Peek Original Page** to view the source page with an `#E8B655` ochre gold bounding box highlighting the active block.
- **Indic-First & Bilingual Reading** — Devanagari-safe `1.75×` line-height clearing matras, chandrabindu, and anusvara. Tap any word or sentence for an inline bilingual translation popover and one-tap **Save to Vault**.
- **Grounded Book/Paper-to-Comic** — Two-stage pipeline (continuity-locked script planner → parallel text-free WebP panel rendering) across `editorial_ink`, `webtoon`, and `whiteboard` styles. Speech bubbles render as crisp native typography (never baked into image pixels). Tap any panel to open **Panel-to-Proof** showing the exact verbatim source block and page citation.
- **Voice Stage & Ask Akshu** — Two audio modes per chapter (`verbatim` sentence-synced narration and 2-host `podcast` breakdown) with live amplitude-driven waveforms and a persistent cross-tab Mini-Player. **Ask Akshu** answers questions grounded strictly in the current document with clickable block citations.
- **Vocabulary Vault (SRS) & Offline Sync** — SM-2/FSRS spaced-repetition scheduling computes a live **Memory Restored %** score with a 2-minute review flow (tap/swipe on mobile; `Space` + `1–4` on web), cross-book full-text search, **Markdown export** grouped by book and chapter, and per-document **Offline Commute Pack** caching.
- **Akshu v2.0 Mascot (`@akshara/akshu`)** — Cross-platform flat-vector SVG mascot with 6 expression states (`idle`, `reading`, `thinking`, `shocked`, `speaking`, `celebrating`) driven identically on iOS, Android, and Web.

---

## Architecture

```mermaid
flowchart LR
  subgraph Client["apps/app (Expo SDK 58 + Router)"]
    UI["Library · Reader · Comic · Listen · Vault"]
    Store["Zustand Store (activeBlockId sync)"]
    Offline["Offline Cache (SQLite / FS / Web fallback)"]
  end

  subgraph Shared["packages/*"]
    Tokens["@akshara/tokens"]
    Schema["@akshara/schema (Zod + SRS)"]
    Akshu["@akshara/akshu (SVG + Reanimated)"]
    Audio["@akshara/audio (expo-audio / Web Audio)"]
  end

  subgraph Backend["apps/api (FastAPI + Pydantic v2)"]
    Routes["REST Routes (/v1/documents/*)"]
    Services["Ingest · Comic · Voice · Store"]
    Router["Provider Router (Indic + Global)"]
  end

  subgraph Providers["Pluggable AI Providers"]
    Mock["Mock (default, $0)"]
    Live["Gemini · Groq · Sarvam · Flux · Cartesia · ElevenLabs"]
  end

  Client --> Shared
  UI <--> Routes
  Routes --> Services
  Services --> Router
  Router --> Mock
  Router --> Live
  Services --> DB[("SQLite WAL + Optional pgvector")]
```

---

## Monorepo Structure

```text
.
├── apps/
│   ├── api/                 # FastAPI backend, ingestion, comic, voice, provider abstraction
│   │   ├── core/            # ProviderSettings (pydantic-settings)
│   │   ├── providers/       # Async Protocol interfaces, Gemini/Groq/Sarvam/Flux/Mock adapters, router
│   │   ├── schemas/         # Strict Pydantic v2 DocumentIR, Comic, and Voice models
│   │   ├── services/        # ingest.py, ocr.py, comic.py, voice.py, store.py
│   │   ├── src/akshara_api/ # FastAPI entrypoint, config, REST route modules
│   │   └── tests/           # pytest suite (40+ tests covering ingest, comic, voice, providers)
│   ├── app/                 # Expo SDK 58 app (iOS, Android, Web via Metro + NativeWind v4)
│   │   ├── app/             # Expo Router: (tabs)/, doc/[id].tsx, dev/akshu.tsx
│   │   ├── components/      # reader/, comic/, audio/, MilestoneSheet, OfflineBanner
│   │   ├── lib/             # API client, offline sample data, Zustand store, formula decoder
│   │   └── services/        # offlineCache.ts
│   └── video/               # Self-contained Remotion 4 workspace (excluded from pnpm workspace)
├── packages/
│   ├── tokens/              # Locked editorial palette, night theme, typography, Tailwind preset
│   ├── schema/              # Strict Zod schemas matching backend Pydantic models + SRS math
│   ├── akshu/               # <AkshuMascot /> component (6 v2.0 expressions)
│   └── audio/               # Cross-platform audio playback & amplitude tracking hook
├── pnpm-workspace.yaml
└── turbo.json
```

---

## Editorial Design Tokens (`@akshara/tokens`)

| Role | Token | Hex |
| --- | --- | --- |
| Primary background | `parchment` | `#FAF6EE` |
| Elevated surface | `surface` | `#FFFDF9` |
| Secondary card surface | `cardBg` | `#F3EDE2` |
| Primary ink | `ink` | `#1A1916` |
| Muted ink | `mutedInk` | `#6B665E` |
| Primary accent | `teal` / `tealDark` | `#1D4D4F` / `#143739` |
| Highlight accent | `terracotta` | `#C85A32` |
| Proof / focus accent | `gold` | `#E8B655` |
| Soft accent | `blush` | `#F2B8A2` |
| Reader-only night mode | `nightBg` / `nightSurface` / `nightInk` | `#161614` / `#1F1E1B` / `#EAE4D7` |

- **Typography:** Editorial serif (`Newsreader` / `Source Serif 4` / `Noto Serif Devanagari` / `Georgia`) for headings and long-form reading; clean sans (`Inter` / `Noto Sans Devanagari`) for UI labels and badges; locked **`1.75×` line-height** for Indic and reading text.

---

## Prerequisites

- **Node.js** `>= 20`
- **pnpm** `11.25.0` (configured via `packageManager` in root `package.json`)
- **Python** `>= 3.11` and **[uv](https://docs.astral.sh/uv/)** (for `apps/api`)
- **Optional:** `ffmpeg` and Chromium (for rendering Remotion videos in `apps/video`)

---

## Getting Started

```bash
# 1. Install JavaScript monorepo dependencies
pnpm install

# 2. Configure API environment (defaults to zero-cost deterministic mock mode)
cp apps/api/.env.example apps/api/.env

# 3. Install Python backend dependencies (including dev/test tools)
cd apps/api && uv sync --extra dev && cd ../..

# 4. Build shared packages
pnpm build
```

> **Note:** On `pnpm` v11, workspace hoisting settings (`nodeLinker: hoisted`, `autoInstallPeers: true`, `strictPeerDependencies: false`) live in `pnpm-workspace.yaml` so Expo SDK 58, Metro, and NativeWind v4 resolve cleanly.

---

## Running Locally

```bash
# Start FastAPI backend on http://localhost:8000
pnpm dev:api

# Start Expo app (press w for web, i for iOS, a for Android)
pnpm dev:app

# Or launch Web directly
pnpm dev:web
```

### App Routes

| Route | Purpose |
| --- | --- |
| `/` | Library screen — dropzone/file-picker, upload progress, book-spine cards, offline toggle |
| `/reader` | Active Reflow Reader tab shortcut |
| `/audio` | Active Voice Stage tab shortcut |
| `/vault` | Vocabulary & Concept Vault — live Memory Restored %, SRS review modal, search, Markdown export |
| `/doc/[id]` | Unified reader container with `Read · Comic · Listen` mode pill synced via `activeBlockId` |
| `/dev/akshu` | Mascot workbench — all 6 states, live `speakingLevel` slider, night toggle, `32/64/128/200px` checks |

### Keyboard Shortcuts (Web)

- **Comic spread:** Arrow keys to navigate panels, `Enter` to open Panel-to-Proof, `Esc` to close.
- **Vault SRS review:** `Space` to flip card, `1–4` to rate (`Again`, `Hard`, `Good`, `Easy`).

The app also includes curated offline sample documents (`sample_attention` and `sample_akshara_sanskrit`) so every mode can be explored even when the backend is stopped.

---

## Provider Abstraction & Environment Config

All AI integrations in `apps/api/providers/` sit behind strict async `Protocol` interfaces (`LLMProvider`, `VisionOCRProvider`, `ImageProvider`, `TTSProvider`, `STTProvider`, `EmbeddingProvider`) and are selected via `apps/api/.env`.

| Variable | Values / Default | Purpose |
| --- | --- | --- |
| `AKSHARA_ENV` | `development` | Runtime environment |
| `AKSHARA_CORS_ORIGINS` | JSON array of localhost dev origins | Allowed CORS origins |
| `AKSHARA_PROVIDER_MODE` | `mock` (default) \| `live` | Global switch between deterministic zero-cost mocks and live APIs |
| `LLM_PROVIDER` | `gemini` \| `groq` \| `mock` | Structured JSON planning, translation, and Q&A |
| `IMAGE_PROVIDER` | `flux` \| `gemini` \| `mock` | Comic panel generation (enforces no-text / no-watermark constraint) |
| `TTS_INDIC_PROVIDER` | `sarvam` \| `mock` | TTS for Indic languages (`hi`, `bn`, `ta`, `te`, `mr`, `gu`, `kn`, `ml`, `pa`, `or`, `sa`, `hi-en`) |
| `TTS_GLOBAL_PROVIDER` | `cartesia` \| `elevenlabs` \| `mock` | Fallback TTS for non-Indic languages |
| `STT_PROVIDER` | `sarvam` \| `groq` \| `mock` | Speech-to-text routing (Indic auto-routed to Sarvam) |
| `GEMINI_API_KEY`, `GROQ_API_KEY`, `SARVAM_API_KEY`, `FLUX_API_KEY`, `CARTESIA_API_KEY`, `ELEVENLABS_API_KEY` | Optional | Live provider credentials (blank in `mock` mode) |
| `AKSHARA_PGVECTOR_DSN` | Optional | Postgres + `pgvector` DSN for document-scoped semantic retrieval |

---

## REST API Reference

Base URL: `http://localhost:8000` (interactive docs at `/docs` when running).

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/health` | Service health check |
| `POST` | `/v1/documents/upload` | Upload PDF, EPUB, image, or URL (`202 Accepted`, queues ingestion job) |
| `GET` | `/v1/documents` | List library documents with reading progress |
| `GET` | `/v1/documents/{document_id}/status` | Live ingestion stage (`parsing_layout`, `cleaning_blocks`, `ready`, `failed`) |
| `GET` | `/v1/documents/{document_id}/blocks` | Paginated `ContentBlock[]` (supports `?chapter=0`) |
| `GET` | `/v1/documents/{document_id}/page/{page_num}` | Page metadata and normalized block bounding boxes |
| `GET` | `/v1/documents/{document_id}/page/{page_num}/image` | Rendered original page WebP preview |
| `GET` | `/v1/documents/{document_id}/figures/{filename}` | Extracted figure image asset |
| `POST` | `/v1/documents/{document_id}/translate-block` | Translate a block or selected phrase into the target language |
| `POST` | `/v1/documents/{document_id}/chapters/{chapter_index}/comic` | Queue comic chapter generation (`style`, `target_language`) |
| `GET` | `/v1/documents/{document_id}/chapters/{chapter_index}/comic` | Fetch `ComicChapter` and generation progress |
| `GET` | `/v1/documents/{document_id}/chapters/{chapter_index}/comic/panels/{filename}` | Serve generated comic panel WebP |
| `POST` | `/v1/documents/{document_id}/chapters/{chapter_index}/audio` | Generate `verbatim` or `podcast` chapter audio with alignment manifest |
| `GET` | `/v1/documents/{document_id}/chapters/{chapter_index}/audio` | Retrieve chapter audio metadata and sentence timestamps |
| `GET` | `/v1/documents/{document_id}/audio/{filename}` | Stream generated audio file |
| `POST` | `/v1/documents/{document_id}/ask` | Grounded document-scoped **Ask Akshu** Q&A with cited `block_id`s |

---

## Product Demo & Launch Videos (`apps/video`)

`apps/video` is a self-contained Remotion 4 project (excluded from `pnpm-workspace.yaml` via `!apps/video`) that renders deterministic H.264 `yuv420p` videos mirroring the app's exact palette, typography, and Akshu v2.0 vector geometry.

```bash
cd apps/video
npm install

# Generate procedural SFX track (public/sfx-track.wav)
npm run gen:sfx

# Launch interactive Remotion Studio
npm run studio

# Typecheck
npm run typecheck

# Render keyframe verification stills (frames 10, 150, 380, 570, 720)
npm run render:stills

# Render 25s product walkthrough (1920x1080, 750 frames)
npm run render

# Render optional 25s 1:1 square variant (1080x1080)
npm run render:square

# Render 30s beat-synced 16:9 launch film (1920x1080, 900 frames)
npm run render:launch
```

Rendered files are written to `apps/video/out/`:
- `akshara-demo-1080p.mp4` — 25s (`1920×1080`, `30fps`, `750` frames) with procedural SFX
- `akshara-launch-30s-1080p.mp4` — 30s (`1920×1080`, `30fps`, `900` frames) synced to `public/launch-clip.wav` (`115.38 BPM`)

`remotion.config.ts` automatically uses `/usr/bin/chromium` when present so local Linux renders skip downloading Chrome Headless Shell.

---

## Verification & Testing

```bash
# Workspace build, typecheck, lint, and tests
pnpm build
pnpm typecheck
pnpm lint
pnpm test

# Backend pytest suite directly
cd apps/api && uv run pytest -v

# Remotion video workspace typecheck
cd apps/video && npm run typecheck
```

If `pnpm` attempts unwanted optional-binary downloads when running scripts, pass `--config.verify-deps-before-run=false` (for example: `pnpm --config.verify-deps-before-run=false turbo typecheck lint test`).

---

## Notes & Current Status

- Default backend mode (`AKSHARA_PROVIDER_MODE=mock`) uses local SQLite WAL storage and deterministic mock adapters so development and CI require zero paid API keys.
- Live external AI providers, Postgres + `pgvector` retrieval, and native iOS/Android simulator builds require configuring your own API keys, DSN, and native toolchains.
- `expo-sqlite`, `expo-file-system`, and `expo-network` are listed in `apps/app/package.json` and lazily loaded on native with `localStorage`/in-memory fallbacks on web; run `pnpm install` when locking updated native resolutions.
- Large generated media files in `apps/video/out/` and `apps/video/public/launch-*.{mp3,wav}` should be ignored or tracked via Git LFS if committing `apps/video`.
