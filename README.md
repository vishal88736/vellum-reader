# Akshara · अक्षरा

**Turn dense books, multi-column research papers, and Indic scans into calm, verifiable reading, grounded comics, and interactive audio — synced across Web, iOS, and Android.**

- **Live Demo URL:** `https://akshara.expo.app` _(placeholder — replace after `eas deploy`)_
- **Demo Video:** `https://youtu.be/YOUR_DEMO_VIDEO_ID` _(placeholder)_

Every reflowed paragraph, decoded formula, comic panel, translation, and spoken sentence carries a deterministic block ID (`ch01_p004`) and normalized bounding box (`bbox`) back to the original page.

---

## Core Workflow (`Read · Comic · Listen`)

- **Today & Library (`apps/app/app/(tabs)/`):** Real rolling 7-day Reading Diary backed by durable client persistence (`localStorage` on Web, `expo-sqlite` KV on Native), searchable multi-format Library (`PDF`, `EPUB`, `Scan`, `Offline`), drag-and-drop upload, and live ingestion polling with Akshu in `thinking` mode.
- **Reflow Reader (`Read`):** Single-column Indic-safe (`1.75×` line-height) reading stream with Focus Beam, AA typography/theme sheet (Parchment / Light / Ink Night), **Decode Formula** bottom sheet, **Peek Original Page** (`#E8B655` gold `bbox` overlay), and inline **Bilingual Tap-to-Translate**.
- **Grounded Comic (`Comic`):** Continuity-locked script planner → parallel text-free WebP panel rendering (`editorial_ink`, `webtoon`, `whiteboard`). Speech bubbles render as crisp native text; tap any panel for **Panel-to-Proof** verbatim block provenance.
- **Interactive Voice Stage (`Listen`):** Async `verbatim` narration and 2-host `podcast` synthesis with monotonic sentence alignment, persistent Mini-Player, live amplitude-driven **Akshu v2.0** animations, and tap-to-record **Ask Akshu** Q&A grounded strictly in the current document.
- **Vault SRS & Offline Commute Pack:** SM-2/FSRS spaced-repetition scheduling computing a live **Memory Restored %**, 2-minute card review (`Space` + `1–4` on Web), Markdown export grouped by chapter, and local offline document caching.
- **Honest Fallback Signaling:** A subtle warm-gold `Fallback mode` chip appears whenever the backend returns `fallback_used: true` so offline/mock output is never silently misrepresented as a live API call.

---

## How Comify chooses scenes

