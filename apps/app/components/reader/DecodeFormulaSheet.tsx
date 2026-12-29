import { useEffect, useState } from "react";
import { AkshuMascot } from "@akshara/akshu";
import type { FormulaSymbol } from "@akshara/schema";
import { colors, fontFamilies, lineHeights } from "@akshara/tokens";
import { ActivityIndicator, Modal, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { FallbackChip } from "@/components/FallbackChip";
import { CloseIcon, SparkleIcon } from "@/components/Icons";
import { decodeFormulaBlock } from "@/lib/api";
import { decodeFormulaSymbols } from "@/lib/formula";
import { useIsOffline } from "@/services/offlineCache";

interface DecodeFormulaSheetProps {
  visible: boolean;
  documentId: string;
  blockId: string;
  equation: string;
  surroundingContext: string;
  isNight: boolean;
  onClose: () => void;
  onFallbackChange?: (used: boolean) => void;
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
  documentId,
  blockId,
  equation,
  surroundingContext,
  isNight,
  onClose,
  onFallbackChange,
}: DecodeFormulaSheetProps) {
  const isOffline = useIsOffline();
  const [loading, setLoading] = useState(false);
  const [summary, setSummary] = useState<string | null>(null);
  const [symbols, setSymbols] = useState<FormulaSymbol[]>([]);
  const [provider, setProvider] = useState<string>("offline-glossary");
  const [fallbackUsed, setFallbackUsed] = useState(false);

  useEffect(() => {
    if (!visible || !equation) return;
    let alive = true;

    const localFallback = (markFallback: boolean) => {
      const local = decodeFormulaSymbols(equation, surroundingContext);
      if (!alive) return;
      setSummary(null);
      setSymbols(local);
      setProvider("offline-glossary");
      setFallbackUsed(markFallback);
      onFallbackChange?.(markFallback);
      setLoading(false);
    };

    if (isOffline || !blockId) {
      localFallback(false);
      return;
    }

    setLoading(true);
    decodeFormulaBlock(documentId, blockId)
      .then((res) => {
        if (!alive) return;
        const used = Boolean(res.fallback_used);
        setSummary(res.summary);
        setSymbols(res.symbols);
        setProvider(res.provider);
        setFallbackUsed(used);
        onFallbackChange?.(used);
        setLoading(false);
      })
      .catch((err) => {
        if (!alive) return;
        if (err instanceof Error && err.message === "Incomplete formula") {
          setSummary("This formula appears incomplete. Check the original PDF page.");
          setSymbols([]);
          setLoading(false);
          return;
        }
        localFallback(true);
      });

    return () => {
      alive = false;
    };
  }, [blockId, documentId, equation, isOffline, onFallbackChange, surroundingContext, visible]);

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
          <View className="flex-row items-center justify-between gap-2">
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
              {fallbackUsed && <FallbackChip isNight={isNight} />}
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

          {loading ? (
            <View style={{ paddingVertical: 28, alignItems: "center", gap: 10 }}>
              <AkshuMascot state="thinking" size={64} animated />
              <ActivityIndicator size="small" color={colors.teal} />
              <Text style={{ fontFamily: sansFont, fontSize: 12, color: muted }}>
                Decoding symbols from surrounding context…
              </Text>
            </View>
          ) : (
            <ScrollView contentContainerStyle={{ gap: 10 }}>
              {summary && (
                <View
                  style={{
                    backgroundColor: isNight ? "#242829" : "#EEF3F1",
                    borderRadius: 12,
                    padding: 12,
                    borderLeftWidth: 3,
                    borderLeftColor: colors.teal,
                    gap: 4,
                  }}
                >
                  <Text
                    style={{
                      fontFamily: serifFont,
                      fontSize: 14.5,
                      lineHeight: Math.round(14.5 * lineHeights.indic),
                      color: ink,
                    }}
                  >
                    {summary}
                  </Text>
                  <Text style={{ fontFamily: sansFont, fontSize: 10, fontWeight: "600", color: muted }}>
                    Decoded via {provider}
                  </Text>
                </View>
              )}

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
                        color: entry.source === "llm" ? colors.teal : entry.source === "context" ? colors.terracotta : muted,
                        textTransform: "uppercase",
                        letterSpacing: 0.7,
                      }}
                    >
                      {entry.source === "llm"
                        ? "Grounded AI explanation"
                        : entry.source === "context"
                          ? "From surrounding context"
                          : "Standard math glossary"}
                    </Text>
                  </View>
                </View>
              ))}
            </ScrollView>
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
}
