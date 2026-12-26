import { AkshuMascot } from "@akshara/akshu";
import { colors, fontFamilies } from "@akshara/tokens";
import { Tabs, usePathname, useRouter, type Href } from "expo-router";
import { Platform, Pressable, Text, useWindowDimensions, View, type ViewStyle } from "react-native";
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
    label: "Today",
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
    label: "Vault",
    href: "/vault",
    match: (p) => p.startsWith("/vault"),
    Icon: BookmarkIcon,
  },
];

const GLASS_SHADOW = Platform.select<ViewStyle>({
  web: {
    boxShadow: "0 12px 32px rgba(26,25,22,0.10), 0 2px 6px rgba(26,25,22,0.05)",
    backdropFilter: "blur(18px)",
    WebkitBackdropFilter: "blur(18px)",
  } as ViewStyle,
  default: {
    shadowColor: "#1A1916",
    shadowOpacity: 0.1,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
});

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
        {/* Quiet warm-ivory editorial left rail matching uploaded screenshots */}
        <View
          style={{
            width: collapsed ? 76 : 244,
            backgroundColor: "#F5F0E6",
            borderRightWidth: 1,
            borderRightColor: "#EAE3D5",
            paddingVertical: 22,
            paddingHorizontal: collapsed ? 12 : 18,
            justifyContent: "space-between",
          }}
        >
          <View style={{ gap: 26 }}>
            {/* Wordmark + collapse */}
            <View
              className="flex-row items-center justify-between"
              style={{ paddingHorizontal: 4 }}
            >
              {!collapsed && (
                <View className="flex-row items-center gap-2.5">
                  <AkshuMascot state="idle" size={32} animated={false} />
                  <View>
                    <Text
                      style={{
                        fontFamily: serifFont,
                        fontSize: 21,
                        fontWeight: "700",
                        color: colors.ink,
                        letterSpacing: -0.4,
                        lineHeight: 24,
                      }}
                    >
                      Akshara
                    </Text>
                    <Text
                      style={{
                        fontFamily: sansFont,
                        fontSize: 9.5,
                        fontWeight: "600",
                        color: colors.mutedInk,
                        letterSpacing: 1.1,
                      }}
                    >
                      अक्षरा · READER
                    </Text>
                  </View>
                </View>
              )}
              <Pressable
                onPress={toggleSidebar}
                accessibilityRole="button"
                accessibilityLabel={collapsed ? "Expand sidebar" : "Collapse sidebar"}
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 17,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: "rgba(255,253,249,0.85)",
                  borderWidth: 1,
                  borderColor: "#E6DED0",
                }}
              >
                <PanelLeftIcon size={16} color={colors.teal} />
              </Pressable>
            </View>

            {/* Primary destinations with soft sage active pill */}
            <View style={{ gap: 5 }}>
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
                      minHeight: 44,
                      paddingVertical: 10,
                      paddingHorizontal: collapsed ? 0 : 14,
                      justifyContent: collapsed ? "center" : "flex-start",
                      borderRadius: 999,
                      backgroundColor: active ? "#DCE4E0" : "transparent",
                    }}
                  >
                    <Icon
                      size={19}
                      color={active ? colors.teal : colors.mutedInk}
                      strokeWidth={active ? 2.15 : 1.7}
                    />
                    {!collapsed && (
                      <Text
                        style={{
                          flex: 1,
                          fontFamily: sansFont,
                          fontSize: 14,
                          fontWeight: active ? "700" : "500",
                          color: active ? colors.tealDark : colors.ink,
                        }}
                      >
                        {label}
                      </Text>
                    )}
                    {!collapsed && name === "vault" && vaultCount > 0 && (
                      <View
                        style={{
                          paddingHorizontal: 8,
                          paddingVertical: 2,
                          borderRadius: 999,
                          backgroundColor: active ? colors.teal : "#E8E0D2",
                        }}
                      >
                        <Text
                          style={{
                            fontFamily: sansFont,
                            fontSize: 10.5,
                            fontWeight: "700",
                            color: active ? colors.surface : colors.ink,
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

          {/* Subtle footer link */}
          <Pressable
            onPress={() => router.push("/dev/akshu")}
            className="flex-row items-center gap-2.5"
            style={{
              minHeight: 40,
              paddingVertical: 8,
              paddingHorizontal: collapsed ? 0 : 14,
              justifyContent: collapsed ? "center" : "flex-start",
              borderRadius: 999,
              backgroundColor: "rgba(255,253,249,0.7)",
              borderWidth: 1,
              borderColor: "#E8E1D4",
            }}
          >
            <SparkleIcon size={14} color={colors.terracotta} />
            {!collapsed && (
              <Text
                style={{
                  fontFamily: sansFont,
                  fontSize: 12,
                  fontWeight: "600",
                  color: colors.mutedInk,
                }}
              >
                Akshu Lab
              </Text>
            )}
          </Pressable>
        </View>

        {/* Centered Editorial Workspace + Floating Mini-Player */}
        <View style={{ flex: 1, backgroundColor: colors.parchment }}>
          <View style={{ flex: 1 }}>
            <Tabs
              screenOptions={{
                headerShown: false,
                tabBarStyle: { display: "none" },
              }}
            >
              <Tabs.Screen name="index" options={{ title: "Today" }} />
              <Tabs.Screen name="reader" options={{ title: "Library" }} />
              <Tabs.Screen name="audio" options={{ title: "Audio" }} />
              <Tabs.Screen name="vault" options={{ title: "Vault" }} />
            </Tabs>
          </View>
          <MiniPlayer />
        </View>
      </View>
    );
  }

  /* Mobile (< 768px): Floating frosted pill navigation dock matching uploaded screenshots */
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
            pointerEvents="box-none"
            style={{
              paddingHorizontal: 16,
              paddingBottom: 8,
            }}
          >
            <View
              className="flex-row items-center justify-between"
              style={[
                {
                  backgroundColor: "rgba(255, 253, 249, 0.88)",
                  borderRadius: 999,
                  paddingHorizontal: 8,
                  paddingVertical: 6,
                  borderWidth: 1,
                  borderColor: "rgba(26, 25, 22, 0.08)",
                },
                GLASS_SHADOW,
              ]}
            >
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
                      minHeight: 46,
                      alignItems: "center",
                      justifyContent: "center",
                      gap: 2,
                      borderRadius: 999,
                      backgroundColor: isFocused ? "rgba(220, 228, 224, 0.92)" : "transparent",
                      paddingVertical: 6,
                    }}
                  >
                    <Icon
                      size={19}
                      color={isFocused ? colors.teal : colors.ink}
                      strokeWidth={isFocused ? 2.15 : 1.75}
                    />
                    <Text
                      style={{
                        fontFamily: sansFont,
                        fontSize: 10.5,
                        fontWeight: isFocused ? "700" : "500",
                        color: isFocused ? colors.teal : colors.ink,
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
      <Tabs.Screen name="index" options={{ title: "Today" }} />
      <Tabs.Screen name="reader" options={{ title: "Library" }} />
      <Tabs.Screen name="audio" options={{ title: "Audio" }} />
      <Tabs.Screen name="vault" options={{ title: "Vault" }} />
    </Tabs>
  );
}
