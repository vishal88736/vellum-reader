import { z } from "zod";

export const ContentTypeSchema = z.enum([
  "sanskrit_classic",
  "regional_classic",
  "fiction",
  "nonfiction",
  "research_paper",
]);
export type ContentType = z.infer<typeof ContentTypeSchema>;

export const LanguageOptionSchema = z.object({
  code: z.string(),
  label: z.string(),
  nativeLabel: z.string(),
  fontClass: z.string(),
  ttsSpeaker: z.string(),
  ttsLangCode: z.string(),
  dictateLangCode: z.string(),
  mayuraSupported: z.boolean(),
});
export type LanguageOption = z.infer<typeof LanguageOptionSchema>;

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  { code: "en-IN", label: "English", nativeLabel: "English", fontClass: "font-serif-en", ttsSpeaker: "simran_en_customer", ttsLangCode: "en-IN", dictateLangCode: "en-IN", mayuraSupported: true },
  { code: "hi-IN", label: "Hindi", nativeLabel: "हिन्दी", fontClass: "font-serif-devanagari", ttsSpeaker: "aparna_hi_customer", ttsLangCode: "hi-IN", dictateLangCode: "hi-IN", mayuraSupported: true },
  { code: "ta-IN", label: "Tamil", nativeLabel: "தமிழ்", fontClass: "font-serif-tamil", ttsSpeaker: "gokul_ta_narration", ttsLangCode: "ta-IN", dictateLangCode: "ta-IN", mayuraSupported: true },
  { code: "te-IN", label: "Telugu", nativeLabel: "తెలుగు", fontClass: "font-serif-en", ttsSpeaker: "kavitha_te_conversation", ttsLangCode: "te-IN", dictateLangCode: "te-IN", mayuraSupported: true },
  { code: "bn-IN", label: "Bengali", nativeLabel: "বাংলা", fontClass: "font-serif-bengali", ttsSpeaker: "roopa_bn_conversational", ttsLangCode: "bn-IN", dictateLangCode: "bn-IN", mayuraSupported: true },
  { code: "mr-IN", label: "Marathi", nativeLabel: "मराठी", fontClass: "font-serif-devanagari", ttsSpeaker: "ishita_mr_conversational", ttsLangCode: "mr-IN", dictateLangCode: "mr-IN", mayuraSupported: true },
  { code: "kn-IN", label: "Kannada", nativeLabel: "ಕನ್ನಡ", fontClass: "font-serif-en", ttsSpeaker: "chaitra_kn_conversation", ttsLangCode: "kn-IN", dictateLangCode: "kn-IN", mayuraSupported: true },
  { code: "ml-IN", label: "Malayalam", nativeLabel: "മലയാളം", fontClass: "font-serif-en", ttsSpeaker: "aparna_hi_customer", ttsLangCode: "ml-IN", dictateLangCode: "ml-IN", mayuraSupported: true },
  { code: "gu-IN", label: "Gujarati", nativeLabel: "ગુજરાતી", fontClass: "font-serif-en", ttsSpeaker: "bhavik_gu_conversation", ttsLangCode: "gu-IN", dictateLangCode: "gu-IN", mayuraSupported: true },
  { code: "od-IN", label: "Odia", nativeLabel: "ଓଡ଼ିଆ", fontClass: "font-serif-en", ttsSpeaker: "aparna_hi_customer", ttsLangCode: "od-IN", dictateLangCode: "or-IN", mayuraSupported: true },
  { code: "pa-IN", label: "Punjabi", nativeLabel: "ਪੰਜਾਬੀ", fontClass: "font-serif-en", ttsSpeaker: "anand_pa_conversation", ttsLangCode: "pa-IN", dictateLangCode: "pa-IN", mayuraSupported: true },
  { code: "sa-IN", label: "Sanskrit", nativeLabel: "संस्कृतम्", fontClass: "font-serif-sanskrit", ttsSpeaker: "aparna_hi_customer", ttsLangCode: "hi-IN", dictateLangCode: "hi-IN", mayuraSupported: false },
];

export const BULBUL_PERSONAS = [
  { id: "aparna_hi_customer", label: "Aparna (Warm Storyteller · HI)", lang: "hi-IN" },
  { id: "shubh_hi_customer", label: "Shubh (Clear Narrator · HI)", lang: "hi-IN" },
  { id: "simran_en_customer", label: "Simran (Editorial Voice · EN-IN)", lang: "en-IN" },
  { id: "sunny_en_social", label: "Sunny (Energetic · EN-IN)", lang: "en-IN" },
  { id: "gokul_ta_narration", label: "Gokul (Narration · TA)", lang: "ta-IN" },
  { id: "roopa_bn_conversational", label: "Roopa (Conversational · BN)", lang: "bn-IN" },
  { id: "ishita_mr_conversational", label: "Ishita (Conversational · MR)", lang: "mr-IN" },
  { id: "kavitha_te_conversation", label: "Kavitha (Conversational · TE)", lang: "te-IN" },
  { id: "chaitra_kn_conversation", label: "Chaitra (Conversational · KN)", lang: "kn-IN" },
  { id: "bhavik_gu_conversation", label: "Bhavik (Conversational · GU)", lang: "gu-IN" },
  { id: "anand_pa_conversation", label: "Anand (Conversational · PA)", lang: "pa-IN" },
  { id: "shubh_enhi_ads", label: "Shubh (Hinglish Code-Mix)", lang: "hi-IN" },
];

export function getLanguageMeta(code: string): LanguageOption {
  return SUPPORTED_LANGUAGES.find((l) => l.code === code) ?? SUPPORTED_LANGUAGES[0];
}

