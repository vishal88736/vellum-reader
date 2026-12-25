import "../global.css";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { Platform } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { colors, fontFamilies } from "@akshara/tokens";
import { OfflineBanner } from "@/components/OfflineBanner";

const headerFont = Platform.select({
  ios: fontFamilies.serif.native,
  android: fontFamilies.serif.android,
  default: fontFamilies.serif.web,
});

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <OfflineBanner />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.parchment },
          headerTintColor: colors.ink,
          headerShadowVisible: false,
          headerTitleStyle: {
            fontFamily: headerFont,
            fontWeight: "600",
            color: colors.ink,
          },
          contentStyle: { backgroundColor: colors.parchment },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="doc/[id]" options={{ headerShown: false }} />
        <Stack.Screen name="dev/akshu" options={{ title: "Akshu Debug · v2.0" }} />
      </Stack>
    </SafeAreaProvider>
  );
}
