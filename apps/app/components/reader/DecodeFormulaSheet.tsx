import { colors, fontFamilies, lineHeights } from "@akshara/tokens";
import { Modal, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { CloseIcon, SparkleIcon } from "@/components/Icons";
import { decodeFormulaSymbols } from "@/lib/formula";

interface DecodeFormulaSheetProps {
  visible: boolean;
  equation: string;
  surroundingContext: string;
  isNight: boolean;
  onClose: () => void;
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

const monoFont = Platform.select({
  ios: "Menlo",
  android: "monospace",
  default: '"JetBrains Mono", ui-monospace, SFMono-Regular, monospace',
});

export function DecodeFormulaSheet({
  visible,
  equation,
  surroundingContext,
  isNight,
  onClose,
}: DecodeFormulaSheetProps) {
  const symbols = decodeFormulaSymbols(equation, surroundingContext);
  const sheetBg = isNight ? colors.nightSurface : colors.surface;
  const cardBg = isNight ? colors.nightBg : colors.cardBg;
  const ink = isNight ? colors.nightInk : colors.ink;
  const muted = isNight ? "#A8A295" : colors.mutedInk;
  const border = isNight ? "#33312C" : "#DED5C5";

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable
        onPress={onClose}
        style={{
          flex: 1,
          backgroundColor: "rgba(26,25,22,0.48)",
          justifyContent: "flex-end",
          alignItems: "center",
        }}
      >
        <Pressable
          onPress={() => undefined}
          style={{
            width: "100%",
            maxWidth: 560,
            maxHeight: "82%",
            backgroundColor: sheetBg,
            borderTopLeftRadius: 24,
            borderTopRightRadius: 24,
            borderWidth: 1,
            borderColor: border,
            padding: 22,
            gap: 16,
          }}
        >
          <View className="flex-row items-center justify-between">
            <View className="flex-row items-center gap-2">
              <SparkleIcon size={16} color={colors.gold} />
              <Text
                style={{
                  fontFamily: sansFont,
                  fontSize: 16,
                  fontWeight: "700",
                  color: ink,
                }}
              >
                Decode Formula
              </Text>
            </View>
            <Pressable
              onPress={onClose}
              style={{
                width: 32,
                height: 32,
                borderRadius: 16,
                backgroundColor: cardBg,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <CloseIcon size={15} color={ink} />
            </Pressable>
          </View>

          <View
            style={{
              backgroundColor: cardBg,
              borderRadius: 14,
              padding: 16,
              borderWidth: 1,
              borderColor: border,
              alignItems: "center",
            }}
          >
            <Text style={{ fontFamily: monoFont, fontSize: 18, fontWeight: "700", color: ink }}>
              {equation}
            </Text>
          </View>

          <ScrollView contentContainerStyle={{ gap: 10 }}>
            <Text
              style={{
                fontFamily: sansFont,
                fontSize: 11,
                fontWeight: "700",
                letterSpacing: 0.9,
                color: muted,
              }}
            >
              SYMBOL-BY-SYMBOL BREAKDOWN
            </Text>

            {symbols.map((entry) => (
              <View
                key={entry.symbol}
                className="flex-row items-start gap-3"
                style={{
                  backgroundColor: cardBg,
                  borderRadius: 12,
                  padding: 12,
                  borderWidth: 1,
                  borderColor: border,
                }}
              >
                <View
                  style={{
                    minWidth: 42,
                    paddingHorizontal: 8,
                    paddingVertical: 6,
                    borderRadius: 8,
                    backgroundColor: colors.teal,
                    alignItems: "center",
                  }}
                >
                  <Text
                    style={{
                      fontFamily: monoFont,
                      fontSize: 14,
                      fontWeight: "700",
                      color: colors.surface,
                    }}
                  >
                    {entry.symbol}
                  </Text>
                </View>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text
                    style={{
                      fontFamily: serifFont,
                      fontSize: 15,
                      lineHeight: Math.round(15 * lineHeights.indic),
                      color: ink,
                    }}
                  >
                    {entry.meaning}
                  </Text>
                  <Text
                    style={{
                      fontFamily: sansFont,
                      fontSize: 10,
                      fontWeight: "700",
                      color: entry.source === "context" ? colors.terracotta : muted,
                      textTransform: "uppercase",
                      letterSpacing: 0.7,
                    }}
                  >
                    {entry.source === "context" ? "From surrounding context" : "Standard math glossary"}
                  </Text>
                </View>
              </View>
            ))}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
