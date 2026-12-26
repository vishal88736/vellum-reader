import { AkshuMascot } from "@akshara/akshu";
import { colors, fontFamilies, lineHeights } from "@akshara/tokens";
import { Modal, Platform, Pressable, Text, View, type ViewStyle } from "react-native";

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

export interface MilestoneData {
  title: string;
  subtitle: string;
  streakDays: number;
  memoryRestoredPercent: number;
}

interface MilestoneSheetProps {
  milestone: MilestoneData | null;
  onClose: () => void;
}

const SHEET_SHADOW = Platform.select<ViewStyle>({
  web: { boxShadow: "0 24px 56px rgba(26,25,22,0.22)" } as ViewStyle,
  default: {
    shadowColor: "#1A1916",
    shadowOpacity: 0.2,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 12 },
    elevation: 10,
  },
});

export function MilestoneSheet({ milestone, onClose }: MilestoneSheetProps) {
  if (!milestone) return null;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Pressable
        onPress={onClose}
        style={{
          flex: 1,
          backgroundColor: "rgba(26,25,22,0.38)",
          justifyContent: "center",
          alignItems: "center",
          padding: 22,
        }}
      >
        <Pressable
          onPress={() => undefined}
          style={[
            {
              width: "100%",
              maxWidth: 400,
              backgroundColor: colors.surface,
              borderRadius: 28,
              borderWidth: 1,
              borderColor: "#EAE3D5",
              padding: 30,
              alignItems: "center",
              gap: 18,
            },
            SHEET_SHADOW,
          ]}
        >
          <View
            style={{
              paddingHorizontal: 12,
              paddingVertical: 5,
              borderRadius: 999,
              backgroundColor: "#EFE8D6",
            }}
          >
            <Text style={{ fontFamily: sansFont, fontSize: 10, fontWeight: "700", letterSpacing: 1.1, color: colors.terracotta }}>
              MILESTONE REACHED
            </Text>
          </View>

          <AkshuMascot state="celebrating" size={140} animated />

          <View style={{ alignItems: "center", gap: 6 }}>
            <Text style={{ fontFamily: serifFont, fontSize: 27, fontWeight: "600", color: colors.ink, textAlign: "center", letterSpacing: -0.4 }}>
              {milestone.title}
            </Text>
            <Text
              style={{
                fontFamily: serifFont,
                fontSize: 15,
                lineHeight: Math.round(15 * lineHeights.indic),
                color: colors.mutedInk,
                textAlign: "center",
              }}
            >
              {milestone.subtitle}
            </Text>
          </View>

          <View className="flex-row gap-3" style={{ width: "100%" }}>
            <View
              style={{
                flex: 1,
                backgroundColor: colors.parchment,
                borderRadius: 18,
                paddingVertical: 14,
                paddingHorizontal: 12,
                alignItems: "center",
              }}
            >
              <Text style={{ fontFamily: serifFont, fontSize: 28, fontWeight: "600", color: colors.terracotta }}>
                {milestone.streakDays}d
              </Text>
              <Text style={{ fontFamily: sansFont, fontSize: 10, fontWeight: "600", color: colors.mutedInk, letterSpacing: 0.8 }}>
                STREAK
              </Text>
            </View>
            <View
              style={{
                flex: 1,
                backgroundColor: colors.parchment,
                borderRadius: 18,
                paddingVertical: 14,
                paddingHorizontal: 12,
                alignItems: "center",
              }}
            >
              <Text style={{ fontFamily: serifFont, fontSize: 28, fontWeight: "600", color: colors.teal }}>
                {milestone.memoryRestoredPercent}%
              </Text>
              <Text style={{ fontFamily: sansFont, fontSize: 10, fontWeight: "600", color: colors.mutedInk, letterSpacing: 0.8 }}>
                MEMORY RESTORED
              </Text>
            </View>
          </View>

          <Pressable
            onPress={onClose}
            style={{
              width: "100%",
              minHeight: 46,
              backgroundColor: colors.ink,
              paddingVertical: 12,
              borderRadius: 999,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Text style={{ fontFamily: sansFont, fontSize: 14, fontWeight: "700", color: colors.surface }}>
              Keep Reading
            </Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
