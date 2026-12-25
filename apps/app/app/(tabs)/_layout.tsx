import { AkshuMascot } from "@akshara/akshu";
import { colors, fontFamilies } from "@akshara/tokens";
import { Tabs, usePathname, useRouter, type Href } from "expo-router";
import { Platform, Pressable, Text, useWindowDimensions, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  BookOpenIcon,
  BookmarkIcon,
  HeadphonesIcon,
  LibraryIcon,
  PanelLeftIcon,
  SparkleIcon,
} from "@/components/Icons";
import { MiniPlayer } from "@/components/audio/MiniPlayer";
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
    label: "Library",
    href: "/",
    match: (p) => p === "/" || p === "/index",
    Icon: LibraryIcon,
  },
  {
    name: "reader",
    label: "Reader",
    href: "/reader",
    match: (p) => p.startsWith("/reader"),
    Icon: BookOpenIcon,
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
    label: "Vault",
    href: "/vault",
    match: (p) => p.startsWith("/vault"),
    Icon: BookmarkIcon,
  },
];

export default function TabsLayout() {
  const { width } = useWindowDimensions();
  const isWide = width >= 768;
  const pathname = usePathname();
  const router = useRouter();

  const collapsed = useAksharaStore((s) => s.sidebarCollapsed);
  const toggleSidebar = useAksharaStore((s) => s.toggleSidebar);
  const vaultCount = useAksharaStore((s) => s.vaultItems.length);

  if (isWide) {
    return (
      <View style={{ flex: 1, flexDirection: "row", backgroundColor: colors.parchment }}>
        {/* Collapsible Left Navigation Rail */}
        <View
          style={{
            width: collapsed ? 76 : 236,
            backgroundColor: colors.cardBg,
            borderRightWidth: 1,
            borderRightColor: "#DED5C5",
            paddingVertical: 18,
            paddingHorizontal: collapsed ? 12 : 16,
            justifyContent: "space-between",
          }}
        >
          <View style={{ gap: 22 }}>
            {/* Brand + collapse toggle */}
            <View
              className="flex-row items-center justify-between"
              style={{ paddingHorizontal: collapsed ? 4 : 4 }}
            >
              {!collapsed && (
                <View className="flex-row items-center gap-2.5">
                  <AkshuMascot state="idle" size={32} animated={false} />
                  <View>
                    <Text
                      style={{
                        fontFamily: serifFont,
                        fontSize: 19,
                        fontWeight: "700",
                        color: colors.ink,
                        lineHeight: 22,
                      }}
                    >
                      Akshara
                    </Text>
                    <Text
                      style={{
                        fontFamily: sansFont,
                        fontSize: 9,
                        fontWeight: "700",
                        color: colors.mutedInk,
                        letterSpacing: 1,
                      }}
                    >
                      EDITORIAL READER
                    </Text>
                  </View>
                </View>
              )}
              <Pressable
                onPress={toggleSidebar}
                accessibilityRole="button"
                accessibilityLabel={collapsed ? "Expand sidebar" : "Collapse sidebar"}
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 8,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: colors.parchment,
                  borderWidth: 1,
                  borderColor: "#DED5C5",
                }}
              >
                <PanelLeftIcon size={16} color={colors.teal} />
              </Pressable>
            </View>

            {/* Primary destinations */}
            <View style={{ gap: 6 }}>
              {NAV_ITEMS.map(({ name, label, href, match, Icon }) => {
                const active = match(pathname);
                return (
                  <Pressable
                    key={name}
                    onPress={() => router.replace(href)}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: active }}
                    className="flex-row items-center gap-3"
                    style={{
                      paddingVertical: 11,
                      paddingHorizontal: collapsed ? 0 : 12,
                      justifyContent: collapsed ? "center" : "flex-start",
                      borderRadius: 12,
                      backgroundColor: active ? colors.teal : "transparent",
                    }}
                  >
                    <Icon
                      size={19}
                      color={active ? colors.surface : colors.ink}
                      strokeWidth={active ? 2.1 : 1.75}
                    />
                    {!collapsed && (
                      <Text
                        style={{
                          flex: 1,
                          fontFamily: sansFont,
                          fontSize: 14,
                          fontWeight: active ? "700" : "600",
                          color: active ? colors.surface : colors.ink,
                        }}
                      >
                        {label}
                      </Text>
                    )}
                    {!collapsed && name === "vault" && vaultCount > 0 && (
                      <View
                        style={{
                          paddingHorizontal: 7,
                          paddingVertical: 2,
                          borderRadius: 999,
                          backgroundColor: active ? colors.gold : colors.terracotta,
                        }}
                      >
                        <Text
                          style={{
                            fontFamily: sansFont,
                            fontSize: 10,
                            fontWeight: "700",
                            color: active ? colors.ink : colors.surface,
                          }}
                        >
                          {vaultCount}
                        </Text>
                      </View>
                    )}
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* Footer link to /dev/akshu */}
          <Pressable
            onPress={() => router.push("/dev/akshu")}
            className="flex-row items-center gap-2.5"
            style={{
              paddingVertical: 10,
              paddingHorizontal: collapsed ? 0 : 12,
              justifyContent: collapsed ? "center" : "flex-start",
              borderRadius: 12,
              backgroundColor: colors.parchment,
              borderWidth: 1,
              borderColor: "#DED5C5",
            }}
          >
            <SparkleIcon size={15} color={colors.terracotta} />
            {!collapsed && (
              <Text
                style={{
                  fontFamily: sansFont,
                  fontSize: 12,
                  fontWeight: "700",
                  color: colors.ink,
                }}
              >
                /dev/akshu Lab
              </Text>
            )}
          </Pressable>
        </View>

        {/* Centered Editorial Workspace + Persistent Bottom Mini-Player */}
        <View style={{ flex: 1, backgroundColor: colors.parchment }}>
          <View style={{ flex: 1 }}>
            <Tabs
              screenOptions={{
                headerShown: false,
                tabBarStyle: { display: "none" },
              }}
            >
              <Tabs.Screen name="index" options={{ title: "Library" }} />
              <Tabs.Screen name="reader" options={{ title: "Reader" }} />
              <Tabs.Screen name="audio" options={{ title: "Audio" }} />
              <Tabs.Screen name="vault" options={{ title: "Vault" }} />
            </Tabs>
          </View>
          <MiniPlayer />
        </View>
      </View>
    );
  }

  /* Mobile (< 768px): crisp 4-tab bottom bar on #FAF6EE with #1D4D4F active indicators */
  return (
    <Tabs
      screenOptions={{ headerShown: false }}
      tabBar={({ state }) => (
        <View>
          <MiniPlayer />
          <SafeAreaView
            edges={["bottom"]}
            style={{
              backgroundColor: colors.parchment,
              borderTopWidth: 1,
              borderTopColor: "#DFD6C5",
            }}
          >
          <View className="flex-row items-center justify-around" style={{ paddingTop: 8, paddingBottom: 8 }}>
            {state.routes.map((route, index) => {
              const meta = NAV_ITEMS.find((i) => i.name === route.name);
              if (!meta) return null;
              const isFocused = state.index === index;
              const Icon = meta.Icon;

              return (
                <Pressable
                  key={route.key}
                  onPress={() => {
                    if (!isFocused) {
                      router.navigate(meta.href);
                    }
                  }}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: isFocused }}
                  style={{
                    flex: 1,
                    alignItems: "center",
                    gap: 4,
                    paddingVertical: 4,
                  }}
                >
                  <View
                    style={{
                      width: 28,
                      height: 3,
                      borderRadius: 2,
                      backgroundColor: isFocused ? colors.teal : "transparent",
                      marginBottom: 2,
                    }}
                  />
                  <Icon
                    size={20}
                    color={isFocused ? colors.teal : colors.mutedInk}
                    strokeWidth={isFocused ? 2.2 : 1.7}
                  />
                  <Text
                    style={{
                      fontFamily: sansFont,
                      fontSize: 11,
                      fontWeight: isFocused ? "700" : "500",
                      color: isFocused ? colors.teal : colors.mutedInk,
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
      <Tabs.Screen name="index" options={{ title: "Library" }} />
      <Tabs.Screen name="reader" options={{ title: "Reader" }} />
      <Tabs.Screen name="audio" options={{ title: "Audio" }} />
      <Tabs.Screen name="vault" options={{ title: "Vault" }} />
    </Tabs>
  );
}
