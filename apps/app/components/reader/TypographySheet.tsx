import { colors, fontFamilies } from "@akshara/tokens";
import { Modal, ScrollView, Platform, Pressable, Switch, Text, useWindowDimensions, View } from "react-native";
import { CloseIcon } from "@/components/Icons";
import {
  useAksharaStore,
  type LineHeightMode,
  type ReaderColumnWidth,
  type ReaderFontFamily,
  type ReaderTheme,
} from "@/lib/store";

interface TypographySheetProps {
  visible: boolean;
  onClose: () => void;
}

const sansFont = Platform.select({
  ios: fontFamilies.sans.native,
  android: fontFamilies.sans.android,
  default: fontFamilies.sans.web,
});

const LINE_HEIGHT_OPTIONS: Array<{ id: LineHeightMode; label: string; sub: string }> = [
  { id: "cozy", label: "Compact", sub: "1.5×" },
  { id: "indic", label: "Normal", sub: "1.75×" },
  { id: "airy", label: "Relaxed", sub: "1.95×" },
];

const FONT_OPTIONS: Array<{ id: ReaderFontFamily; label: string }> = [
  { id: "serif", label: "Serif" },
  { id: "sans", label: "Sans" },
  { id: "indic", label: "Indic" },
];

const BASE_FONT_SIZE = 18;
const MIN_FONT_SIZE = 14;
const MAX_FONT_SIZE = 28;

const COLUMN_WIDTH_OPTIONS: Array<{ id: ReaderColumnWidth; label: string; sub: string }> = [
  { id: "narrow", label: "Narrow", sub: "560px" },
  { id: "balanced", label: "Balanced", sub: "680px" },
  { id: "wide", label: "Wide", sub: "840px" },
];

const THEME_OPTIONS: Array<{ id: ReaderTheme; label: string; bg: string; ink: string }> = [
  { id: "light", label: "Light", bg: "#FFFFFF", ink: "#141413" },
  { id: "parchment", label: "Warm Cream", bg: colors.parchment, ink: colors.ink },
  { id: "night", label: "Dark", bg: "#111110", ink: "#F2EFE9" },
];

