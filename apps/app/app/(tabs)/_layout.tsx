import { useEffect, useState } from "react";
import { colors } from "@akshara/tokens";
import { Tabs, usePathname, useRouter, type Href } from "expo-router";
import { Platform, Pressable, Text, useWindowDimensions, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  BookOpenIcon,
  BookmarkIcon,
  HeadphonesIcon,
  LibraryIcon,
  SearchIcon,
} from "@/components/Icons";
import { AksharaBrand, sansFont } from "@/components/StorybookArt";
import { MiniPlayer } from "@/components/audio/MiniPlayer";
import { useAksharaStore } from "@/lib/store";

interface NavItem {
  name: "index" | "reader" | "audio" | "vault";
  label: string;
  href: Href;
  match: (pathname: string) => boolean;
  Icon: typeof LibraryIcon;
}

const NAV_ITEMS: NavItem[] = [
  {
    name: "index",
    label: "Home",
    href: "/",
    match: (p) => p === "/" || p === "/index",
    Icon: BookOpenIcon,
  },
  {
    name: "reader",
    label: "Library",
    href: "/reader",
    match: (p) => p.startsWith("/reader"),
    Icon: LibraryIcon,
  },
  {
    name: "audio",
    label: "Audio",
    href: "/audio",
    match: (p) => p.startsWith("/audio"),
    Icon: HeadphonesIcon,
  },
  {
    name: "vault",
    label: "Marks",
    href: "/vault",
    match: (p) => p.startsWith("/vault"),
    Icon: BookmarkIcon,
  },
];

export default function TabsLayout() {
  const { width } = useWindowDimensions();
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    setHydrated(true);
  }, []);
  // Render mobile shell during SSR so static HTML matches initial hydration (zero React #418).
  const isWide = hydrated && width >= 768;
  const pathname = usePathname();
  const router = useRouter();
  const vaultCount = useAksharaStore((s) => s.vaultItems.length);

  if (isWide) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.parchment }}>
        {/* Storybook Forest Horizontal Top Navbar matching reference web layout */}
        <View
          className="flex-row items-center justify-between"
          style={{
            height: 62,
            paddingHorizontal: 32,
            backgroundColor: colors.surface,
            borderBottomWidth: 1,
            borderBottomColor: "#E6DEC9",
          }}
        >
          <Pressable
            onPress={() => router.navigate("/")}
            accessibilityRole="link"
            accessibilityLabel="Akshara home"
          >
            <AksharaBrand size="sm" />
          </Pressable>

          <View className="flex-row items-center gap-7" style={{ height: "100%" }}>
            {NAV_ITEMS.map(({ name, label, href, match }) => {
              const active = match(pathname);
              return (
                <Pressable
                  key={name}
                  onPress={() => router.navigate(href)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                  style={{
                    height: "100%",
                    justifyContent: "center",
                    borderBottomWidth: 2.5,
                    borderBottomColor: active ? colors.forest : "transparent",
                    paddingHorizontal: 2,
                  }}
                >
                  <Text
                    style={{
                      fontFamily: sansFont,
                      fontSize: 14.5,
                      fontWeight: active ? "700" : "500",
                      color: active ? colors.forest : colors.ink,
                    }}
                  >
                    {label}
                    {name === "vault" && vaultCount > 0 ? ` (${vaultCount})` : ""}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View className="flex-row items-center gap-3">
            <Pressable
              onPress={() => router.navigate("/reader")}
              accessibilityRole="button"
              accessibilityLabel="Search library"
              style={{
                width: 36,
                height: 36,
                borderRadius: 18,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: colors.cardBg,
                borderWidth: 1,
                borderColor: "#E3DBC9",
              }}
            >
              <SearchIcon size={17} color={colors.espresso} />
            </Pressable>
            <Pressable
              onPress={() => router.navigate("/reader")}
              accessibilityRole="button"
              style={{
                paddingHorizontal: 16,
                height: 36,
                borderRadius: 999,
                borderWidth: 1.4,
                borderColor: colors.forest,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: "transparent",
              }}
            >
              <Text style={{ fontFamily: sansFont, fontSize: 13, fontWeight: "700", color: colors.forest }}>
                Open Shelf
              </Text>
            </Pressable>
          </View>
        </View>

        <View style={{ flex: 1 }}>
          <Tabs
            screenOptions={{
              headerShown: false,
              tabBarStyle: { display: "none" },
            }}
          >
            <Tabs.Screen name="index" options={{ title: "Home" }} />
            <Tabs.Screen name="reader" options={{ title: "Library" }} />
            <Tabs.Screen name="audio" options={{ title: "Audio" }} />
            <Tabs.Screen name="vault" options={{ title: "Marks" }} />
          </Tabs>
        </View>
        <MiniPlayer />
      </View>
    );
  }

  /* Mobile (< 768px): Clean warm cream bottom tab bar matching Storybook Forest mobile mockups */
  return (
    <Tabs
      screenOptions={{ headerShown: false }}
      tabBar={({ state }) => (
        <View
          pointerEvents="box-none"
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            bottom: 0,
          }}
        >
          <MiniPlayer />
          <SafeAreaView
            edges={["bottom"]}
            style={{
              backgroundColor: "rgba(255, 253, 248, 0.96)",
              borderTopWidth: 1,
              borderTopColor: "#E3DBC9",
              paddingHorizontal: 8,
              paddingTop: 6,
              paddingBottom: Platform.OS === "ios" ? 4 : 8,
            }}
          >
            <View className="flex-row items-center justify-around">
              {state.routes.map((route, index) => {
                const meta = NAV_ITEMS.find((i) => i.name === route.name);
                if (!meta) return null;
                const isFocused = state.index === index;
                const Icon = meta.Icon;

                return (
                  <Pressable
                    key={route.key}
                    onPress={() => {
                      if (!isFocused) router.navigate(meta.href);
                    }}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: isFocused }}
                    style={{
                      flex: 1,
                      minHeight: 44,
                      alignItems: "center",
                      justifyContent: "center",
                      gap: 2,
                      borderRadius: 14,
                      backgroundColor: isFocused ? colors.sageWash : "transparent",
                      paddingVertical: 5,
                      marginHorizontal: 3,
                    }}
                  >
                    <Icon
                      size={19}
                      color={isFocused ? colors.forest : colors.ink}
                      strokeWidth={isFocused ? 2.1 : 1.7}
                    />
                    <Text
                      style={{
                        fontFamily: sansFont,
                        fontSize: 10.5,
                        fontWeight: isFocused ? "700" : "500",
                        color: isFocused ? colors.forest : colors.ink,
                      }}
                    >
                      {meta.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </SafeAreaView>
        </View>
      )}
    >
      <Tabs.Screen name="index" options={{ title: "Home" }} />
      <Tabs.Screen name="reader" options={{ title: "Library" }} />
      <Tabs.Screen name="audio" options={{ title: "Audio" }} />
      <Tabs.Screen name="vault" options={{ title: "Marks" }} />
    </Tabs>
  );
}
