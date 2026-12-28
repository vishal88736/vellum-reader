import { useMemo, useState } from "react";
import { colors, fontFamilies } from "@akshara/tokens";
import { Platform, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { ChevronDownIcon, SearchIcon } from "@/components/Icons";
import {
  OTHER_TRANSLATE_LANGUAGES,
  PINNED_TRANSLATE_LANGUAGES,
  TRANSLATE_LANGUAGES,
  getTranslateLanguage,
  normalizeTranslateCode,
  type TranslateLanguage,
} from "@/lib/languages";

interface LanguagePickerProps {
  value: string;
  onChange: (code: string) => void;
  isNight: boolean;
  disabled?: boolean;
  labelPrefix?: string;
}

const sansFont = Platform.select({
  ios: fontFamilies.sans.native,
  android: fontFamilies.sans.android,
  default: fontFamilies.sans.web,
});

export function TranslateLanguagePicker({
  value,
  onChange,
  isNight,
  disabled = false,
  labelPrefix,
}: LanguagePickerProps) {
  const [expanded, setExpanded] = useState(false);
  const [query, setQuery] = useState("");

  const activeCode = normalizeTranslateCode(value);
  const activeLang = getTranslateLanguage(activeCode);
  const isOtherActive = !activeLang.pinned;

  const chipBg = isNight ? "#242421" : colors.cardBg;
  const surfaceBg = isNight ? "#1A1A18" : colors.surface;
  const ink = isNight ? "#F2EFE9" : "#141413";
  const muted = isNight ? "#B2ADA2" : colors.mutedInk;
  const border = isNight ? "#3A3832" : "#D6CCBA";

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list: readonly TranslateLanguage[] = q ? TRANSLATE_LANGUAGES : OTHER_TRANSLATE_LANGUAGES;
    if (!q) return list;
    return list.filter(
      (l) =>
        l.label.toLowerCase().includes(q) ||
        l.code.toLowerCase().includes(q) ||
        l.bcp47.toLowerCase().includes(q) ||
        l.nativeLabel.toLowerCase().includes(q),
    );
  }, [query]);

  const handlePick = (code: string) => {
    onChange(code);
    setExpanded(false);
    setQuery("");
  };

  return (
    <View style={{ gap: 8 }}>
      <View className="flex-row flex-wrap items-center gap-1.5">
        {labelPrefix ? (
          <Text
            style={{
              fontFamily: sansFont,
              fontSize: 10,
              fontWeight: "700",
              letterSpacing: 0.7,
              color: muted,
              marginRight: 2,
            }}
          >
            {labelPrefix}
          </Text>
        ) : null}

        {PINNED_TRANSLATE_LANGUAGES.map((lang) => {
          const active = activeCode === lang.code;
          return (
            <Pressable
              key={lang.code}
              disabled={disabled}
              onPress={() => handlePick(lang.code)}
              accessibilityRole="button"
              accessibilityLabel={`Translate to ${lang.label}`}
              accessibilityState={{ selected: active, disabled }}
              style={{
                paddingHorizontal: 9,
                paddingVertical: 4,
                borderRadius: 999,
                backgroundColor: active ? colors.teal : chipBg,
                borderWidth: 1,
                borderColor: active ? colors.teal : border,
                opacity: disabled ? 0.55 : 1,
              }}
            >
              <Text
                style={{
                  fontFamily: sansFont,
                  fontSize: 11,
                  fontWeight: "700",
                  color: active ? colors.surface : ink,
                }}
              >
                {lang.shortLabel}
              </Text>
            </Pressable>
          );
        })}

        {isOtherActive && (
          <Pressable
            disabled={disabled}
            onPress={() => setExpanded((v) => !v)}
            accessibilityRole="button"
            accessibilityLabel={`Active language ${activeLang.label}`}
            style={{
              paddingHorizontal: 9,
              paddingVertical: 4,
              borderRadius: 999,
              backgroundColor: colors.teal,
              borderWidth: 1,
              borderColor: colors.teal,
            }}
          >
            <Text style={{ fontFamily: sansFont, fontSize: 11, fontWeight: "700", color: colors.surface }}>
              {activeLang.shortLabel} · {activeLang.nativeLabel}
            </Text>
          </Pressable>
        )}

        <Pressable
          disabled={disabled}
          onPress={() => setExpanded((v) => !v)}
          accessibilityRole="button"
          accessibilityLabel={expanded ? "Hide more languages" : "More languages"}
          className="flex-row items-center gap-1"
          style={{
            paddingHorizontal: 9,
            paddingVertical: 4,
            borderRadius: 999,
            backgroundColor: expanded ? (isNight ? "#2F2C24" : "#ECE6DA") : surfaceBg,
            borderWidth: 1,
            borderColor: border,
          }}
        >
          <Text style={{ fontFamily: sansFont, fontSize: 11, fontWeight: "700", color: isNight ? colors.gold : colors.teal }}>
            {expanded ? "Less" : `+${OTHER_TRANSLATE_LANGUAGES.length} More`}
          </Text>
          <ChevronDownIcon size={12} color={isNight ? colors.gold : colors.teal} />
        </Pressable>
      </View>

      {expanded && (
        <View
          style={{
            backgroundColor: surfaceBg,
            borderRadius: 12,
            borderWidth: 1,
            borderColor: border,
            padding: 10,
            gap: 8,
          }}
        >
          <View
            className="flex-row items-center gap-2"
            style={{
              backgroundColor: chipBg,
              borderRadius: 9,
              borderWidth: 1,
              borderColor: border,
              paddingHorizontal: 10,
              paddingVertical: 6,
            }}
          >
            <SearchIcon size={14} color={muted} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search 23 languages (e.g. Urdu, Assamese, ur, od)…"
              placeholderTextColor={muted}
              accessibilityLabel="Search translation languages"
              style={{
                flex: 1,
                fontFamily: sansFont,
                fontSize: 12.5,
                color: ink,
                paddingVertical: 0,
              }}
            />
          </View>

          <ScrollView
            nestedScrollEnabled
            style={{ maxHeight: 210 }}
            contentContainerStyle={{ gap: 4 }}
          >
            {filtered.length === 0 ? (
              <Text style={{ fontFamily: sansFont, fontSize: 12, color: muted, padding: 8 }}>
                No matching language for "{query}".
              </Text>
            ) : (
              filtered.map((lang) => {
                const active = activeCode === lang.code;
                return (
                  <Pressable
                    key={lang.code}
                    disabled={disabled}
                    onPress={() => handlePick(lang.code)}
                    accessibilityRole="button"
                    accessibilityLabel={`Select ${lang.label} (${lang.bcp47})`}
                    className="flex-row items-center justify-between gap-2"
                    style={{
                      paddingHorizontal: 10,
                      paddingVertical: 8,
                      borderRadius: 8,
                      backgroundColor: active ? (isNight ? "rgba(29,77,79,0.45)" : "#E2EBE8") : "transparent",
                    }}
                  >
                    <View className="flex-row items-center gap-2" style={{ flex: 1, minWidth: 0 }}>
                      <Text style={{ fontFamily: sansFont, fontSize: 12.5, fontWeight: active ? "700" : "600", color: ink }}>
                        {lang.label}
                      </Text>
                      <Text style={{ fontFamily: sansFont, fontSize: 13, color: muted }}>
                        {lang.nativeLabel}
                      </Text>
                    </View>
                    <View className="flex-row items-center gap-1.5">
                      {!lang.ttsSupported && (
                        <View
                          style={{
                            paddingHorizontal: 6,
                            paddingVertical: 2,
                            borderRadius: 999,
                            backgroundColor: isNight ? "#2D2922" : "#F3EFE6",
                            borderWidth: 1,
                            borderColor: border,
                          }}
                        >
                          <Text style={{ fontFamily: sansFont, fontSize: 9.5, fontWeight: "700", color: muted }}>
                            Text only
                          </Text>
                        </View>
                      )}
                      <Text style={{ fontFamily: sansFont, fontSize: 10.5, fontWeight: "600", color: muted }}>
                        {lang.bcp47}
                      </Text>
                    </View>
                  </Pressable>
                );
              })
            )}
          </ScrollView>
        </View>
      )}
    </View>
  );
}
