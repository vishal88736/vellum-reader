import { useEffect, useState } from "react";
import type { TranslateBlockResponse } from "@akshara/schema";
import { colors, fontFamilies, lineHeights } from "@akshara/tokens";
import { ActivityIndicator, Platform, Pressable, Text, View } from "react-native";
import { FallbackChip } from "@/components/FallbackChip";
import { BookmarkIcon, CloseIcon, GlobeIcon } from "@/components/Icons";
import { translateBlockSelection } from "@/lib/api";
import { useAksharaStore } from "@/lib/store";

export interface SelectionTarget {
  blockId: string;
  selection: string;
  contextSentence?: string;
  chapterIndex?: number;
  pageNumber?: number;
  sourceLanguage?: string;
  truncatedNote?: string;
}

interface TranslatePopoverProps {
  documentId: string;
  documentTitle: string;
  target: SelectionTarget | null;
  isNight: boolean;
  onClose: () => void;
  onFallbackChange?: (used: boolean) => void;
}

const TARGET_LANGS = [
  { code: "hi", label: "HI" },
  { code: "sa", label: "SA" },
  { code: "ta", label: "TA" },
  { code: "bn", label: "BN" },
  { code: "te", label: "TE" },
  { code: "en", label: "EN" },
] as const;

const sansFont = Platform.select({
  ios: fontFamilies.sans.native,
  android: fontFamilies.sans.android,
  default: fontFamilies.sans.web,
});

const serifFont = Platform.select({
  ios: fontFamilies.serif.native,
  android: fontFamilies.serif.android,
  default: fontFamilies.serif.web,
});

export function TranslatePopover({
  documentId,
  documentTitle,
  target,
  isNight,
  onClose,
  onFallbackChange,
}: TranslatePopoverProps) {
  const targetLanguage = useAksharaStore((s) => s.targetLanguage);
  const setTargetLanguage = useAksharaStore((s) => s.setTargetLanguage);
  const saveToVault = useAksharaStore((s) => s.saveToVault);

  const [result, setResult] = useState<TranslateBlockResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!target) return;
    let alive = true;
    setLoading(true);
    setResult(null);
    setError(null);
    setSaved(false);
    translateBlockSelection({
      documentId,
      blockId: target.blockId,
      selection: target.selection,
      sourceLanguage: target.sourceLanguage,
      targetLanguage,
    })
      .then((res) => {
        if (!alive) return;
        setResult(res);
        onFallbackChange?.(Boolean(res.fallback_used));
      })
      .catch((err) => {
        if (alive) {
          setError(
            err instanceof Error && err.message
              ? err.message
              : "Translation unavailable. Try selecting a language again.",
          );
        }
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [documentId, onFallbackChange, target, targetLanguage]);

  if (!target) return null;

  const bg = isNight ? colors.nightSurface : colors.surface;
  const chipBg = isNight ? colors.nightBg : colors.cardBg;
  const ink = isNight ? colors.nightInk : colors.ink;
  const muted = isNight ? "#A8A295" : colors.mutedInk;
  const border = isNight ? "#3A3832" : colors.ink;

  const handleSave = () => {
    if (!result) return;
    saveToVault({
      documentId,
      documentTitle,
      chapterIndex: target.chapterIndex ?? 0,
      pageNumber: target.pageNumber ?? 1,
      blockId: target.blockId,
      kind: target.selection.trim().includes(" ") ? "highlight" : "vocab",
      sourceText: result.source_text,
      translatedText: result.translated_text,
      contextSentence: target.contextSentence ?? result.source_text,
      sourceLanguage: result.source_language,
      targetLanguage: result.target_language,
    });
    setSaved(true);
  };

  return (
    <View
      style={{
        backgroundColor: bg,
        borderRadius: 16,
        borderWidth: 1.5,
        borderColor: border,
        padding: 14,
        gap: 10,
      }}
    >
      <View className="flex-row items-center justify-between gap-2">
        <View className="flex-row items-center gap-1.5">
          <GlobeIcon size={14} color={colors.teal} />
          <Text
            style={{
              fontFamily: sansFont,
              fontSize: 10,
              fontWeight: "700",
              letterSpacing: 0.9,
              color: colors.teal,
            }}
          >
            BILINGUAL TRANSLATE
          </Text>
          {(result?.fallback_used || result?.provider === "offline-fallback") && (
            <FallbackChip
              label={result.fallback_used ? "Fallback mode" : "Mock / Offline"}
              isNight={isNight}
            />
          )}
        </View>
        <Pressable onPress={onClose} accessibilityLabel="Close translation popover">
          <CloseIcon size={14} color={muted} />
        </Pressable>
      </View>

      <View className="flex-row flex-wrap gap-1.5">
        {TARGET_LANGS.map((lang) => {
          const active = targetLanguage === lang.code;
          return (
            <Pressable
              key={lang.code}
              onPress={() => setTargetLanguage(lang.code)}
              style={{
                paddingHorizontal: 9,
                paddingVertical: 4,
                borderRadius: 999,
                backgroundColor: active ? colors.teal : chipBg,
              }}
            >
              <Text
                style={{
                  fontFamily: sansFont,
                  fontSize: 11,
                  fontWeight: "700",
                  color: active ? colors.surface : muted,
                }}
              >
                {lang.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View style={{ backgroundColor: chipBg, borderRadius: 10, padding: 10, gap: 4 }}>
        <Text style={{ fontFamily: sansFont, fontSize: 12, color: muted }}>
          {target.selection}
        </Text>
        {loading ? (
          <View className="flex-row items-center gap-2" style={{ paddingVertical: 4 }}>
            <ActivityIndicator size="small" color={colors.teal} />
            <Text style={{ fontFamily: sansFont, fontSize: 12, color: muted }}>
              Translating…
            </Text>
          </View>
        ) : (
          <Text
            style={{
              fontFamily: serifFont,
              fontSize: 17,
              lineHeight: Math.round(17 * lineHeights.indic),
              fontWeight: "600",
              color: ink,
            }}
          >
            {error ?? result?.translated_text}
          </Text>
        )}
      </View>

      {target.truncatedNote && (
        <Text style={{ fontFamily: sansFont, fontSize: 10, color: colors.terracotta }}>
          {target.truncatedNote}
        </Text>
      )}

      {result?.note && (
        <Text style={{ fontFamily: sansFont, fontSize: 10, color: muted }}>
          {result.note}
        </Text>
      )}

      <Pressable
        onPress={handleSave}
        disabled={loading || saved || !result}
        className="flex-row items-center justify-center gap-2"
        style={{
          backgroundColor: saved ? colors.cardBg : colors.terracotta,
          borderRadius: 999,
          paddingVertical: 9,
          paddingHorizontal: 14,
        }}
      >
        <BookmarkIcon size={14} color={saved ? colors.teal : colors.surface} />
        <Text
          style={{
            fontFamily: sansFont,
            fontSize: 12,
            fontWeight: "700",
            color: saved ? colors.teal : colors.surface,
          }}
        >
          {saved ? "Saved to Vault" : "Save to Vault"}
        </Text>
      </Pressable>
    </View>
  );
}
