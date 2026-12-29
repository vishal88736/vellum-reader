import { createElement, useEffect, useState } from "react";
import type { SimulateBlockResponse } from "@akshara/schema";
import { colors, fontFamilies } from "@akshara/tokens";
import { ActivityIndicator, Modal, Platform, Pressable, Text, View } from "react-native";
import { FallbackChip } from "@/components/FallbackChip";
import { CloseIcon, ExpandIcon, SparkleIcon } from "@/components/Icons";
import { TranslateLanguagePicker } from "@/components/reader/LanguagePicker";
import { simulateBlockDiagram } from "@/lib/api";
import { normalizeTranslateCode } from "@/lib/languages";
import { useAksharaStore } from "@/lib/store";

interface SimulationCardProps {
  documentId: string;
  blockId: string;
  isNight: boolean;
  onClose: () => void;
  onBeforeExpand?: () => void;
}

const sansFont = Platform.select({
  ios: fontFamilies.sans.native,
  android: fontFamilies.sans.android,
  default: fontFamilies.sans.web,
});

function SandboxedSimulationFrame({
  html,
  title,
  height,
}: {
  html: string;
  title: string;
  height: number;
}) {
  if (Platform.OS === "web") {
    return createElement("iframe", {
      title,
      srcDoc: html,
      sandbox: "allow-scripts",
      referrerPolicy: "no-referrer",
      width: "100%",
      height: String(height),
      style: {
        width: "100%",
        minWidth: "100%",
        height: `${height}px`,
        border: "none",
        borderRadius: "12px",
        backgroundColor: "#FAF6EE",
        display: "block",
        flexShrink: 0,
      },
    });
  }

  return (
    <View
      style={{
        height: 160,
        borderRadius: 12,
        backgroundColor: colors.parchment,
        borderWidth: 1,
        borderColor: "#DDD4C3",
        padding: 16,
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
      }}
    >
      <Text style={{ fontFamily: sansFont, fontSize: 13, fontWeight: "700", color: colors.ink }}>
        Interactive diagram ready
      </Text>
      <Text style={{ fontFamily: sansFont, fontSize: 12, color: colors.mutedInk, textAlign: "center" }}>
        Open Akshara in a web browser to interact with the sandboxed simulation (native WebView not bundled yet).
      </Text>
    </View>
  );
}

