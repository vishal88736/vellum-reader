import { useState } from "react";
import type { ContentBlock } from "@akshara/schema";
import { colors, fontFamilies } from "@akshara/tokens";
import { Image, Modal, Platform, Pressable, ScrollView, Text, View } from "react-native";
import Svg, { Circle, Line, Rect } from "react-native-svg";
import { CloseIcon } from "@/components/Icons";
import { absoluteApiUrl } from "@/lib/api";

interface MediaLightboxModalProps {
  block: ContentBlock | null;
  onClose: () => void;
}

const sansFont = Platform.select({
  ios: fontFamilies.sans.native,
  android: fontFamilies.sans.android,
  default: fontFamilies.sans.web,
});

function parseMarkdownTable(md: string): string[][] {
  return md
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.startsWith("|"))
    .filter((line) => !/^\|[\s:\-|]+\|$/.test(line))
    .map((line) =>
      line
        .slice(1, -1)
        .split("|")
        .map((cell) => cell.trim()),
    );
}

export function MediaTableGrid({ markdown, isNight, compact = false }: { markdown: string; isNight: boolean; compact?: boolean }) {
  const rows = parseMarkdownTable(markdown);
  const border = isNight ? "#3A3832" : "#D6CCBA";
  const headerBg = isNight ? "#2B2924" : colors.cardBg;
  const ink = isNight ? colors.nightInk : colors.ink;

  if (rows.length === 0) {
    return (
      <Text style={{ fontFamily: sansFont, fontSize: compact ? 12 : 14, color: ink }}>
        {markdown}
      </Text>
    );
  }

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ flexGrow: 1 }}
    >
      <View
        style={{
          flex: 1,
          borderWidth: 1,
          borderColor: border,
          borderRadius: 10,
          overflow: "hidden",
        }}
      >
        {rows.map((cells, rIdx) => (
          <View
            key={rIdx}
            className="flex-row"
            style={{
              backgroundColor: rIdx === 0 ? headerBg : isNight ? colors.nightSurface : colors.surface,
              borderTopWidth: rIdx === 0 ? 0 : 1,
              borderColor: border,
            }}
          >
            {cells.map((cell, cIdx) => (
              <View
                key={cIdx}
                style={{
                  flex: 1,
                  minWidth: compact ? 92 : 136,
                  paddingHorizontal: compact ? 6 : 14,
                  paddingVertical: compact ? 8 : 11,
                  borderLeftWidth: cIdx === 0 ? 0 : 1,
                  borderColor: border,
                }}
              >
                <Text
                  style={{
                    fontFamily: sansFont,
                    fontSize: compact ? 10.5 : 14,
                    fontWeight: rIdx === 0 ? "700" : "400",
                    color: ink,
                  }}
                >
                  {cell}
                </Text>
              </View>
            ))}
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

export function FigurePreviewArt({ block, width = 320, height = 160 }: { block: ContentBlock; width?: number; height?: number }) {
  if (block.figure_url) {
    return (
      <Image
        source={{ uri: absoluteApiUrl(block.figure_url) }}
        style={{ width, height, borderRadius: 10, backgroundColor: colors.cardBg }}
        resizeMode="contain"
      />
    );
  }

  return (
    <View
      style={{
        width: "100%",
        height,
        borderRadius: 10,
        backgroundColor: colors.cardBg,
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
      }}
    >
      <Svg width={260} height={Math.min(130, height - 16)} viewBox="0 0 260 120">
        <Rect x={10} y={14} width={240} height={92} rx={10} fill={colors.surface} stroke={colors.ink} strokeWidth={1.8} />
        <Rect x={28} y={32} width={88} height={14} rx={4} fill="#E4DDD0" />
        <Rect x={28} y={54} width={88} height={32} rx={6} fill={colors.teal} opacity={0.9} />
        <Rect x={132} y={32} width={96} height={10} rx={4} fill="#E4DDD0" />
        <Rect x={132} y={50} width={72} height={10} rx={4} fill="#E4DDD0" />
        <Rect x={132} y={70} width={86} height={10} rx={4} fill="#E4DDD0" />
        <Circle cx={44} cy={70} r={6} fill={colors.gold} />
        <Line x1={58} y1={70} x2={104} y2={70} stroke={colors.surface} strokeWidth={3} strokeLinecap="round" />
      </Svg>
    </View>
  );
}

export function MediaLightboxModal({ block, onClose }: MediaLightboxModalProps) {
  const [zoom, setZoom] = useState(1);

  if (!block) return null;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View
        style={{
          flex: 1,
          backgroundColor: "rgba(22,22,20,0.94)",
          paddingTop: 48,
          paddingBottom: 28,
          paddingHorizontal: 18,
          gap: 16,
        }}
      >
        <View className="flex-row items-center justify-between">
          <View>
            <Text style={{ fontFamily: sansFont, fontSize: 11, fontWeight: "700", color: colors.gold, letterSpacing: 1 }}>
              {block.type.toUpperCase()} · {block.block_id}
            </Text>
            <Text numberOfLines={1} style={{ fontFamily: sansFont, fontSize: 14, fontWeight: "600", color: colors.nightInk }}>
              Zoom: {zoom.toFixed(1)}×
            </Text>
          </View>
          <View className="flex-row items-center gap-2">
            {[1, 1.5, 2].map((level) => (
              <Pressable
                key={level}
                onPress={() => setZoom(level)}
                style={{
                  paddingHorizontal: 10,
                  paddingVertical: 6,
                  borderRadius: 999,
                  backgroundColor: zoom === level ? colors.teal : colors.nightSurface,
                  borderWidth: 1,
                  borderColor: zoom === level ? colors.teal : "#3F3D36",
                }}
              >
                <Text style={{ fontFamily: sansFont, fontSize: 12, fontWeight: "700", color: colors.nightInk }}>
                  {level}×
                </Text>
              </Pressable>
            ))}
            <Pressable
              onPress={onClose}
              style={{
                width: 34,
                height: 34,
                borderRadius: 17,
                backgroundColor: colors.nightSurface,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <CloseIcon size={16} color={colors.nightInk} />
            </Pressable>
          </View>
        </View>

        <ScrollView
          style={{ flex: 1 }}
          maximumZoomScale={3}
          minimumZoomScale={1}
          contentContainerStyle={{ flexGrow: 1, alignItems: "center", justifyContent: "center" }}
        >
          <ScrollView horizontal contentContainerStyle={{ alignItems: "center", justifyContent: "center" }}>
            <View
              style={{
                transform: [{ scale: zoom }],
                backgroundColor: colors.nightSurface,
                borderRadius: 16,
                padding: 18,
                maxWidth: 680,
                borderWidth: 1,
                borderColor: "#3F3D36",
                gap: 12,
              }}
            >
              {block.type === "table" ? (
                <MediaTableGrid markdown={block.text} isNight />
              ) : (
                <FigurePreviewArt block={block} width={480} height={240} />
              )}
              {block.type === "figure" && (
                <Text style={{ fontFamily: sansFont, fontSize: 13, color: colors.nightInk }}>
                  {block.text}
                </Text>
              )}
            </View>
          </ScrollView>
        </ScrollView>
      </View>
    </Modal>
  );
}
