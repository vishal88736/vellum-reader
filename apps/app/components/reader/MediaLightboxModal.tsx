import { AccountImage } from "@/components/AccountImage";
import { decodeFormulaSymbols } from "@/lib/formula";
import { useEffect, useRef, useState } from "react";
import type { ContentBlock } from "@akshara/schema";
import { colors, fontFamilies } from "@akshara/tokens";
import { useWindowDimensions, Image, Modal, Platform, Pressable, ScrollView, Text, View } from "react-native";
import Svg, { Circle, Line, Rect } from "react-native-svg";
import { CloseIcon, SparkleIcon } from "@/components/Icons";
import { absoluteApiUrl } from "@/lib/api";

interface MediaLightboxModalProps {
  block: ContentBlock | null;
  onClose: () => void;
  onDecodeEquation?: (block: ContentBlock) => void;
}

const sansFont = Platform.select({
  ios: fontFamilies.sans.native,
  android: fontFamilies.sans.android,
  default: fontFamilies.sans.web,
});

const monoFont = Platform.select({
  ios: "Menlo",
  android: "monospace",
  default: '"JetBrains Mono", ui-monospace, SFMono-Regular, monospace',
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
        .split(/(?<!\\)\|/)
        .map((cell) => cell.replace(/\\\|/g, "|").trim()),
    );
}

export function MediaTableGrid({
  markdown,
  isNight,
  compact = false,
  onPress,
}: {
  markdown: string;
  isNight: boolean;
  compact?: boolean;
  onPress?: () => void;
}) {
  const rows = parseMarkdownTable(markdown);
  const [viewport, setViewport] = useState(0);
  const [tableWidth, setTableWidth] = useState(0);
  const border = isNight ? "#3A3832" : "#D6CCBA";
  const headerBg = isNight ? "#2B2924" : colors.cardBg;
  const ink = isNight ? "#F2EFE9" : colors.ink;

  if (rows.length === 0) {
    return <Text style={{ fontFamily: sansFont, fontSize: compact ? 12 : 14, color: ink }}>{markdown}</Text>;
  }

  const grid = (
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
            backgroundColor: rIdx === 0 ? headerBg : isNight ? "#1A1A18" : colors.surface,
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
  );

  return (
    <View style={{gap: 6}}>
      {viewport > 0 && tableWidth > viewport + 1 && (
        <Text style={{color: ink, fontSize: 12}}>↔ Scroll sideways for more columns</Text>
      )}
      <ScrollView horizontal showsHorizontalScrollIndicator
        onLayout={e => setViewport(e.nativeEvent.layout.width)}
        onContentSizeChange={w => setTableWidth(w)}
        contentContainerStyle={{ flexGrow: 1 }}>
      {onPress ? (
        <Pressable onPress={onPress} style={{ flex: 1 }}>
          {grid}
        </Pressable>
      ) : (
        grid
      )}
      </ScrollView>
    </View>
  );
}

