# Vellum — Read More & Remember

A mobile-first editorial reading and memory-retention PWA across four equal content pillars:

1. **Global Books (Fiction & Non-Fiction)** — e.g. *Atomic Habits* sample chapter
2. **Research Papers & Technical PDFs** — e.g. *AI and Relational Deskilling*
3. **Regional Indian Classics** — e.g. *Thirukkural*
4. **Sanskrit Classics, Vedas & Poetry** — *Abhijnanashakuntalam*, *Meghaduta*, *Katha Upanishad*

## Key Features

- **Today & Morning Report** — Frosted sage hero card (`#C9D0CE`), quick-access shelves, 7-day reading diary strip, daily 4-panel micro-comic, and automatic spaced-repetition queue for retention `< 75%`.
- **3-Mode Editorial Reader (`Original` · `Translated` · `Comic`)** — Tap-any-word sandhi/etymology popover, Dual-View + IAST transliteration, text-free Webtoon panels with live DOM speech-bubble overlays (zero image regeneration on language switch), `"Change One Moment"` (`What If?`) alternate branch, Ask the Book Q&A, Bulbul v4 Flash narration, and `AA` typography controls.
- **Upload Anything (`Library`)** — PDF, scanned images, EPUB, DOCX, TXT/MD, or pasted text parsed via Sarvam Vision (`sarvam-vision`), auto-classified, and saved to SQLite.
- **Book Journey Map & Reading Diary (`Journey`)** — Hand-drawn vertical ink SVG route map connecting chapter landmarks with `locked` / `unlocked` / `mastered` states.
- **Active Memory Engine (`Recall`)** — **Call the Forgetful Character** (`saaras:v4` + `sarvam-105b-conversations` + `sarvam-prism` live grading), **20-Second Voice Reflection** (`Dictate` + `sarvam-prism`), and bilingual Shloka Cards with 1-tap audio.

## Official Sarvam AI Stack

All calls use official endpoints and SDK conventions from `sarvamai/skills` with SQLite caching and deterministic offline demo fallback when `SARVAM_API_KEY` is omitted:

- **Document AI:** `sarvam-vision` (`/doc-ai/v1/job/parse`)
- **Translation:** `sarvam-translate:v1` (formal/classical) & `mayura:v1` (conversational/comic bubbles)
- **Script & Language:** `/transliterate` & `/text-lid`
- **Reasoning & Dialogue:** `sarvam-105b` & `sarvam-105b-conversations`
- **Speech:** `saaras:v4` (STT with `keyterms`), `POST /v2/dictate`, and `bulbul:v4-flash` (persona voices)
- **Recall Grading:** `sarvam-prism` (`POST /v2/systemone`, calibrated `noul` & `score` probabilities)

## Setup

```bash
npm install
cp .env.example .env.local   # add SARVAM_API_KEY for live API calls
npm run dev
```

Visit `http://localhost:3000`.