export function TypographySheet({ visible, onClose }: TypographySheetProps) {
  const { width } = useWindowDimensions();
  const isWide = width >= 768;
  const typography = useAksharaStore((s) => s.typography);
  const updateTypography = useAksharaStore((s) => s.updateTypography);

  const isNight = typography.theme === "night";
  const sheetBg = isNight ? "#1A1A18" : colors.surface;
  const textColor = isNight ? "#F2EFE9" : "#141413";
  const mutedColor = isNight ? "#B2ADA2" : colors.mutedInk;
  const borderColor = isNight ? "#33332E" : "#DED5C5";
  const chipBg = isNight ? "#242421" : colors.cardBg;
  const columnWidth = typography.columnWidth ?? "balanced";
  const scalePercent = Math.round((typography.fontSize / BASE_FONT_SIZE) * 100);
  const adjustFontSize = (delta: number) => {
    const next = Math.max(MIN_FONT_SIZE, Math.min(MAX_FONT_SIZE, Math.round(typography.fontSize + delta)));
    updateTypography({ fontSize: next });
  };

  return (
    <Modal visible={visible} transparent animationType={isWide ? "fade" : "slide"} onRequestClose={onClose}>
      <Pressable
        onPress={onClose}
        style={{
          flex: 1,
          backgroundColor: isWide ? "rgba(26,25,22,0.05)" : "rgba(26,25,22,0.45)",
          paddingTop: isWide ? 60 : 36,
          paddingRight: isWide ? 30 : 0,
          justifyContent: isWide ? "flex-start" : "flex-end",
          alignItems: isWide ? "flex-end" : "center",
        }}
      >
        <Pressable
          onPress={() => undefined}
          style={{
            width: "100%",
            maxHeight: "100%",
            maxWidth: isWide ? 374 : 540,
            borderRadius: isWide ? 15 : 0,
            backgroundColor: sheetBg,
            borderTopLeftRadius: 24,
            borderTopRightRadius: 24,
            borderWidth: 1,
            borderColor,
            overflow: "hidden",
          }}
        >
          <ScrollView contentContainerStyle={{ padding: 18, gap: 14 }}>
            <View className="flex-row items-center justify-between">
              <View>
                <Text
                  style={{
                    fontFamily: sansFont,
                    fontSize: 18,
                    fontWeight: "700",
                    color: textColor,
                  }}
                >
                  Reading Preferences
                </Text>
              </View>
              <Pressable
                onPress={onClose}
                accessibilityRole="button"
                accessibilityLabel="Close typography settings"
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 17,
                  backgroundColor: chipBg,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <CloseIcon size={16} color={textColor} />
              </Pressable>
            </View>

            {/* Text scale A- / A+ with live % readout */}
            <View style={{ gap: 8 }}>
              <View className="flex-row items-center justify-between">
                <Text style={{ fontFamily: sansFont, fontSize: 13, fontWeight: "700", color: textColor }}>
                  Text Size
                </Text>
                <Text
                  style={{
                    fontFamily: sansFont,
                    fontSize: 13,
                    fontWeight: "700",
                    color: isNight ? colors.gold : colors.teal,
                  }}
                >
                  {scalePercent}% · {Math.round(typography.fontSize)}px
                </Text>
              </View>
              <View className="flex-row items-center gap-2">
                <Pressable
                  onPress={() => adjustFontSize(-2)}
                  disabled={typography.fontSize <= MIN_FONT_SIZE}
                  accessibilityRole="button"
                  accessibilityLabel="Decrease text size"
                  style={{
                    flex: 1,
                    paddingVertical: 10,
                    borderRadius: 12,
                    backgroundColor: chipBg,
                    borderWidth: 1,
                    borderColor,
                    alignItems: "center",
                    opacity: typography.fontSize <= MIN_FONT_SIZE ? 0.45 : 1,
                  }}
                >
                  <Text style={{ fontFamily: sansFont, fontSize: 14, fontWeight: "700", color: textColor }}>A−</Text>
                </Pressable>
                <Pressable
                  onPress={() => updateTypography({ fontSize: BASE_FONT_SIZE })}
                  accessibilityRole="button"
                  accessibilityLabel="Reset text size to 100 percent"
                  style={{
                    paddingHorizontal: 14,
                    paddingVertical: 10,
                    borderRadius: 12,
                    backgroundColor: scalePercent === 100 ? colors.teal : chipBg,
                    borderWidth: 1,
                    borderColor: scalePercent === 100 ? colors.teal : borderColor,
                    alignItems: "center",
                  }}
                >
                  <Text
                    style={{
                      fontFamily: sansFont,
                      fontSize: 13,
                      fontWeight: "700",
                      color: scalePercent === 100 ? colors.surface : textColor,
                    }}
                  >
                    100%
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => adjustFontSize(2)}
                  disabled={typography.fontSize >= MAX_FONT_SIZE}
                  accessibilityRole="button"
                  accessibilityLabel="Increase text size"
                  style={{
                    flex: 1,
                    paddingVertical: 10,
                    borderRadius: 12,
                    backgroundColor: chipBg,
                    borderWidth: 1,
                    borderColor,
                    alignItems: "center",
                    opacity: typography.fontSize >= MAX_FONT_SIZE ? 0.45 : 1,
                  }}
                >
                  <Text style={{ fontFamily: sansFont, fontSize: 17, fontWeight: "700", color: textColor }}>A+</Text>
                </Pressable>
              </View>
            </View>

            {/* Line height toggle */}
            <View style={{ gap: 8 }}>
              <Text style={{ fontFamily: sansFont, fontSize: 13, fontWeight: "700", color: textColor }}>
                Line Height
              </Text>
              <View className="flex-row gap-2">
                {LINE_HEIGHT_OPTIONS.map((opt) => {
                  const active = typography.lineHeightMode === opt.id;
                  return (
                    <Pressable
                      key={opt.id}
                      onPress={() => updateTypography({ lineHeightMode: opt.id })}
                      style={{
                        flex: 1,
                        paddingVertical: 10,
                        borderRadius: 12,
                        backgroundColor: active ? colors.teal : chipBg,
                        borderWidth: 1,
                        borderColor: active ? colors.teal : borderColor,
                        alignItems: "center",
                      }}
                    >
                      <Text
                        style={{
                          fontFamily: sansFont,
                          fontSize: 13,
                          fontWeight: "700",
                          color: active ? colors.surface : textColor,
                        }}
                      >
                        {opt.label}
                      </Text>
                      <Text
                        style={{
                          fontFamily: sansFont,
                          fontSize: 11,
                          color: active ? "#DCE8E7" : mutedColor,
                        }}
                      >
                        {opt.sub}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Font family switcher */}
            <View style={{ gap: 8 }}>
              <Text style={{ fontFamily: sansFont, fontSize: 13, fontWeight: "700", color: textColor }}>Typeface</Text>
              <View className="flex-row gap-2">
                {FONT_OPTIONS.map((opt) => {
                  const active = typography.fontFamily === opt.id;
                  return (
                    <Pressable
                      key={opt.id}
                      onPress={() => updateTypography({ fontFamily: opt.id })}
                      style={{
                        flex: 1,
                        paddingVertical: 10,
                        borderRadius: 12,
                        backgroundColor: active ? colors.teal : chipBg,
                        borderWidth: 1,
                        borderColor: active ? colors.teal : borderColor,
                        alignItems: "center",
                      }}
                    >
                      <Text
                        style={{
                          fontFamily: sansFont,
                          fontSize: 13,
                          fontWeight: "700",
                          color: active ? colors.surface : textColor,
                        }}
                      >
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Focus Beam toggle */}
            <View
              className="flex-row items-center justify-between"
              style={{
                backgroundColor: chipBg,
                borderRadius: 14,
                paddingHorizontal: 14,
                paddingVertical: 12,
                borderWidth: 1,
                borderColor,
              }}
            >
              <View style={{ flex: 1, paddingRight: 12 }}>
                <Text style={{ fontFamily: sansFont, fontSize: 13, fontWeight: "700", color: textColor }}>
                  Focus Beam
                </Text>
                <Text style={{ fontFamily: sansFont, fontSize: 11, color: mutedColor }}>
                  Dim surrounding blocks to spotlight the active paragraph
                </Text>
              </View>
              <Switch
                value={typography.focusBeam}
                onValueChange={(focusBeam) => updateTypography({ focusBeam })}
                trackColor={{ false: "#C8C0B2", true: colors.teal }}
                thumbColor={colors.surface}
              />
            </View>

            {/* Column width (web / wide screens) */}
            {isWide && (
              <View style={{ gap: 8 }}>
                <Text style={{ fontFamily: sansFont, fontSize: 13, fontWeight: "700", color: textColor }}>
                  Column Width
                </Text>
                <View className="flex-row gap-2">
                  {COLUMN_WIDTH_OPTIONS.map((opt) => {
                    const active = columnWidth === opt.id;
                    return (
                      <Pressable
                        key={opt.id}
                        onPress={() => updateTypography({ columnWidth: opt.id })}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        style={{
                          flex: 1,
                          paddingVertical: 10,
                          borderRadius: 12,
                          backgroundColor: active ? colors.teal : chipBg,
                          borderWidth: 1,
                          borderColor: active ? colors.teal : borderColor,
                          alignItems: "center",
                        }}
                      >
                        <Text
                          style={{
                            fontFamily: sansFont,
                            fontSize: 13,
                            fontWeight: "700",
                            color: active ? colors.surface : textColor,
                          }}
                        >
                          {opt.label}
                        </Text>
                        <Text
                          style={{
                            fontFamily: sansFont,
                            fontSize: 11,
                            color: active ? "#DCE8E7" : mutedColor,
                          }}
                        >
                          {opt.sub}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            )}

            {/* Paper theme circular swatches matching Reading Preferences mockup */}
            <View style={{ gap: 10 }}>
              <Text style={{ fontFamily: sansFont, fontSize: 13, fontWeight: "700", color: textColor }}>
                Paper theme
              </Text>
              <View className="flex-row items-center justify-around gap-3">
                {THEME_OPTIONS.map((opt) => {
                  const active = typography.theme === opt.id;
                  return (
                    <Pressable
                      key={opt.id}
                      onPress={() => updateTypography({ theme: opt.id })}
                      accessibilityRole="button"
                      accessibilityLabel={opt.label}
                      style={{ alignItems: "center", gap: 6, flex: 1 }}
                    >
                      <View
                        style={{
                          width: 46,
                          height: 46,
                          borderRadius: 23,
                          backgroundColor: opt.bg,
                          borderWidth: active ? 2.5 : 1.5,
                          borderColor: active ? colors.forest : borderColor,
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        {active && (
                          <Text
                            style={{
                              fontFamily: sansFont,
                              fontSize: 18,
                              fontWeight: "700",
                              color: opt.id === "night" ? "#FFFDF8" : colors.forest,
                            }}
                          >
                            ✓
                          </Text>
                        )}
                      </View>
                      <Text
                        style={{
                          fontFamily: sansFont,
                          fontSize: 12,
                          fontWeight: active ? "700" : "500",
                          color: textColor,
                        }}
                      >
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