export function SimulationCard({
  documentId,
  blockId,
  isNight,
  onClose,
  onBeforeExpand,
}: SimulationCardProps) {
  const globalTargetLang = useAksharaStore((s) => s.targetLanguage);
  const [simLang, setSimLang] = useState(() => normalizeTranslateCode(globalTargetLang));
  const [sim, setSim] = useState<SimulateBlockResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [retryTick, setRetryTick] = useState(0);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(null);
    simulateBlockDiagram(documentId, blockId, simLang)
      .then((res) => {
        if (!alive) return;
        setSim(res);
      })
      .catch((err) => {
        if (!alive) return;
        setError(err instanceof Error && err.message ? err.message : "Could not generate simulation.");
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [blockId, documentId, retryTick, simLang]);

  const bg = isNight ? colors.nightSurface : colors.surface;
  const mutedBg = isNight ? colors.nightBg : colors.cardBg;
  const ink = isNight ? colors.nightInk : colors.ink;
  const muted = isNight ? "#A8A295" : colors.mutedInk;
  const border = isNight ? "#3A3832" : "#DDD4C3";
  const isFallback = Boolean(sim && (sim.fallback_used || sim.provider === "offline-fallback"));

  return (
    <View
      style={{
        width: "100%",
        backgroundColor: bg,
        borderRadius: 16,
        borderWidth: 1.5,
        borderColor: isNight ? colors.gold : colors.forest,
        padding: 12,
        gap: 10,
      }}
    >
      <View className="flex-row flex-wrap items-center justify-between gap-2">
        <View className="flex-row items-center gap-1.5">
          <SparkleIcon size={13} color={isNight ? colors.gold : colors.forest} />
          <Text style={{ fontFamily: sansFont, fontSize: 11, fontWeight: "700", color: isNight ? colors.gold : colors.forest, letterSpacing: 0.7 }}>
            INTERACTIVE SIMULATION · {blockId}
          </Text>
          {sim && (
            <View style={{ paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999, backgroundColor: mutedBg }}>
              <Text style={{ fontFamily: sansFont, fontSize: 9.5, fontWeight: "700", color: muted }}>
                {sim.cached ? "Cached" : `${sim.latency_ms}ms`}
              </Text>
            </View>
          )}
          {isFallback && <FallbackChip label="Fallback" isNight={isNight} />}
        </View>

        <View className="flex-row items-center gap-1.5">
          {sim && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Expand simulation ${blockId}`}
              onPress={() => {
                onBeforeExpand?.();
                setExpanded(true);
              }}
              className="flex-row items-center gap-1"
              style={{
                paddingHorizontal: 9,
                paddingVertical: 4,
                borderRadius: 999,
                backgroundColor: colors.forest,
              }}
            >
              <ExpandIcon size={11} color="#FFFDF8" />
              <Text style={{ fontFamily: sansFont, fontSize: 11, fontWeight: "700", color: "#FFFDF8" }}>
                Expand
              </Text>
            </Pressable>
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Close simulation ${blockId}`}
            onPress={onClose}
            style={{
              width: 26,
              height: 26,
              borderRadius: 13,
              backgroundColor: mutedBg,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <CloseIcon size={13} color={ink} />
          </Pressable>
        </View>
      </View>

      <TranslateLanguagePicker
        value={simLang}
        onChange={(code) => setSimLang(normalizeTranslateCode(code))}
        isNight={isNight}
        disabled={loading}
      />

      {loading ? (
        <View
          style={{
            height: 200,
            borderRadius: 12,
            backgroundColor: mutedBg,
            alignItems: "center",
            justifyContent: "center",
            gap: 10,
          }}
        >
          <ActivityIndicator size="small" color={colors.forest} />
          <Text style={{ fontFamily: sansFont, fontSize: 12, color: muted }}>
            Building interactive diagram ({simLang.toUpperCase()})…
          </Text>
        </View>
      ) : error ? (
        <View
          style={{
            borderRadius: 12,
            backgroundColor: mutedBg,
            borderWidth: 1,
            borderColor: colors.terracotta,
            padding: 12,
            gap: 8,
          }}
        >
          <Text accessibilityRole="alert" style={{ fontFamily: sansFont, fontSize: 12.5, color: colors.terracotta }}>
            {error}
          </Text>
          <Pressable
            onPress={() => setRetryTick((t) => t + 1)}
            style={{
              alignSelf: "flex-start",
              paddingHorizontal: 12,
              paddingVertical: 5,
              borderRadius: 999,
              backgroundColor: colors.terracotta,
            }}
          >
            <Text style={{ fontFamily: sansFont, fontSize: 11.5, fontWeight: "700", color: colors.surface }}>
              Retry
            </Text>
          </Pressable>
        </View>
      ) : sim ? (
        <View style={{ width: "100%", borderRadius: 12, overflow: "hidden", borderWidth: 1, borderColor: border }}>
          <SandboxedSimulationFrame html={sim.html} title={sim.title} height={410} />
        </View>
      ) : null}

      {sim?.note && (
        <Text style={{ fontFamily: sansFont, fontSize: 10.5, color: muted }}>
          {sim.note}
        </Text>
      )}

      {/* Full-screen Expand Modal (restores exact ReflowView scroll position on close) */}
      <Modal
        visible={expanded && sim !== null}
        transparent={false}
        animationType="none"
        onRequestClose={() => setExpanded(false)}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: "#111110",
            paddingTop: Platform.OS === "web" ? 16 : 48,
            paddingBottom: 18,
            paddingHorizontal: 14,
            gap: 12,
          }}
        >
          <View
            className="flex-row flex-wrap items-center justify-between gap-2"
            style={{ borderBottomWidth: 1, borderBottomColor: "#292925", paddingBottom: 10 }}
          >
            <View style={{ gap: 2 }}>
              <Text style={{ fontFamily: sansFont, fontSize: 10.5, fontWeight: "700", color: colors.gold, letterSpacing: 1 }}>
                SIMULATION · {blockId} · {sim?.bcp47}
              </Text>
              <Text style={{ fontFamily: sansFont, fontSize: 13, fontWeight: "600", color: "#F2EFE9" }}>
                Interactive Diagram ({sim?.provider})
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Close expanded simulation ${blockId}`}
              onPress={() => setExpanded(false)}
              style={{
                width: 34,
                height: 34,
                borderRadius: 17,
                backgroundColor: "#242421",
                borderWidth: 1,
                borderColor: "#3F3D36",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <CloseIcon size={16} color="#F2EFE9" />
            </Pressable>
          </View>

          <TranslateLanguagePicker
            value={simLang}
            onChange={(code) => setSimLang(normalizeTranslateCode(code))}
            isNight
            disabled={loading}
          />

          <View style={{ flex: 1, borderRadius: 14, overflow: "hidden", borderWidth: 1, borderColor: "#3A3A34", backgroundColor: "#FAF6EE" }}>
            {sim && !loading ? (
              <SandboxedSimulationFrame html={sim.html} title={`${sim.title} Expanded`} height={560} />
            ) : (
              <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 10, backgroundColor: "#1A1A18" }}>
                <ActivityIndicator size="small" color={colors.gold} />
                <Text style={{ fontFamily: sansFont, fontSize: 12, color: "#D3CEC2" }}>
                  Updating simulation ({simLang.toUpperCase()})…
                </Text>
              </View>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}