export function FigurePreviewArt({
  block,
  width = 320,
  height = 160,
}: {
  block: ContentBlock;
  width?: number;
  height?: number;
}) {
  if (block.figure_url) {
    return (
      <AccountImage
        path={absoluteApiUrl(block.figure_url)}
        style={{ width: "100%", maxWidth: width, height, borderRadius: 10, backgroundColor: colors.cardBg }}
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
      <Svg width="100%" height={Math.min(140, height - 16)} viewBox="0 0 260 120">
        <Rect
          x={10}
          y={14}
          width={240}
          height={92}
          rx={10}
          fill={colors.surface}
          stroke={colors.ink}
          strokeWidth={1.8}
        />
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

function MediaLightboxContent({
  block,
  onClose,
  onDecodeEquation,
}: {
  block: ContentBlock;
  onClose: () => void;
  onDecodeEquation?: (block: ContentBlock) => void;
}) {
  const { width } = useWindowDimensions();
  const equation = block.type === "equation";
  const symbols = equation ? decodeFormulaSymbols(block.text, "") : [];
  const side = equation && width >= 850;
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragStart = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);

  const handleClose = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    dragStart.current = null;
    onClose();
  };

  useEffect(() => {
    if (Platform.OS !== "web") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") handleClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const setZoomClamped = (next: number) => {
    const clamped = Math.max(1, Math.min(3, Math.round(next * 100) / 100));
    setZoom(clamped);
    if (clamped === 1) setPan({ x: 0, y: 0 });
  };

  const webPanProps =
    Platform.OS === "web"
      ? ({
          onWheel: (e: { preventDefault: () => void; deltaY: number }) => {
            e.preventDefault();
            setZoomClamped(zoom + (e.deltaY < 0 ? 0.25 : -0.25));
          },
          onMouseDown: (e: { clientX: number; clientY: number }) => {
            if (zoom <= 1) return;
            dragStart.current = { x: e.clientX, y: e.clientY, ox: pan.x, oy: pan.y };
          },
          onMouseMove: (e: { clientX: number; clientY: number }) => {
            if (!dragStart.current) return;
            setPan({
              x: dragStart.current.ox + (e.clientX - dragStart.current.x),
              y: dragStart.current.oy + (e.clientY - dragStart.current.y),
            });
          },
          onMouseUp: () => {
            dragStart.current = null;
          },
          onMouseLeave: () => {
            dragStart.current = null;
          },
        } as Record<string, unknown>)
      : {};

  const contentCard = (
    <View
      style={{
        transform:
          Platform.OS === "web" ? [{ translateX: pan.x }, { translateY: pan.y }, { scale: zoom }] : [{ scale: zoom }],
        backgroundColor: equation ? colors.surface : "#1A1A18",
        borderRadius: 16,
        padding: block.type === "equation" ? 22 : 16,
        maxWidth: block.type === "equation" ? 560 : 680,
        borderWidth: 1,
        borderColor: equation ? colors.borderSoft : "#3A3A34",
        gap: 12,
      }}
    >
      {block.type === "table" ? (
        <MediaTableGrid markdown={block.text} isNight />
      ) : block.type === "equation" ? (
        <View style={{ alignItems: "center", gap: 10 }}>
          <Text
            selectable
            style={{
              fontFamily: "serif",
              fontStyle: "italic",
              fontSize: 22,
              lineHeight: 28,
              fontWeight: "700",
              color: colors.ink,
              textAlign: "center",
            }}
          >
            {block.text}
          </Text>
          <Text style={{ fontFamily: sansFont, fontSize: 11.5, color: colors.mutedInk }}>
            Page {block.page_number} · {block.block_id}
          </Text>
        </View>
      ) : (
        <FigurePreviewArt block={block} width={480} height={240} />
      )}
      {block.type === "figure" && (
        <Text style={{ fontFamily: sansFont, fontSize: 13, color: "#F2EFE9" }}>{block.text}</Text>
      )}
    </View>
  );

  return (
    <Modal visible transparent={side} animationType="fade" onRequestClose={handleClose}>
      <View style={{ flex: 1, flexDirection: "row" }}>
        {side && (
          <Pressable
            accessibilityLabel="Return to page"
            onPress={handleClose}
            style={{ flex: 1, backgroundColor: "rgba(0,0,0,.05)" }}
          />
        )}
        <View
          style={{
            flex: side ? undefined : 1,
            width: side ? 420 : undefined,
            borderLeftWidth: side ? 1 : 0,
            borderColor: colors.borderSoft,
            backgroundColor: equation ? colors.parchment : "#111110",
            paddingTop: Platform.OS === "web" ? 20 : 48,
            paddingBottom: 24,
            paddingHorizontal: 16,
            gap: 14,
          }}
        >
          <View
            className="flex-row flex-wrap items-center justify-between gap-2"
            style={{
              borderBottomWidth: 1,
              borderBottomColor: equation ? colors.borderSoft : "#292925",
              paddingBottom: 12,
            }}
          >
            <View style={{ gap: 2 }}>
              <Text
                style={{
                  fontFamily: sansFont,
                  fontSize: 11,
                  fontWeight: "700",
                  color: equation ? colors.forest : colors.gold,
                  letterSpacing: 1,
                }}
              >
                {block.type.toUpperCase()} · {block.block_id}
              </Text>
              <Text
                numberOfLines={1}
                style={{
                  fontFamily: sansFont,
                  fontSize: 13,
                  fontWeight: "600",
                  color: equation ? colors.ink : "#F2EFE9",
                }}
              >
                Zoom {Math.round(zoom * 100)}%{Platform.OS === "web" && zoom > 1 ? " · Drag to pan" : ""}
              </Text>
            </View>
            <View className="flex-row flex-wrap items-center gap-1.5">
              {block.type === "equation" && onDecodeEquation && (
                <Pressable
                  onPress={() => onDecodeEquation(block)}
                  accessibilityRole="button"
                  accessibilityLabel="Decode formula symbols"
                  className="flex-row items-center gap-1"
                  style={{
                    paddingHorizontal: 10,
                    paddingVertical: 6,
                    borderRadius: 999,
                    backgroundColor: colors.forest,
                  }}
                >
                  <SparkleIcon size={12} color={colors.surface} />
                  <Text style={{ fontFamily: sansFont, fontSize: 11.5, fontWeight: "700", color: colors.surface }}>
                    Decode
                  </Text>
                </Pressable>
              )}
              {!equation &&
                [1, 1.5, 2, 3].map((level) => (
                  <Pressable
                    key={level}
                    onPress={() => setZoomClamped(level)}
                    accessibilityRole="button"
                    accessibilityLabel={`Zoom ${level}x`}
                    style={{
                      paddingHorizontal: 9,
                      paddingVertical: 6,
                      borderRadius: 999,
                      backgroundColor: Math.abs(zoom - level) < 0.05 ? colors.teal : "#242421",
                      borderWidth: 1,
                      borderColor: Math.abs(zoom - level) < 0.05 ? colors.teal : "#3F3D36",
                    }}
                  >
                    <Text style={{ fontFamily: sansFont, fontSize: 11.5, fontWeight: "700", color: "#F2EFE9" }}>
                      {level}×
                    </Text>
                  </Pressable>
                ))}
              <Pressable
                onPress={handleClose}
                accessibilityRole="button"
                accessibilityLabel="Close zoom view"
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
          </View>

          {Platform.OS === "web" ? (
            <View
              {...webPanProps}
              style={{
                flex: 1,
                overflow: "hidden",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              {contentCard}
            </View>
          ) : (
            <ScrollView
              style={{ flex: 1 }}
              maximumZoomScale={4}
              minimumZoomScale={1}
              contentContainerStyle={{ flexGrow: 1, alignItems: "center", justifyContent: "center" }}
            >
              <ScrollView horizontal contentContainerStyle={{ alignItems: "center", justifyContent: "center" }}>
                {contentCard}
              </ScrollView>
            </ScrollView>
          )}
          {equation && (
            <ScrollView style={{ maxHeight: "42%" }} contentContainerStyle={{ gap: 10 }}>
              <Text style={{ fontFamily: sansFont, color: colors.forest, fontWeight: "700", fontSize: 16 }}>
                Symbol definitions
              </Text>
              {symbols.map(({ symbol, meaning }) => (
                <View
                  key={symbol}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    borderBottomWidth: 1,
                    borderColor: colors.borderSoft,
                    paddingVertical: 10,
                  }}
                >
                  <Text
                    numberOfLines={1}
                    style={{
                      width: 64,
                      textAlign: "center",
                      fontSize: 19,
                      fontFamily: "serif",
                      fontStyle: "italic",
                      color: colors.ink,
                    }}
                  >
                    {symbol}
                  </Text>
                  <Text style={{ flex: 1, fontFamily: sansFont, fontSize: 14, lineHeight: 20, color: colors.ink }}>
                    {meaning}
                  </Text>
                </View>
              ))}
            </ScrollView>
          )}
          {equation && (
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 18 }}>
              {[-0.25, 0.25, 0].map((delta) => (
                <Pressable
                  key={delta}
                  accessibilityRole="button"
                  accessibilityLabel={delta === 0 ? "Reset zoom" : delta > 0 ? "Zoom in" : "Zoom out"}
                  onPress={() => setZoomClamped(delta === 0 ? 1 : zoom + delta)}
                  style={{
                    paddingHorizontal: 18,
                    paddingVertical: 9,
                    borderWidth: 1,
                    borderRadius: 18,
                    borderColor: colors.borderSoft,
                  }}
                >
                  <Text style={{ color: colors.forest, fontSize: 16 }}>
                    {delta === 0 ? "Reset" : delta > 0 ? "+" : "−"}
                  </Text>
                </Pressable>
              ))}
              <Text style={{ color: colors.ink }}>{Math.round(zoom * 100)}%</Text>
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

export function MediaLightboxModal({ block, onClose, onDecodeEquation }: MediaLightboxModalProps) {
  if (!block) return null;
  return (
    <MediaLightboxContent key={block.block_id} block={block} onClose={onClose} onDecodeEquation={onDecodeEquation} />
  );
}
