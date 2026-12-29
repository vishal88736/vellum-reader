import { AccountGate } from "@/components/AccountGate";
import "../global.css";
import { useEffect } from "react";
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
  useEffect(() => {
    if (Platform.OS !== "web" || typeof document === "undefined") return;
    if (document.getElementById("akshara-google-fonts")) return;
    const link = document.createElement("link");
    link.id = "akshara-google-fonts";
    link.rel = "stylesheet";
    link.href =
      "https://fonts.googleapis.com/css2?family=Dancing+Script:wght@600;700&family=Inter:wght@400;500;600;700&family=Newsreader:ital,opsz,wght@0,6..72,400;0,6..72,500;0,6..72,600;0,6..72,700;1,6..72,400&family=Noto+Serif+Devanagari:wght@400;600;700&display=swap";
    document.head.appendChild(link);
    document.title = "Akshara — Where every page feels like home";
  }, []);

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <AccountGate>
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
          <Stack.Screen
            name="dev/akshu"
            options={{ title: "Akshu Debug · v2.0" }}
          />
        </Stack>
      </AccountGate>
    </SafeAreaProvider>
  );
}
