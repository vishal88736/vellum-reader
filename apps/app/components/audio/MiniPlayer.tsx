import { AkshuMascot } from "@akshara/akshu";
import { formatTimeMs } from "@akshara/audio";
import { colors, fontFamilies } from "@akshara/tokens";
import { useRouter } from "expo-router";
import { Platform, Pressable, Text, useWindowDimensions, View, type ViewStyle } from "react-native";
import { PauseIcon, PlayIcon } from "@/components/Icons";
import { useAksharaStore } from "@/lib/store";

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

const PILL_SHADOW = Platform.select<ViewStyle>({
  web: {
    boxShadow: "0 8px 24px rgba(26,25,22,0.09)",
    backdropFilter: "blur(16px)",
    WebkitBackdropFilter: "blur(16px)",
  } as ViewStyle,
  default: {
    shadowColor: "#1A1916",
    shadowOpacity: 0.08,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
});

export function MiniPlayer() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isWide = width >= 768;
  const miniPlayer = useAksharaStore((s) => s.miniPlayer);

  if (!miniPlayer || !miniPlayer.documentId) return null;

  const pct =
    miniPlayer.durationMs > 0
      ? Math.max(0, Math.min(100, (miniPlayer.positionMs / miniPlayer.durationMs) * 100))
      : 0;

  return (
    <View
      style={[
        {
          backgroundColor: "rgba(255, 253, 249, 0.88)",
          borderRadius: 999,
          marginHorizontal: isWide ? 24 : 16,
          marginBottom: isWide ? 14 : 8,
          borderWidth: 1,
          borderColor: "rgba(26, 25, 22, 0.08)",
          overflow: "hidden",
        },
        PILL_SHADOW,
      ]}
    >
      <View
        className="flex-row items-center justify-between gap-2"
        style={{ paddingLeft: 10, paddingRight: 8, paddingVertical: 7 }}
      >
        <Pressable
          onPress={() => router.push(`/doc/${miniPlayer.documentId}?mode=listen`)}
          className="flex-row items-center gap-2.5"
          style={{ flex: 1, minWidth: 0 }}
        >
          <AkshuMascot
            state={miniPlayer.isPlaying ? "speaking" : "idle"}
            size={32}
            animated={miniPlayer.isPlaying}
            speakingLevel={miniPlayer.amplitude}
          />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text
              numberOfLines={1}
              style={{
                fontFamily: serifFont,
                fontSize: 13.5,
                fontWeight: "600",
                color: colors.ink,
              }}
            >
              {miniPlayer.documentTitle}
            </Text>
            <Text
              numberOfLines={1}
              style={{ fontFamily: sansFont, fontSize: 10.5, color: colors.mutedInk }}
            >
              {miniPlayer.mode === "podcast" ? "Podcast" : "Verbatim"} ·{" "}
              {formatTimeMs(miniPlayer.positionMs)} / {formatTimeMs(miniPlayer.durationMs)}
            </Text>
          </View>
        </Pressable>

        <View className="flex-row items-center gap-1.5">
          <Pressable
            onPress={() => miniPlayer.controls?.cycleRate()}
            accessibilityLabel="Change playback speed"
            style={{
              paddingHorizontal: 9,
              paddingVertical: 6,
              borderRadius: 999,
              backgroundColor: colors.cardBg,
            }}
          >
            <Text style={{ fontFamily: sansFont, fontSize: 11, fontWeight: "700", color: colors.teal }}>
              {miniPlayer.playbackRate}×
            </Text>
          </Pressable>

          <Pressable
            onPress={() => miniPlayer.controls?.skipBy(-15000)}
            accessibilityLabel="Skip back 15 seconds"
            style={{
              paddingHorizontal: 8,
              paddingVertical: 6,
              borderRadius: 999,
              backgroundColor: colors.cardBg,
            }}
          >
            <Text style={{ fontFamily: sansFont, fontSize: 10.5, fontWeight: "600", color: colors.ink }}>
              -15s
            </Text>
          </Pressable>

          <Pressable
            onPress={() => miniPlayer.controls?.toggle()}
            accessibilityLabel={miniPlayer.isPlaying ? "Pause playback" : "Resume playback"}
            style={{
              width: 34,
              height: 34,
              borderRadius: 17,
              backgroundColor: colors.teal,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            {miniPlayer.isPlaying ? (
              <PauseIcon size={14} color={colors.surface} />
            ) : (
              <PlayIcon size={14} color={colors.surface} />
            )}
          </Pressable>
        </View>
      </View>

      {/* Whisper-thin progress hairline */}
      <View style={{ height: 2.5, backgroundColor: "#EAE3D5", width: "100%" }}>
        <View style={{ height: "100%", width: `${pct}%`, backgroundColor: colors.teal }} />
      </View>
    </View>
  );
}