export const KeyFactSchema = z.object({
  id: z.string(),
  statement: z.string(),
  muddledVersion: z.string(),
});
export type KeyFact = z.infer<typeof KeyFactSchema>;

export const JourneyNodeSchema = z.object({
  locationName: z.string(),
  coreIdea: z.string(),
  stampIcon: z.string(),
  connectsTo: z.string().optional(),
  summaryBullets: z.array(z.string()).default([]),
  keyQuote: z.string().optional(),
  status: z.enum(["locked", "unlocked", "mastered"]),
});
export type JourneyNode = z.infer<typeof JourneyNodeSchema>;

export const ComicBubbleSchema = z.object({
  speaker: z.string(),
  text: z.string(),
  position: z.enum(["tl", "tr", "bl", "br"]),
});
export type ComicBubble = z.infer<typeof ComicBubbleSchema>;

export const ComicOverlaySchema = z.object({
  caption: z.string(),
  bubbles: z.array(ComicBubbleSchema),
});
export type ComicOverlay = z.infer<typeof ComicOverlaySchema>;

export const ComicPanelSchema = z.object({
  panelIndex: z.number(),
  artKey: z.string(),
  imageUrl: z.string(),
  visualPrompt: z.string(),
  overlays: z.record(z.string(), ComicOverlaySchema),
});
export type ComicPanel = z.infer<typeof ComicPanelSchema>;

export const TranslationBundleSchema = z.object({
  formal: z.string(),
  conversational: z.string(),
  transliteration: z.string().optional(),
});
export type TranslationBundle = z.infer<typeof TranslationBundleSchema>;

export const WordGlossaryEntrySchema = z.object({
  word: z.string(),
  transliteration: z.string(),
  sandhiSplit: z.string(),
  rootMeaning: z.string(),
  contextNote: z.string(),
});
export type WordGlossaryEntry = z.infer<typeof WordGlossaryEntrySchema>;

export const ChapterRecordSchema = z.object({
  id: z.string(),
  index: z.number(),
  title: z.string(),
  originalText: z.string(),
  transliteration: z.string().optional(),
  translations: z.record(z.string(), TranslationBundleSchema),
  glossary: z.array(WordGlossaryEntrySchema).default([]),
  keyFacts: z.array(KeyFactSchema),
  journeyNode: JourneyNodeSchema,
  comicPanels: z.array(ComicPanelSchema),
  masteryScore: z.number().min(0).max(1),
  nextReviewAt: z.string().optional(),
  keyterms: z.array(z.string()).default([]),
  characterName: z.string().optional(),
  characterRole: z.string().optional(),
  characterAvatarKey: z.string().optional(),
});
export type ChapterRecord = z.infer<typeof ChapterRecordSchema>;

export const DocumentRecordSchema = z.object({
  id: z.string(),
  title: z.string(),
  author: z.string(),
  sourceLanguage: z.string(),
  contentType: ContentTypeSchema,
  shelfLabel: z.string(),
  coverArtKey: z.string(),
  coverUrl: z.string().optional(),
  subtitle: z.string(),
  dateLabel: z.string(),
  chapters: z.array(ChapterRecordSchema),
  createdAt: z.string(),
  bookmarked: z.boolean().default(false),
});
export type DocumentRecord = z.infer<typeof DocumentRecordSchema>;

export const SavedNoteSchema = z.object({
  id: z.string(),
  documentId: z.string(),
  chapterId: z.string(),
  kind: z.enum(["voice_note", "shloka_card", "call_log", "highlight"]),
  title: z.string(),
  originalText: z.string(),
  transliteration: z.string().optional(),
  translatedText: z.string().optional(),
  targetLang: z.string().default("en-IN"),
  masteryScore: z.number().min(0).max(1).optional(),
  createdAt: z.string(),
});
export type SavedNote = z.infer<typeof SavedNoteSchema>;

export const DiaryDaySchema = z.object({
  dayLabel: z.string(),
  date: z.number(),
  month: z.string(),
  artKey: z.string().optional(),
  completedDocTitle: z.string().optional(),
  minutesRead: z.number(),
  itemsCompleted: z.number(),
  isToday: z.boolean().optional(),
});
export type DiaryDay = z.infer<typeof DiaryDaySchema>;

/* LLM Output Validation Schemas */
export const StoryboardLLMOutputSchema = z.object({
  panels: z
    .array(
      z.object({
        panelIndex: z.number(),
        visualPrompt: z.string(),
        caption: z.string(),
        bubbles: z
          .array(
            z.object({
              speaker: z.string(),
              text: z.string(),
              position: z.enum(["tl", "tr", "bl", "br"]),
            })
          )
          .min(1)
          .max(3),
      })
    )
    .min(2)
    .max(6),
});

export const WhatIfLLMOutputSchema = z.object({
  summary: z.string(),
  rewrittenPanels: z
    .array(
      z.object({
        panelIndex: z.number(),
        caption: z.string(),
        bubbles: z.array(ComicBubbleSchema).min(1).max(3),
      })
    )
    .min(1)
    .max(2),
});

export const WordDecodeLLMOutputSchema = WordGlossaryEntrySchema;

export const ClassifyUploadLLMOutputSchema = z.object({
  contentType: ContentTypeSchema,
  detectedLanguage: z.string(),
  title: z.string(),
  author: z.string(),
  summary: z.string(),
  keyFacts: z.array(KeyFactSchema).min(1).max(5),
  journeyNode: JourneyNodeSchema.pick({
    locationName: true,
    coreIdea: true,
    stampIcon: true,
    summaryBullets: true,
    keyQuote: true,
  }),
  keyterms: z.array(z.string()).max(15),
});