Select a chapter and press **Generate Comic**. In live mode the server sends the selected PDF pages to [Sarvam Doc AI](https://docs.sarvam.ai/doc-ai/parse/response-format). A page may include text from an adjacent chapter. Only passages matched to the selected chapter's reader IDs enter the storyboard. Indexed text covers unmatched passages, EPUBs, and other inputs.

[EmbeddingGemma 2](https://docs.sarvam.ai/api/token-factory/models/embeddinggemma-2) embeds the chapter in batches. Adjacent cosine distances guide passage boundaries. Similar earlier passages flag possible callbacks. Sarvam reads short chapters directly and outlines long chapters in sections, then chooses scenes from the combined outline. Each panel includes a scene description, caption, optional dialogue, significance and source IDs. Select a panel to see why it matters and open the original text. IDs are checked programmatically, but interpretation is model-generated.

Omit `max_panels` to let the story determine the length. An optional integer from 1 to 24 limits rendering costs. The server never renders more than 24 images per chapter. During analysis `total_panels` is zero. It becomes the planned count when drawing starts. Mock mode uses a deterministic preview. A fallback badge indicates degraded generation, for example when PDF parsing or embeddings were unavailable.

## 100% Sarvam AI Stack (Single `SARVAM_API_KEY`)

Akshara runs **every AI capability on Sarvam AI using a single `SARVAM_API_KEY`** — zero requirement for external image, LLM, TTS, or STT vendor keys. All integrations live behind async `Protocol` interfaces in `apps/api/providers/` (`ProviderRegistry` in [router.py](apps/api/providers/router.py)), selected via `AKSHARA_PROVIDER_MODE=mock|live`.

| Sarvam Product / Model | Endpoint | Wired Backend File(s) | User-Facing Feature |
| --- | --- | --- | --- |
| **`sarvam-105b`** | `POST /v1/chat/completions` (`reasoning_effort: None`) | [sarvam.py](apps/api/providers/sarvam.py), [comic.py](apps/api/services/comic.py), [documents.py](apps/api/src/akshara_api/routes/documents.py) | Comic script planner, SVG fallback, and **Decode Formula** symbol explanations |
| **`sarvam-105b-conversations`** | `POST /v1/chat/completions` (reasoning off) | [sarvam.py](apps/api/providers/sarvam.py), [voice.py](apps/api/services/voice.py) | Low-latency grounded **Ask Akshu** voice Q&A & Hinglish code-mixed chat |
| **`sarvam-prism`** | `POST /v2/systemone` (`noul` decision gate) | [sarvam.py](apps/api/providers/sarvam.py), [comic.py](apps/api/services/comic.py) | Flags `is_twist_or_key_insight` badges on pivotal comic panels |
| **`deepseekv4.1-flash-1017`** _(Token Factory)_ | `POST /v2/chat/completions` (`reasoning_effort: low`) | [sarvam_svg.py](apps/api/providers/sarvam_svg.py), [comic.py](apps/api/services/comic.py) | Generates sanitized flat-ink editorial SVG panels rasterized to WebP via `resvg-py` |
| **`bulbul:v4-flash`** | `POST /text-to-speech` (persona speaker IDs) | [sarvam.py](apps/api/providers/sarvam.py), [voice.py](apps/api/services/voice.py) | Async narration (`verbatim`), 2-host `podcast`, English + Indic + Hinglish TTS |
| **`saaras:v4`** | `POST /speech-to-text` (`mode="codemix"` / `"transcribe"`) | [sarvam.py](apps/api/providers/sarvam.py), [routes/voice.py](apps/api/src/akshara_api/routes/voice.py) | Live microphone capture in **Ask Akshu** across Indian languages and English |
| **`sarvam-translate:v1`** | `POST /translate` | [sarvam.py](apps/api/providers/sarvam.py), [documents.py](apps/api/src/akshara_api/routes/documents.py) | Inline **Bilingual Tap-to-Translate** popover across Indic scripts and English |
| **Sarvam Vision (`doc-ai`)** | `POST /doc-ai/v1/job/parse` (`output_format="json"`) | [sarvam.py](apps/api/providers/sarvam.py), [ocr.py](apps/api/services/ocr.py) | PDF chapter parsing for Comify and OCR for scanned pages |
| **`embeddinggemma-2`** | `POST /v2/embeddings` (task prefixes, 768-d) | [sarvam.py](apps/api/providers/sarvam.py), [voice.py](apps/api/services/voice.py) | Comify scene boundaries and callbacks, plus document-scoped semantic retrieval |

Optional alternative providers (`flux`, `fal`, `gemini`, `groq`, `cartesia`, `elevenlabs`) remain available as opt-in env overrides in [router.py](apps/api/providers/router.py).

---

## Architecture

```mermaid
flowchart LR
  subgraph Client["apps/app (Expo SDK 58 · Web / iOS / Android)"]
    Tabs["Today · Library · Audio · Vault"]
    Doc["Unified Reader (Read · Comic · Listen)"]
    Persist["Zustand persist (localStorage / expo-sqlite)"]
  end

  subgraph Shared["packages/*"]
    Tokens["@akshara/tokens"]
    Schema["@akshara/schema (Zod + SRS)"]
    Akshu["@akshara/akshu (6-state SVG)"]
    Audio["@akshara/audio"]
  end

  subgraph API["apps/api (FastAPI + Pydantic v2)"]
    Routes["/v1/health/providers · /v1/documents/*"]
    Services["Ingest · OCR · Comic · Voice · Store"]
    Registry["ProviderRegistry (mock | live)"]
  end

  Client --> Shared
  Tabs --> Routes
  Doc --> Routes
  Routes --> Services
  Services --> Registry
  Services --> Store[("SQLite WAL + Optional pgvector")]
```

---

## Quickstart (Local Dev)

Prerequisites: **Node.js >= 20**, **pnpm 11.25.0**, **Python >= 3.11**, **[uv](https://docs.astral.sh/uv/)**.

```bash
# 1. Install JS dependencies (hoisted via pnpm-workspace.yaml for Expo & Metro)
pnpm install

# 2. Configure API environment (defaults to zero-cost deterministic mock mode)
cp apps/api/.env.example apps/api/.env

# 3. Install Python dependencies (add `--extra pg` for optional pgvector support)
cd apps/api && uv sync --extra dev && cd ../..

# 4. Build shared packages
pnpm --filter @akshara/tokens build && pnpm --filter @akshara/schema build
```

Run in separate terminals:

```bash
# Terminal 1 — FastAPI backend (http://localhost:8000, docs at /docs)
pnpm dev:api

# Terminal 2 — Expo Web
pnpm dev:web

# Terminal 2 (alt) — Expo Dev Server for iOS / Android
pnpm dev:app
```

To switch to live AI APIs, edit `apps/api/.env` with `AKSHARA_PROVIDER_MODE=live` and just your single `SARVAM_API_KEY` (powers all 9 Sarvam models — comic SVG generation, Prism insight scoring, conversations Q&A, formula decode, translate, Vision OCR, embeddings, Bulbul TTS, and Saaras STT), then inspect:

```bash
curl http://localhost:8000/v1/health/providers
```

---

## Live Smoke Test Suite

Run the standalone end-to-end smoke runner against any running backend (uploads a generated multi-paragraph PDF with an attention equation, verifies ingestion/WebP preview, translation, formula decode, comic provenance, async audio job polling, STT transcribe, and grounded Ask Akshu Q&A):

```bash
# Against local mock-mode backend
apps/api/.venv/bin/python apps/api/scripts/live_smoke.py --base-url http://localhost:8000

# Strict check against live keys (fails if any warning or fallback_used=true occurs)
apps/api/.venv/bin/python apps/api/scripts/live_smoke.py --base-url http://localhost:8000 --strict-live
```

---

## Deployment Runbook

### 1. Backend Container (`Docker Compose`)

```bash
# Default API service with SQLite + persistent ./data volume
docker compose up --build -d

# Optional: include Postgres + pgvector service
INSTALL_PG=true docker compose --profile pg up --build -d
```

Set `CORS_ORIGINS` (comma-separated, e.g. `https://akshara.expo.app,http://localhost:8081`) and `AKSHARA_PROVIDER_MODE=live` in `apps/api/.env`. `*.expo.app` preview/production origins are allowed by default via `DEFAULT_DEV_ORIGIN_REGEX`.

### 2. Web Hosting (`eas deploy`)

```bash
cd apps/app
EXPO_PUBLIC_API_URL=https://api.akshara.app npx expo export --platform web --output-dir dist
npx eas-cli deploy --prod
```

Automated CI workflow lives in [apps/app/.eas/workflows/deploy-web.yml](apps/app/.eas/workflows/deploy-web.yml).

### 3. Mobile Preview & Production (`EAS Build`)

```bash
cd apps/app

# Internal Android APK + iOS simulator build
npx eas-cli build --platform android --profile preview
npx eas-cli build --platform ios --profile preview

# Store-ready production builds
npx eas-cli build --platform all --profile production
```

Build profiles are configured in [apps/app/eas.json](apps/app/eas.json) and [apps/app/app.config.ts](apps/app/app.config.ts) (`com.akshara.app`, scheme `akshara`, splash `#FAF6EE`).

### 4. Automatic CI/CD on Push to `main` (GitHub Actions)

[.github/workflows/ci-deploy.yml](.github/workflows/ci-deploy.yml) runs JS/TS checks, Expo Web export, FastAPI `pytest`, and Docker image validation on every push and PR to `main`, then auto-deploys once these repo settings are configured in **GitHub → Settings → Secrets and variables → Actions**:

- **AWS Backend auto-deploy (ECR → Lightsail, App Runner, or ECS):**
  - Secret: `AWS_ROLE_ARN` (IAM role trusting GitHub OIDC)
  - Variables: `AWS_REGION`, `AWS_ECR_REPOSITORY`, plus `AWS_LIGHTSAIL_SERVICE_NAME` (or `AWS_APP_RUNNER_SERVICE_ARN`, or `AWS_ECS_CLUSTER` + `AWS_ECS_SERVICE`)
  - Optional variable: `API_PUBLIC_URL` (runs `live_smoke.py --strict-live` after rollout)
- **Expo Web auto-deploy:**
  - Secret: `EXPO_TOKEN`
  - Variable: `EXPO_PUBLIC_API_URL` (e.g. `https://api.akshara.app`)

---

## Verification

```bash
# JS/TS workspaces
pnpm --config.verify-deps-before-run=false turbo typecheck lint test --filter=!@akshara/api

# Backend pytest suite (47 tests in zero-cost mock mode)
apps/api/.venv/bin/pytest -v apps/api/tests

# Expo Web static export
cd apps/app && npx expo export --platform web --output-dir dist
```

---

## Key REST Endpoints

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/health` | Service health check |
| `GET` | `/v1/health/providers` | Active provider mode, key presence booleans, and config warnings |
| `POST` | `/v1/documents/upload` | Upload PDF, EPUB, scan, or URL (`202 Accepted`) |
| `GET` | `/v1/documents` | Library list with reading progress |
| `GET` | `/v1/documents/{id}/status` | Live ingestion stage & progress |
| `GET` | `/v1/documents/{id}/blocks?chapter=0` | Paginated `ContentBlock[]` |
| `GET` | `/v1/documents/{id}/page/{page_num}` | Original page metadata + normalized `bbox` list |
| `POST` | `/v1/documents/{id}/translate-block` | Bilingual translation via `sarvam-translate:v1` |
| `POST` | `/v1/documents/{id}/blocks/{block_id}/decode` | Grounded formula decode via `sarvam-105b` |
| `POST` / `GET` | `/v1/documents/{id}/chapters/{ch}/comic` | Async comic generation & polling (`ComicJobResponse`) |
| `POST` / `GET` | `/v1/documents/{id}/chapters/{ch}/audio` | Async audio generation (`202`) & polling (`ChapterAudioJobResponse`) |
| `POST` | `/v1/documents/{id}/transcribe` | Multipart audio transcription (`saaras:v4` / Groq fallback) |
| `POST` | `/v1/documents/{id}/ask` | Grounded **Ask Akshu** Q&A with cited `block_id`s & spoken audio |

---

## Editorial Design Tokens (`@akshara/tokens`)

| Role | Token | Hex |
| --- | --- | --- |
| Parchment / Surface / Card | `parchment` / `surface` / `cardBg` | `#FAF6EE` / `#FFFDF9` / `#F3EDE2` |
| Ink / Muted Ink | `ink` / `mutedInk` | `#1A1916` / `#6B665E` |
| Brand Accents | `teal` / `terracotta` / `gold` / `blush` | `#1D4D4F` / `#C85A32` / `#E8B655` / `#F2B8A2` |
| Reader Night Mode | `nightBg` / `nightSurface` / `nightInk` | `#161614` / `#1F1E1B` / `#EAE4D7` |
