import { AccountImage } from "@/components/AccountImage";
import { useEffect, useState } from "react";
import type { ContentBlock, PagePreviewResponse } from "@akshara/schema";
import { colors, fontFamilies } from "@akshara/tokens";
import { ActivityIndicator, Image, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { CloseIcon } from "@/components/Icons";
import { absoluteApiUrl, fetchPagePreview } from "@/lib/api";

interface OriginalPagePeekProps {
  documentId: string;
  pageNumber: number;
  activeBlock: ContentBlock | null;
  onSelectBlock?: (blockId: string) => void;
  onClose?: () => void;
  isNight?: boolean;
}

const sansFont = Platform.select({
  ios: fontFamilies.sans.native,
  android: fontFamilies.sans.android,
  default: fontFamilies.sans.web,
});

export function OriginalPagePeek({
  documentId,
  pageNumber,
  activeBlock,
  onSelectBlock,
  onClose,
  isNight = false,
}: OriginalPagePeekProps) {
  const [preview, setPreview] = useState<PagePreviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(null);
    fetchPagePreview(documentId, pageNumber)
      .then((res) => {
        if (alive) setPreview(res);
      })
      .catch((err) => {
        if (alive) setError(err instanceof Error ? err.message : "Could not load page preview.");
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [documentId, pageNumber]);

  const bg = isNight ? colors.nightSurface : colors.cardBg;
  const textColor = isNight ? colors.nightInk : colors.ink;
  const muted = isNight ? "#A8A295" : colors.mutedInk;
  const border = isNight ? "#33312C" : "#DED5C5";
  const aspectRatio = preview ? preview.width / preview.height : 612 / 792;

  return (
    <View style={{ flex: 1, backgroundColor: bg }}>
      <View
        className="flex-row items-center justify-between"
        style={{
          paddingHorizontal: 16,
          paddingVertical: 12,
          borderBottomWidth: 1,
          borderColor: border,
        }}
      >
        <View>
          <Text
            style={{
              fontFamily: sansFont,
              fontSize: 10,
              fontWeight: "700",
              letterSpacing: 1,
              color: colors.terracotta,
            }}
          >
            PEEK ORIGINAL PAGE
          </Text>
          <Text style={{ fontFamily: sansFont, fontSize: 14, fontWeight: "700", color: textColor }}>
            Page {pageNumber} · {activeBlock?.block_id ?? "—"}
          </Text>
        </View>
        {onClose && (
          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Close original page peek"
            style={{
              width: 30,
              height: 30,
              borderRadius: 15,
              backgroundColor: isNight ? colors.nightBg : colors.surface,
              alignItems: "center",
              justifyContent: "center",
              borderWidth: 1,
              borderColor: border,
            }}
          >
            <CloseIcon size={14} color={textColor} />
          </Pressable>
        )}
      </View>

      <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
        {loading ? (
          <View style={{ paddingVertical: 48, alignItems: "center", gap: 10 }}>
            <ActivityIndicator color={colors.teal} />
            <Text style={{ fontFamily: sansFont, fontSize: 12, color: muted }}>
              Rendering page {pageNumber} preview…
            </Text>
          </View>
        ) : error ? (
          <View
            style={{
              padding: 16,
              borderRadius: 14,
              backgroundColor: isNight ? colors.nightBg : colors.surface,
              borderWidth: 1,
              borderColor: border,
            }}
          >
            <Text style={{ fontFamily: sansFont, fontSize: 13, color: colors.terracotta }}>
              {error}
            </Text>
          </View>
        ) : (
          <View
            style={{
              width: "100%",
              aspectRatio,
              backgroundColor: colors.surface,
              borderRadius: 12,
              overflow: "hidden",
              borderWidth: 1.5,
              borderColor: colors.ink,
              position: "relative",
            }}
          >
            {preview?.image_url ? (
              <AccountImage
                path={absoluteApiUrl(preview.image_url)}
                style={{ width: "100%", height: "100%" }}
                resizeMode="stretch"
              />
            ) : (
              /* Geometric source-page blueprint for curated sample docs */
              <View style={{ flex: 1, backgroundColor: "#FFFDF9", padding: 12 }}>
                <View style={{ position: "absolute", left: "50%", top: 12, bottom: 12, width: 1, backgroundColor: "#EFE8DA" }} />
                <Text
                  style={{
                    position: "absolute",
                    bottom: 6,
                    right: 10,
                    fontFamily: sansFont,
                    fontSize: 9,
                    color: "#B4AB9B",
                  }}
                >
                  Source layout · p.{pageNumber}
                </Text>
              </View>
            )}

            {/* Normalized 0..1 bbox overlays with #E8B655 gold highlight on active block */}
            {preview?.blocks.map((blk) => {
              const [x0, y0, x1, y1] = blk.bbox;
              const isActive = activeBlock?.block_id === blk.block_id;
              return (
                <Pressable
                  key={blk.block_id}
                  onPress={() => onSelectBlock?.(blk.block_id)}
                  style={{
                    position: "absolute",
                    left: `${x0 * 100}%`,
                    top: `${y0 * 100}%`,
                    width: `${Math.max(2, (x1 - x0) * 100)}%`,
                    height: `${Math.max(2, (y1 - y0) * 100)}%`,
                    borderWidth: isActive ? 2.5 : 1,
                    borderColor: isActive ? colors.gold : "rgba(29,77,79,0.28)",
                    backgroundColor: isActive
                      ? "rgba(232,182,85,0.28)"
                      : "rgba(29,77,79,0.05)",
                    borderRadius: 4,
                    padding: 2,
                    overflow: "hidden",
                  }}
                >
                  {!preview.image_url && (
                    <Text
                      numberOfLines={3}
                      style={{
                        fontFamily: sansFont,
                        fontSize: 7,
                        lineHeight: 9,
                        color: isActive ? colors.ink : "#6B665E",
                        fontWeight: isActive ? "700" : "400",
                      }}
                    >
                      {blk.text_preview}
                    </Text>
                  )}
                </Pressable>
              );
            })}
          </View>
        )}

        <View className="flex-row items-center gap-2">
          <View
            style={{
              width: 14,
              height: 14,
              borderRadius: 3,
              backgroundColor: "rgba(232,182,85,0.35)",
              borderWidth: 2,
              borderColor: colors.gold,
            }}
          />
          <Text style={{ fontFamily: sansFont, fontSize: 11, color: muted }}>
            Gold box marks active block bbox on original page (tap any box to jump).
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}
