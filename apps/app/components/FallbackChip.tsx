import { colors, fontFamilies } from "@akshara/tokens";
import { Platform, Text, View } from "react-native";

const sansFont = Platform.select({
  ios: fontFamilies.sans.native,
  android: fontFamilies.sans.android,
  default: fontFamilies.sans.web,
});

interface FallbackChipProps {
  label?: string;
  isNight?: boolean;
}

/** Subtle editorial indicator shown whenever a live response fell back to offline/procedural output. */
export function FallbackChip({ label = "Fallback mode", isNight = false }: FallbackChipProps) {
  return (
    <View
      accessibilityRole="text"
      accessibilityLabel={label}
      className="flex-row items-center gap-1.5"
      style={{
        paddingHorizontal: 9,
        paddingVertical: 3,
        borderRadius: 999,
        backgroundColor: isNight ? "rgba(232,182,85,0.16)" : "#F7ECD4",
        borderWidth: 1,
        borderColor: isNight ? "rgba(232,182,85,0.35)" : "#DFC88E",
        alignSelf: "flex-start",
      }}
    >
      <View
        style={{
          width: 5,
          height: 5,
          borderRadius: 3,
          backgroundColor: isNight ? colors.gold : "#B47A1E",
        }}
      />
      <Text
        style={{
          fontFamily: sansFont,
          fontSize: 10,
          fontWeight: "700",
          letterSpacing: 0.3,
          color: isNight ? colors.gold : "#7C5A16",
        }}
      >
        {label}
      </Text>
    </View>
  );
}
