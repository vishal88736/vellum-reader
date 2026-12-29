# Akshara · अक्षरा

**One document. Many ways to learn.**

[Open the live website](https://akshara-api.0f708w6pcrs7c.ap-south-1.cs.amazonlightsail.com/) · [Android APK build](https://expo.dev/accounts/vishal24102s-team/projects/akshara/builds/24ccd644-bdc2-45cb-a98d-77e395cc1ee7) · [Features](#features) · [Architecture](#architecture) · [Run locally](#run-locally)

[![Akshara web reader with its illustrated reading garden and library navigation](docs/media/reader-home.jpg)](https://akshara-api.0f708w6pcrs7c.ap-south-1.cs.amazonlightsail.com/)

Zoom in to read one column of a paper on your phone. Scroll sideways to finish the sentence. Copy it into a translation tool, switch back and try to find your place. A day later, how much of the explanation do you remember?

Akshara fits the page to your screen. Read a passage in your language, ask **Akshu** about it and follow a citation back to the original. Revisit the same ideas as a two-host podcast, a research diagram, a story comic or a review card.

## Where to use Akshara

| Platform | Availability |
| --- | --- |
| [Web](https://akshara-api.0f708w6pcrs7c.ap-south-1.cs.amazonlightsail.com/) | Live on AWS Lightsail. Open on desktop or mobile and sign in with Google for your personal library. |
| [Android](https://expo.dev/accounts/vishal24102s-team/projects/akshara/builds/24ccd644-bdc2-45cb-a98d-77e395cc1ee7) | Installable APK for internal testing. Open the Expo build page on Android to access the artifact. |
| [iOS](https://expo.dev/accounts/vishal24102s-team/projects/akshara/builds/5af6ae02-1805-4af1-9f2c-934d4be2cf5f) | Simulator build for testing on a Mac. |

The mobile builds use the [private Expo profile](apps/app/eas.json). Access to the build pages may require project permissions. Native Google sign-in requires platform-specific OAuth registration. See the [account setup and verification guide](docs/private-accounts.md).

## Features

| What you want to do | What Akshara provides |
| --- | --- |
| **Build a library** | Upload PDFs, EPUBs and scans, or drag files into the web library. Search titles, filter by category, switch layouts, remove books and save documents for offline reading. |
| **Read without zooming** | Reflow text to fit the screen. Adjust font size, typeface, line height, column width and theme. Use Focus Beam to emphasize the active paragraph. |
| **Find a source** | Browse the section outline, search across the document, compare the original PDF with reflowed text and revisit your reading position. |
| **Translate in context** | Translate a passage or chapter, compare the source and translation, flip a passage in place and save a translation for later. |
| **Ask Akshu** | Ask about a selected passage, use a suggested question, hear the answer and expand citations to open the supporting text. Voice input is available through the listening experience. |
| **Listen** | Choose verbatim narration or a two-host explanatory podcast. Follow the transcript, change playback speed, skip forward or back and ask a follow-up question. |
| **Study a research paper** | Inspect extracted tables, figures and equations. Decode individual symbols and change values in supported simulations. |
| **See the main ideas** | Open research diagrams with source figures or full-color story panels. Switch between strip and grid layouts, zoom into a panel and inspect its source passages. |
| **Remember and review** | Save highlights, notes, translations and vocabulary in **Marks**. Search saved items, practice spaced review cards and export filtered notes as Markdown. |
| **Return to your work** | Google sign-in connects library records and reading progress to your account. Offline downloads stay on the device. |

**Language coverage.** [The reader](apps/app/lib/languages.ts) offers 23 translation choices. [Bulbul speech](apps/api/providers/sarvam.py) has 11 distinct language locales for Bengali, English, Gujarati, Hindi, Kannada, Malayalam, Marathi, Odia, Punjabi, Tamil and Telugu. Sanskrit playback uses Hindi pronunciation. Additional translation choices include Assamese, Bodo, Dogri, Kashmiri, Konkani, Maithili, Manipuri, Nepali, Santali, Sindhi and Urdu.

## Try it with a paper

1. Sign in, open **Library** and choose **Upload PDF**. Open the paper when processing finishes.
2. Pick a section from the outline. Use **Original PDF** to compare the reflowed text with the source layout.
3. Select the abstract and choose **Ask Akshu**. Try *Which result supports the main claim, and what was the baseline?* Expand a source and choose **Open cited passage**.
4. Open **Comic** to see research diagrams and inspect the original figures. For stories, this view presents illustrated panels.
5. Switch to **Podcast** to hear a two-host explanation. Follow the transcript, or choose **Verbatim** to listen to the original wording.

### What the reader found in GRACE-RUL

Our walkthrough used *Auditable Remaining Useful Life Prediction Under Correlated Sensor Failures: Guarded Recovery for Turbofan Engines*. Akshara identified **13 sections, 21 tables and 7 figures across 19 pages**.

| Reader action | What to check |
| --- | --- |
| Ask how much recovery helped when sensors got stuck | The answer cites page 14. Under simulated stuck-sensor faults at severity 0.2, capped RMSE fell from 15.64 cycles for the separately retrained recovery-free predictor to 12.49 for GRACE-RUL. The paper reports a 20.12% reduction. |
| Open the recovery diagram | The diagram connects fault detection, reconstruction and prediction. Open the source figure on page 6 to inspect the authors’ design. |
| Search for the interval score | Jump to the equation on page 17 and decode the symbols in context. |
| Translate the first sentence of the abstract | Compare the Hindi translation with the original English passage in the same view. |

The error reduction measures the paper’s engine-life predictor under those simulated conditions. The walkthrough used a local web build and saved provider responses for repeatable playback.

## Architecture

[![Hand-drawn data flow from the Expo reader through FastAPI on AWS Lightsail to page-linked blocks, Sarvam, Cloudflare, DynamoDB and private S3](docs/media/akshara-architecture.png)](docs/media/akshara-architecture.png)

**Follow a passage through the system**

1. **Session and upload.** The [Expo client](apps/app) talks to [FastAPI](apps/api/src/akshara_api) over HTTP. In private mode the API verifies Google identity, restores a session and selects that reader’s library.
2. **Extraction.** [Ingestion](apps/api/services/ingest.py) reads digital text and routes scans through [OCR](apps/api/services/ocr.py). The [research parser](apps/api/services/research.py) recovers article structure before assigning block IDs. Page references and bounding boxes, where available, let the reader return to the source.
3. **Retrieval and generation.** [Voice and Q&A](apps/api/services/voice.py), [podcasts](apps/api/services/podcast.py) and [research diagrams](apps/api/services/diagrams.py) work from document content. [Evidence handling](apps/api/services/evidence.py) connects outputs to passages. The client validates responses with [shared schemas](packages/schema).
4. **Storage.** [Private libraries](apps/api/services/accounts.py) use per-account SQLite working files. DynamoDB holds reader state, sessions and snapshot references. Private S3 stores snapshots and artifacts. The [account runbook](docs/private-accounts.md) covers recovery, revision checks and the single-worker deployment.

### AI integrations

| Integration | Responsibility |
| --- | --- |
| [Sarvam Vision](apps/api/services/ocr.py) | Document recognition for scanned pages |
| [Sarvam language models](apps/api/providers/sarvam.py) | Passage explanations, questions, formula decoding and script planning |
| [Sarvam Translate](apps/api/src/akshara_api/routes/documents.py) | Passage and chapter translation |
| [Saaras and Bulbul](apps/api/providers/sarvam.py) | Speech recognition, narration, spoken answers and podcast voices |
| [Cloudflare Workers AI](apps/api/providers/cloudflare.py) | Optional FLUX.1 Schnell color illustrations for stories |
| [Comic service](apps/api/services/comic.py) | Panel planning and rendering, with a Sarvam SVG option |

## Run locally

Use Node.js 22, pnpm 11.25.0, Python 3.12 and uv to match [CI](.github/workflows/ci-deploy.yml). From the repository root, run

```bash
pnpm install --frozen-lockfile
pnpm --filter @akshara/tokens build
pnpm --filter @akshara/schema build
cp -n apps/api/.env.example apps/api/.env
(cd apps/api && uv sync --extra dev --extra cloud)
```

Start the API and web app in separate terminals with `pnpm dev:api` and `pnpm dev:web`. Open the URL printed by Expo. The API defaults to [localhost on port 8000](http://localhost:8000/docs). Use `pnpm dev:app` for the Expo development server. On a physical phone, set `EXPO_PUBLIC_API_URL` to a reachable backend address.

**Provider modes.** The example environment uses deterministic mock providers. For live processing set `AKSHARA_PROVIDER_MODE=live` and supply `SARVAM_API_KEY` in `apps/api/.env`. Choose `IMAGE_PROVIDER=sarvam-svg` for SVG artwork or `IMAGE_PROVIDER=cloudflare` with `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` for FLUX. Keep provider credentials on the server. Restart the API when configuration changes.

Use a document you have permission to process. Live mode can send document content to external providers and consume quota. Local guest mode is for development. Configure [private accounts](docs/private-accounts.md) before accepting private uploads.

## Verify and deploy

```bash
pnpm turbo typecheck lint test --filter='!@akshara/api'
(cd apps/api && uv run --extra dev --extra cloud pytest -q tests)
pnpm export:web
curl -fsS http://localhost:8000/ready
curl -fsS http://localhost:8000/v1/health/providers
```

The [live smoke script](apps/api/scripts/live_smoke.py) exercises provider paths separately from the test suite. Inspect [the REST routes](apps/api/src/akshara_api/routes) or the local API docs for request and response formats.

The [GitHub Actions workflow](.github/workflows/ci-deploy.yml) checks both workspaces and exports the Expo web bundle. The configured AWS deployment packages the web build with FastAPI, publishes the container to ECR and rolls it out on Lightsail. The [private EAS profile](apps/app/eas.json) builds an internal Android APK and an iOS simulator app. See the [setup and sign-in checklist](docs/private-accounts.md) for native OAuth configuration.
