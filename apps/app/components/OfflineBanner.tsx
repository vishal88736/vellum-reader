import { colors, fontFamilies } from "@akshara/tokens";
import { Platform, Text, View } from "react-native";
import { useIsOffline } from "@/services/offlineCache";
import { useAksharaStore } from "@/lib/store";

const sansFont = Platform.select({
  ios: fontFamilies.sans.native,
  android: fontFamilies.sans.android,
  default: fontFamilies.sans.web,
});

export function OfflineBanner() {
  const networkOffline = useIsOffline();
  const offlineCount = useAksharaStore((s) => s.offlineDocIds.length);

  if (!networkOffline) return null;

  return (
    <View
      className="flex-row items-center justify-center gap-2"
      style={{
        backgroundColor: colors.gold,
        paddingHorizontal: 14,
        paddingVertical: 7,
        borderBottomWidth: 1,
        borderBottomColor: colors.ink,
      }}
    >
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.terracotta }} />
      <Text
        style={{
          fontFamily: sansFont,
          fontSize: 12,
          fontWeight: "700",
          color: colors.ink,
        }}
      >
        Offline mode — Read, Comic & cached Listen tracks available ({offlineCount} pack
        {offlineCount === 1 ? "" : "s"} saved)
      </Text>
    </View>
  );
}
