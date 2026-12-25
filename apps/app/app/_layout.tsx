import "../global.css";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { colors, fontFamilies } from "@akshara/tokens";
import { Platform } from "react-native";

const headerFont = Platform.select({
  ios: fontFamilies.serif.native,
  android: fontFamilies.serif.android,
  default: fontFamilies.serif.web,
});

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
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
        <Stack.Screen name="index" options={{ title: "Akshara" }} />
        <Stack.Screen name="dev/akshu" options={{ title: "Akshu Debug · v2.0" }} />
      </Stack>
    </SafeAreaProvider>
  );
}
