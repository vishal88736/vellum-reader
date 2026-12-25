import { AkshuMascot } from "@akshara/akshu";
import { formatTimeMs } from "@akshara/audio";
import { colors, fontFamilies } from "@akshara/tokens";
import { useRouter } from "expo-router";
import { Platform, Pressable, Text, useWindowDimensions, View } from "react-native";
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
      style={{
        backgroundColor: colors.ink,
        borderTopWidth: isWide ? 1 : 0,
        borderTopColor: "#2C2A25",
        borderRadius: isWide ? 16 : 0,
        marginHorizontal: isWide ? 20 : 0,
        marginBottom: isWide ? 14 : 0,
        overflow: "hidden",
      }}
    >
      {/* Thin progress hairline */}
      <View style={{ height: 3, backgroundColor: "#2E2C27", width: "100%" }}>
        <View style={{ height: "100%", width: `${pct}%`, backgroundColor: colors.gold }} />
      </View>

      <View
        className="flex-row items-center justify-between gap-2"
        style={{ paddingHorizontal: 14, paddingVertical: 10 }}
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
                fontSize: 13,
                fontWeight: "700",
                color: colors.nightInk,
              }}
            >
              {miniPlayer.documentTitle}
            </Text>
            <Text
              numberOfLines={1}
              style={{ fontFamily: sansFont, fontSize: 10, color: "#B8B0A0" }}
            >
              {miniPlayer.mode === "podcast" ? "Podcast" : "Verbatim"} ·{" "}
              {formatTimeMs(miniPlayer.positionMs)} / {formatTimeMs(miniPlayer.durationMs)}
              {miniPlayer.activeLine ? ` · ${miniPlayer.activeLine}` : ""}
            </Text>
          </View>
        </Pressable>

        {/* Transport: Speed · -15s · Play/Pause · +15s */}
        <View className="flex-row items-center gap-1.5">
          <Pressable
            onPress={() => miniPlayer.controls?.cycleRate()}
            accessibilityLabel="Change playback speed"
            style={{
              paddingHorizontal: 8,
              paddingVertical: 5,
              borderRadius: 999,
              backgroundColor: "#2C2A25",
            }}
          >
            <Text style={{ fontFamily: sansFont, fontSize: 11, fontWeight: "700", color: colors.gold }}>
              {miniPlayer.playbackRate}×
            </Text>
          </Pressable>

          <Pressable
            onPress={() => miniPlayer.controls?.skipBy(-15000)}
            accessibilityLabel="Skip back 15 seconds"
            style={{
              paddingHorizontal: 7,
              paddingVertical: 5,
              borderRadius: 999,
              backgroundColor: "#2C2A25",
            }}
          >
            <Text style={{ fontFamily: sansFont, fontSize: 10, fontWeight: "700", color: colors.nightInk }}>
              -15s
            </Text>
          </Pressable>

          <Pressable
            onPress={() => miniPlayer.controls?.toggle()}
            accessibilityLabel={miniPlayer.isPlaying ? "Pause audio" : "Play audio"}
            style={{
              width: 34,
              height: 34,
              borderRadius: 17,
              backgroundColor: colors.terracotta,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            {miniPlayer.isPlaying ? <PauseIcon size={15} /> : <PlayIcon size={15} />}
          </Pressable>

          <Pressable
            onPress={() => miniPlayer.controls?.skipBy(15000)}
            accessibilityLabel="Skip forward 15 seconds"
            style={{
              paddingHorizontal: 7,
              paddingVertical: 5,
              borderRadius: 999,
              backgroundColor: "#2C2A25",
            }}
          >
            <Text style={{ fontFamily: sansFont, fontSize: 10, fontWeight: "700", color: colors.nightInk }}>
              +15s
            </Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}
