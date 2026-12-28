import { useEffect, useState } from "react";
import type { TranslateBlockResponse } from "@akshara/schema";
import { colors, fontFamilies, lineHeights } from "@akshara/tokens";
import { ActivityIndicator, Platform, Pressable, Text, View } from "react-native";
import { FallbackChip } from "@/components/FallbackChip";
import { BookmarkIcon, CloseIcon, GlobeIcon } from "@/components/Icons";
import { TranslateLanguagePicker } from "@/components/reader/LanguagePicker";
import { translateBlockSelection } from "@/lib/api";
import { getTranslateLanguage, normalizeTranslateCode } from "@/lib/languages";
import { useAksharaStore } from "@/lib/store";

export interface SelectionTarget {
  blockId: string;
  selection: string;
  contextSentence?: string;
  chapterIndex?: number;
  pageNumber?: number;
  sourceLanguage?: string;
  truncatedNote?: string;
  isFullBlock?: boolean;
}

interface TranslatePopoverProps {
  documentId: string;
  documentTitle: string;
  target: SelectionTarget | null;
  isNight: boolean;
  onClose: () => void;
  onFallbackChange?: (used: boolean) => void;
  onApplyInline?: (translatedText: string, languageCode: string) => void;
}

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
  onApplyInline,
}: TranslatePopoverProps) {
  const targetLanguage = useAksharaStore((s) => s.targetLanguage);
  const setTargetLanguage = useAksharaStore((s) => s.setTargetLanguage);
  const saveToVault = useAksharaStore((s) => s.saveToVault);

  const [result, setResult] = useState<TranslateBlockResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [saved, setSaved] = useState(false);
  const [appliedInline, setAppliedInline] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeLang = getTranslateLanguage(targetLanguage);

  useEffect(() => {
    if (!target) return;
    let alive = true;
    setLoading(true);
    setResult(null);
    setError(null);
    setSaved(false);
    setAppliedInline(false);
    translateBlockSelection({
      documentId,
      blockId: target.blockId,
      selection: target.selection,
      sourceLanguage: target.sourceLanguage,
      targetLanguage: activeLang.code,
    })
      .then((res) => {
        if (!alive) return;
        setResult(res);
        onFallbackChange?.(Boolean(res.fallback_used || res.provider === "offline-fallback"));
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
  }, [activeLang.code, documentId, onFallbackChange, target]);

  if (!target) return null;

  const bg = isNight ? colors.nightSurface : colors.surface;
  const chipBg = isNight ? colors.nightBg : colors.cardBg;
  const ink = isNight ? colors.nightInk : colors.ink;
  const muted = isNight ? "#A8A295" : colors.mutedInk;
  const border = isNight ? "#3A3832" : colors.ink;
  const isMockOrOffline = result?.provider === "offline-fallback";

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
      sourceLanguage: normalizeTranslateCode(result.source_language),
      targetLanguage: normalizeTranslateCode(result.target_language),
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
        <View className="flex-row flex-wrap items-center gap-1.5" style={{ flex: 1 }}>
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
            INLINE TRANSLATE · {activeLang.bcp47}
          </Text>
          {(isMockOrOffline || result?.fallback_used) && (
            <FallbackChip
              label={isMockOrOffline ? "Mock / Offline" : "Fallback mode"}
              isNight={isNight}
            />
          )}
        </View>
        <Pressable onPress={onClose} accessibilityLabel="Close translation popover">
          <CloseIcon size={14} color={muted} />
        </Pressable>
      </View>

      <TranslateLanguagePicker
        value={activeLang.code}
        onChange={(code) => setTargetLanguage(normalizeTranslateCode(code))}
        isNight={isNight}
      />

      <View className="flex-row flex-wrap items-center gap-2">
        {onApplyInline && (
          <Pressable
            onPress={() => {
              if (!result) return;
              onApplyInline(result.translated_text, activeLang.code);
              setAppliedInline(true);
            }}
            disabled={loading || !result || Boolean(error)}
            accessibilityRole="button"
            accessibilityLabel="Flip passage in place"
            style={{
              flex: 1,
              minWidth: 128,
              backgroundColor: appliedInline ? (isNight ? "#243836" : "#DCE8E5") : colors.teal,
              borderRadius: 999,
              paddingVertical: 9,
              paddingHorizontal: 14,
              alignItems: "center",
              opacity: loading || !result || Boolean(error) ? 0.5 : 1,
            }}
          >
            <Text
              style={{
                fontFamily: sansFont,
                fontSize: 12,
                fontWeight: "700",
                color: appliedInline ? (isNight ? colors.gold : colors.teal) : colors.surface,
              }}
            >
              {appliedInline ? `Shown in ${activeLang.shortLabel}` : `Flip in place`}
            </Text>
          </Pressable>
        )}

        <Pressable
          onPress={handleSave}
          disabled={loading || saved || !result}
          accessibilityRole="button"
          accessibilityLabel="Save translation to Vault"
          className="flex-row items-center justify-center gap-1.5"
          style={{
            flex: 1,
            minWidth: 120,
            backgroundColor: saved ? colors.cardBg : colors.terracotta,
            borderRadius: 999,
            paddingVertical: 9,
            paddingHorizontal: 14,
            opacity: loading || !result ? 0.55 : 1,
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

      <View style={{ backgroundColor: chipBg, borderRadius: 10, padding: 10, gap: 6 }}>
        <Text
          numberOfLines={4}
          style={{ fontFamily: sansFont, fontSize: 11.5, lineHeight: 16, color: muted }}
        >
          {target.selection}
        </Text>
        {loading ? (
          <View className="flex-row items-center gap-2" style={{ paddingVertical: 4 }}>
            <ActivityIndicator size="small" color={colors.teal} />
            <Text style={{ fontFamily: sansFont, fontSize: 12, color: muted }}>
              Translating to {activeLang.label} ({activeLang.nativeLabel})…
            </Text>
          </View>
        ) : (
          <Text
            selectable
            accessibilityLabel={error ? "Translation error" : `Translated text in ${activeLang.label}`}
            style={{
              fontFamily: serifFont,
              fontSize: 16.5,
              lineHeight: Math.round(16.5 * lineHeights.indic),
              fontWeight: "600",
              color: error ? colors.terracotta : ink,
              writingDirection: activeLang.rtl ? "rtl" : "ltr",
              textAlign: activeLang.rtl ? "right" : "left",
            }}
          >
            {error ?? result?.translated_text}
          </Text>
        )}
      </View>

      {target.truncatedNote && (
        <Text style={{ fontFamily: sansFont, fontSize: 10.5, fontWeight: "600", color: colors.terracotta }}>
          {target.truncatedNote}
        </Text>
      )}

      {result?.note && (
        <Text style={{ fontFamily: sansFont, fontSize: 10, color: muted }}>
          {result.note}
        </Text>
      )}
    </View>
  );
}
