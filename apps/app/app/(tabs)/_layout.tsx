import { useEffect, useState } from "react";
import { colors } from "@akshara/tokens";
import { Tabs, usePathname, useRouter, type Href } from "expo-router";
import { Platform, Pressable, Text, useWindowDimensions, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { BookOpenIcon, BookmarkIcon, HeadphonesIcon, LibraryIcon, SearchIcon } from "@/components/Icons";
import { Logo, cream } from "@/components/Forest";
import { sansFont } from "@/components/StorybookArt";
import { MiniPlayer } from "@/components/audio/MiniPlayer";

interface NavItem {
  name: "index" | "reader" | "audio" | "vault";
  label: string;
  href: Href;

  Icon: typeof LibraryIcon;
}

const NAV_ITEMS: NavItem[] = [
  {
    name: "index",
    label: "Home",
    href: "/",
    Icon: BookOpenIcon,
  },
  {
    name: "reader",
    label: "Library",
    href: "/reader",
    Icon: LibraryIcon,
  },
  {
    name: "audio",
    label: "Audio",
    href: "/audio",
    Icon: HeadphonesIcon,
  },
  {
    name: "vault",
    label: "Marks",
    href: "/vault",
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
  if (isWide) {
    const scale = Math.min(width / 1672, 0.68);
    const links = [
      ["Library", () => router.navigate("/reader")],
      ...["Stories", "Clubs", "About"].map(
        (label) =>
          [
            label,
            () =>
              router.navigate({ pathname: "/", params: { section: label.toLowerCase(), visit: String(Date.now()) } }),
          ] as const,
      ),
      ["Audio", () => router.navigate("/audio")],
    ] as const;
    return (
      <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: cream }}>
        <View
          style={{
            alignSelf: "center",
            width: "94%",
            maxWidth: 1200,
            paddingHorizontal: 12,
            height: Math.max(60, 100 * scale),
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            borderBottomWidth: 1,
            borderColor: "#ddd6c6",
          }}
        >
          <Pressable
            accessibilityRole="link"
            accessibilityLabel="Akshara home"
            onPress={() => router.navigate({ pathname: "/", params: { section: "home", visit: String(Date.now()) } })}
          >
            <Logo width={Math.max(130, 254 * scale)} />
          </Pressable>
          <View style={{ flexDirection: "row", gap: 54 * scale }}>
            {links.map(([label, onPress]) => {
              const active = label === "Library" ? pathname === "/reader" : label === "Audio" && pathname === "/audio";
              return (
                <Pressable
                  key={label}
                  accessibilityRole="link"
                  onPress={onPress}
                  style={{
                    paddingVertical: 10,
                    borderBottomWidth: 2,
                    borderColor: active ? colors.forest : "transparent",
                  }}
                >
                  <Text
                    style={{
                      fontSize: Math.max(14, 25 * scale),
                      fontWeight: "500",
                      fontFamily: sansFont,
                      color: active ? colors.forest : "#321709",
                    }}
                  >
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 26 * scale }}>
            <Pressable
              accessibilityLabel="Search library"
              accessibilityRole="button"
              hitSlop={8}
              onPress={() => router.navigate({ pathname: "/reader", params: { search: String(Date.now()) } })}
            >
              <SearchIcon size={Math.max(19, 32 * scale)} color={colors.espresso} />
            </Pressable>
            <Pressable
              accessibilityRole="link"
              onPress={() => router.navigate("/vault")}
              style={{
                borderWidth: 1.4,
                borderRadius: 50,
                borderColor: colors.forest,
                paddingHorizontal: 28 * scale,
                paddingVertical: 9 * scale,
              }}
            >
              <Text
                style={{
                  fontFamily: sansFont,
                  fontSize: Math.max(14, 22 * scale),
                  fontWeight: "600",
                  color: colors.forest,
                }}
              >
                Marks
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
      </SafeAreaView>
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
