import Slider from "@react-native-community/slider";
import { colors, fontFamilies } from "@akshara/tokens";
import { Modal, Platform, Pressable, Switch, Text, View } from "react-native";
import { CloseIcon } from "@/components/Icons";
import {
  useAksharaStore,
  type LineHeightMode,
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
  { id: "cozy", label: "Cozy", sub: "1.5×" },
  { id: "indic", label: "Indic", sub: "1.75×" },
  { id: "airy", label: "Airy", sub: "1.95×" },
];

const FONT_OPTIONS: Array<{ id: ReaderFontFamily; label: string }> = [
  { id: "serif", label: "Serif" },
  { id: "sans", label: "Sans" },
  { id: "indic", label: "Indic" },
];

const THEME_OPTIONS: Array<{ id: ReaderTheme; label: string; bg: string; ink: string }> = [
  { id: "parchment", label: "Parchment", bg: colors.parchment, ink: colors.ink },
  { id: "light", label: "Pure Light", bg: colors.surface, ink: colors.ink },
  { id: "night", label: "Ink Night", bg: colors.nightBg, ink: colors.nightInk },
];

export function TypographySheet({ visible, onClose }: TypographySheetProps) {
  const typography = useAksharaStore((s) => s.typography);
  const updateTypography = useAksharaStore((s) => s.updateTypography);

  const isNight = typography.theme === "night";
  const sheetBg = isNight ? colors.nightSurface : colors.surface;
  const textColor = isNight ? colors.nightInk : colors.ink;
  const mutedColor = isNight ? "#A8A295" : colors.mutedInk;
  const borderColor = isNight ? "#33312C" : "#DED5C5";
  const chipBg = isNight ? colors.nightBg : colors.cardBg;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable
        onPress={onClose}
        style={{
          flex: 1,
          backgroundColor: "rgba(26,25,22,0.45)",
          justifyContent: "flex-end",
          alignItems: "center",
        }}
      >
        <Pressable
          onPress={() => undefined}
          style={{
            width: "100%",
            maxWidth: 540,
            backgroundColor: sheetBg,
            borderTopLeftRadius: 24,
            borderTopRightRadius: 24,
            borderWidth: 1,
            borderColor,
            padding: 22,
            gap: 20,
          }}
        >
          <View className="flex-row items-center justify-between">
            <View>
              <Text
                style={{
                  fontFamily: sansFont,
                  fontSize: 11,
                  fontWeight: "700",
                  letterSpacing: 1,
                  color: colors.terracotta,
                }}
              >
                AA · READING SURFACE
              </Text>
              <Text
                style={{
                  fontFamily: sansFont,
                  fontSize: 18,
                  fontWeight: "700",
                  color: textColor,
                }}
              >
                Typography & Theme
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

          {/* Font size slider 15px..26px */}
          <View style={{ gap: 6 }}>
            <View className="flex-row items-center justify-between">
              <Text style={{ fontFamily: sansFont, fontSize: 13, fontWeight: "700", color: textColor }}>
                Font Size
              </Text>
              <Text style={{ fontFamily: sansFont, fontSize: 13, fontWeight: "700", color: colors.teal }}>
                {Math.round(typography.fontSize)}px
              </Text>
            </View>
            <View className="flex-row items-center gap-3">
              <Text style={{ fontFamily: sansFont, fontSize: 12, color: mutedColor }}>15</Text>
              <Slider
                minimumValue={15}
                maximumValue={26}
                step={1}
                value={typography.fontSize}
                onValueChange={(value) => updateTypography({ fontSize: value })}
                minimumTrackTintColor={colors.teal}
                maximumTrackTintColor={isNight ? "#4A473E" : "#CFC6B5"}
                thumbTintColor={colors.terracotta}
                style={{ flex: 1, height: 34 }}
              />
              <Text style={{ fontFamily: sansFont, fontSize: 14, fontWeight: "700", color: mutedColor }}>26</Text>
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
            <Text style={{ fontFamily: sansFont, fontSize: 13, fontWeight: "700", color: textColor }}>
              Typeface
            </Text>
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

          {/* Theme switcher */}
          <View style={{ gap: 8 }}>
            <Text style={{ fontFamily: sansFont, fontSize: 13, fontWeight: "700", color: textColor }}>
              Theme
            </Text>
            <View className="flex-row gap-2">
              {THEME_OPTIONS.map((opt) => {
                const active = typography.theme === opt.id;
                return (
                  <Pressable
                    key={opt.id}
                    onPress={() => updateTypography({ theme: opt.id })}
                    style={{
                      flex: 1,
                      paddingVertical: 12,
                      borderRadius: 12,
                      backgroundColor: opt.bg,
                      borderWidth: active ? 2.5 : 1,
                      borderColor: active ? colors.terracotta : borderColor,
                      alignItems: "center",
                      gap: 2,
                    }}
                  >
                    <Text
                      style={{
                        fontFamily: sansFont,
                        fontSize: 13,
                        fontWeight: "700",
                        color: opt.ink,
                      }}
                    >
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
