# Akshara

Cross-platform editorial reading & memory monorepo (`pnpm` + `Turborepo`).

## Layout

- **`apps/app`** — Expo SDK 58 + Expo Router (iOS, Android, Web via `bundler: "metro"`), TypeScript strict mode, NativeWind v4.
  - `/` — Editorial welcome screen wired to `@akshara/tokens` and `@akshara/akshu`.
  - `/dev/akshu` — Debug workbench showing all 6 Akshu v2.0 expressions, a live `speakingLevel` slider (`0..1`), animation & night-stage toggles, and size checks at `32px`, `64px`, `128px`, and `200px`.
- **`apps/api`** — FastAPI + Pydantic v2 + `uvicorn` scaffold with `GET /health` and local web/mobile CORS configured.
- **`packages/tokens`** — Locked editorial palette, reader-only night theme, typography scale (Indic/Devanagari-safe `1.75` line-height), and `tailwindThemeExtend` helper.
- **`packages/akshu`** — `<AkshuMascot state size animated speakingLevel />` built with `react-native-svg` and `react-native-reanimated`.

## Getting Started

```bash
# 1. Install JS workspace dependencies
pnpm install

# 2. Install Python API dependencies
cd apps/api && uv sync --extra dev && cd ../..

# 3. Build tokens & run checks
pnpm build
pnpm typecheck
pnpm test
```

## Running Locally

```bash
# Start Expo app (press w for web, i for iOS, a for Android)
pnpm dev:app

# Or open web directly
pnpm dev:web

# Start FastAPI server on :8000
pnpm dev:api
```

Then visit `/dev/akshu` in the app or `http://localhost:8000/health` on the API.
