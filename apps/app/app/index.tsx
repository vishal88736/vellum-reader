import { AkshuMascot } from "@akshara/akshu";
import { colors, fontFamilies, lineHeights } from "@akshara/tokens";
import { Link } from "expo-router";
import { Platform, Pressable, ScrollView, Text, View } from "react-native";

const serifFont = Platform.select({
  ios: fontFamilies.serif.native,
  android: fontFamilies.serif.android,
  default: fontFamilies.serif.web,
});

const sansFont = Platform.select({
  ios: fontFamilies.sans.native,
  android: fontFamilies.sans.android,
  default: fontFamilies.sans.web,
});

export default function HomeScreen() {
  return (
    <ScrollView
      className="flex-1 bg-parchment"
      contentContainerStyle={{ padding: 24, alignItems: "center" }}
    >
      <View className="w-full max-w-xl gap-6">
        <View
          className="rounded-3xl bg-surface p-6 items-center gap-4"
          style={{ borderWidth: 1.5, borderColor: colors.ink }}
        >
          <View className="rounded-full bg-cardBg px-3 py-1">
            <Text
              className="text-teal uppercase"
              style={{ fontFamily: sansFont, fontSize: 11, fontWeight: "700", letterSpacing: 1 }}
            >
              Akshara · Monorepo Ready
            </Text>
          </View>

          <AkshuMascot state="idle" size={140} animated />

          <Text
            className="text-ink text-center"
            style={{
              fontFamily: serifFont,
              fontSize: 32,
              fontWeight: "700",
              lineHeight: 38,
            }}
          >
            Read with clarity.
          </Text>

          <Text
            className="text-mutedInk text-center"
            style={{
              fontFamily: serifFont,
              fontSize: 18,
              lineHeight: Math.round(18 * lineHeights.indic),
            }}
          >
            अक्षर — न क्षरति इति अक्षरः। Editorial reading across global and Indic scripts with
            calibrated 1.75× Devanagari line-height.
          </Text>

          <Link href="/dev/akshu" asChild>
            <Pressable
              className="rounded-full bg-teal px-6 py-3"
              accessibilityRole="button"
              accessibilityLabel="Open Akshu mascot debug screen"
            >
              <Text
                className="text-surface"
                style={{ fontFamily: sansFont, fontSize: 14, fontWeight: "600" }}
              >
                Open /dev/akshu Lab
              </Text>
            </Pressable>
          </Link>
        </View>

        <View className="rounded-2xl bg-cardBg p-4 gap-2">
          <Text
            className="text-ink"
            style={{ fontFamily: sansFont, fontSize: 12, fontWeight: "700", letterSpacing: 0.6 }}
          >
            WORKSPACE PACKAGES
          </Text>
          <Text className="text-mutedInk" style={{ fontFamily: sansFont, fontSize: 13 }}>
            apps/app · Expo Router + NativeWind v4 + Metro
          </Text>
          <Text className="text-mutedInk" style={{ fontFamily: sansFont, fontSize: 13 }}>
            apps/api · FastAPI + Pydantic v2 (/health)
          </Text>
          <Text className="text-mutedInk" style={{ fontFamily: sansFont, fontSize: 13 }}>
            packages/tokens · Locked editorial & night reader palette
          </Text>
          <Text className="text-mutedInk" style={{ fontFamily: sansFont, fontSize: 13 }}>
            packages/akshu · 6-state AkshuMascot (SVG + Reanimated)
          </Text>
        </View>
      </View>
    </ScrollView>
  );
}
