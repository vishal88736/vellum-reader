/** Exact 23 live-verified Sarvam Translate locales mirrored from apps/api/providers/sarvam.py (TRANSLATE_BCP47). */
export interface TranslateLanguage {
  code: string;
  bcp47: string;
  label: string;
  shortLabel: string;
  nativeLabel: string;
  pinned?: boolean;
  ttsSupported: boolean;
  rtl?: boolean;
}

export const TRANSLATE_LANGUAGES: readonly TranslateLanguage[] = [
  // Pinned common Indic + English choices at top
  { code: "en", bcp47: "en-IN", label: "English", shortLabel: "EN", nativeLabel: "English", pinned: true, ttsSupported: true },
  { code: "hi", bcp47: "hi-IN", label: "Hindi", shortLabel: "HI", nativeLabel: "हिन्दी", pinned: true, ttsSupported: true },
  { code: "sa", bcp47: "sa-IN", label: "Sanskrit", shortLabel: "SA", nativeLabel: "संस्कृतम्", pinned: true, ttsSupported: true },
  { code: "ta", bcp47: "ta-IN", label: "Tamil", shortLabel: "TA", nativeLabel: "தமிழ்", pinned: true, ttsSupported: true },
  { code: "bn", bcp47: "bn-IN", label: "Bengali", shortLabel: "BN", nativeLabel: "বাংলা", pinned: true, ttsSupported: true },
  { code: "te", bcp47: "te-IN", label: "Telugu", shortLabel: "TE", nativeLabel: "తెలుగు", pinned: true, ttsSupported: true },
  { code: "mr", bcp47: "mr-IN", label: "Marathi", shortLabel: "MR", nativeLabel: "मराठी", pinned: true, ttsSupported: true },
  { code: "ml", bcp47: "ml-IN", label: "Malayalam", shortLabel: "ML", nativeLabel: "മലയാളം", pinned: true, ttsSupported: true },
  { code: "or", bcp47: "od-IN", label: "Odia", shortLabel: "OR", nativeLabel: "ଓଡ଼ିଆ", pinned: true, ttsSupported: true },

  // Remaining live-verified Translate locales (ur & as are text-only until Stage 3 TTS)
  { code: "ur", bcp47: "ur-IN", label: "Urdu", shortLabel: "UR", nativeLabel: "اردو", ttsSupported: false, rtl: true },
  { code: "as", bcp47: "as-IN", label: "Assamese", shortLabel: "AS", nativeLabel: "অসমীয়া", ttsSupported: false },
  { code: "gu", bcp47: "gu-IN", label: "Gujarati", shortLabel: "GU", nativeLabel: "ગુજરાતી", ttsSupported: true },
  { code: "kn", bcp47: "kn-IN", label: "Kannada", shortLabel: "KN", nativeLabel: "ಕನ್ನಡ", ttsSupported: true },
  { code: "pa", bcp47: "pa-IN", label: "Punjabi", shortLabel: "PA", nativeLabel: "ਪੰਜਾਬੀ", ttsSupported: true },
  { code: "ne", bcp47: "ne-IN", label: "Nepali", shortLabel: "NE", nativeLabel: "नेपाली", ttsSupported: false },
  { code: "brx", bcp47: "brx-IN", label: "Bodo", shortLabel: "BRX", nativeLabel: "बड़ो", ttsSupported: false },
  { code: "doi", bcp47: "doi-IN", label: "Dogri", shortLabel: "DOI", nativeLabel: "डोगरी", ttsSupported: false },
  { code: "kok", bcp47: "kok-IN", label: "Konkani", shortLabel: "KOK", nativeLabel: "कोंकणी", ttsSupported: false },
  { code: "ks", bcp47: "ks-IN", label: "Kashmiri", shortLabel: "KS", nativeLabel: "كٲشُر", ttsSupported: false, rtl: true },
  { code: "mai", bcp47: "mai-IN", label: "Maithili", shortLabel: "MAI", nativeLabel: "मैथिली", ttsSupported: false },
  { code: "mni", bcp47: "mni-IN", label: "Manipuri", shortLabel: "MNI", nativeLabel: "মৈতৈলোন্", ttsSupported: false },
  { code: "sat", bcp47: "sat-IN", label: "Santali", shortLabel: "SAT", nativeLabel: "ᱥᱟᱱᱛᱟᱲᱤ", ttsSupported: false },
  { code: "sd", bcp47: "sd-IN", label: "Sindhi", shortLabel: "SD", nativeLabel: "سنڌي", ttsSupported: false, rtl: true },
];

export const PINNED_TRANSLATE_LANGUAGES = TRANSLATE_LANGUAGES.filter((l) => l.pinned);
export const OTHER_TRANSLATE_LANGUAGES = TRANSLATE_LANGUAGES.filter((l) => !l.pinned);
export const TTS_LANGUAGES = TRANSLATE_LANGUAGES.filter((l) => l.ttsSupported);
export const NATIVE_TTS_LANGUAGES = TTS_LANGUAGES.filter((l) => l.code !== "sa");
export const TEXT_ONLY_TTS_LANGUAGES = TRANSLATE_LANGUAGES.filter((l) => !l.ttsSupported);

/** Map UI/ISO code to backend Sarvam Bulbul v4 Flash TTS BCP-47 code (`or` -> `od-IN`, `sa` -> `hi-IN`). */
export function toTtsBcp47(code: string): string {
  const canonical = normalizeTranslateCode(code);
  if (canonical === "sa") return "hi-IN";
  if (canonical === "or") return "od-IN";
  return toTranslateBcp47(canonical);
}

const BY_CODE = new Map<string, TranslateLanguage>(
  TRANSLATE_LANGUAGES.map((lang) => [lang.code, lang]),
);

const TRANSLATE_BCP47_MAP: Record<string, string> = {
  ...Object.fromEntries(TRANSLATE_LANGUAGES.map((l) => [l.code, l.bcp47])),
  od: "od-IN",
  "or-in": "od-IN",
  "od-in": "od-IN",
  "sa-in": "sa-IN",
  "hi-en": "hi-IN",
  "en-hi": "hi-IN",
  enhi: "hi-IN",
};

/** Normalize any ISO/BCP-47 alias into our canonical UI language code (`od`/`or-IN` -> `or`). */
export function normalizeTranslateCode(code?: string | null): string {
  if (!code) return "en";
  const norm = code.trim().toLowerCase().replace(/_/g, "-");
  if (!norm || norm === "und") return "en";
  if (norm === "od" || norm === "or" || norm === "od-in" || norm === "or-in") return "or";
  if (norm === "hi-en" || norm === "en-hi" || norm === "enhi") return "hi";
  const base = norm.split("-")[0] ?? norm;
  return BY_CODE.has(base) ? base : base;
}

/** Map UI/ISO code to backend Sarvam Translate BCP-47 code (`or`/`or-IN` -> `od-IN`, `sa` -> `sa-IN`). */
export function toTranslateBcp47(code: string): string {
  const norm = code.trim().toLowerCase().replace(/_/g, "-");
  if (norm in TRANSLATE_BCP47_MAP) return TRANSLATE_BCP47_MAP[norm]!;
  if (norm.endsWith("-in")) {
    const base = norm.slice(0, -3);
    if (base in TRANSLATE_BCP47_MAP) return TRANSLATE_BCP47_MAP[base]!;
  }
  return code.trim();
}

export function getTranslateLanguage(code?: string | null): TranslateLanguage {
  const key = normalizeTranslateCode(code);
  return BY_CODE.get(key) ?? TRANSLATE_LANGUAGES[0]!;
}
