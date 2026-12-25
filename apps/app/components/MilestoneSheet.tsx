import { AkshuMascot } from "@akshara/akshu";
import { colors, fontFamilies, lineHeights } from "@akshara/tokens";
import { Modal, Platform, Pressable, Text, View } from "react-native";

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

export function MilestoneSheet({ milestone, onClose }: MilestoneSheetProps) {
  if (!milestone) return null;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Pressable
        onPress={onClose}
        style={{
          flex: 1,
          backgroundColor: "rgba(26,25,22,0.52)",
          justifyContent: "center",
          alignItems: "center",
          padding: 20,
        }}
      >
        <Pressable
          onPress={() => undefined}
          style={{
            width: "100%",
            maxWidth: 420,
            backgroundColor: colors.surface,
            borderRadius: 26,
            borderWidth: 2,
            borderColor: colors.ink,
            padding: 28,
            alignItems: "center",
            gap: 16,
          }}
        >
          <View
            style={{
              paddingHorizontal: 12,
              paddingVertical: 4,
              borderRadius: 999,
              backgroundColor: colors.gold,
              borderWidth: 1,
              borderColor: colors.ink,
            }}
          >
            <Text style={{ fontFamily: sansFont, fontSize: 10, fontWeight: "800", letterSpacing: 1, color: colors.ink }}>
              MILESTONE REACHED
            </Text>
          </View>

          <AkshuMascot state="celebrating" size={148} animated />

          <View style={{ alignItems: "center", gap: 6 }}>
            <Text style={{ fontFamily: serifFont, fontSize: 26, fontWeight: "700", color: colors.ink, textAlign: "center" }}>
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
                backgroundColor: colors.cardBg,
                borderRadius: 14,
                padding: 14,
                alignItems: "center",
                borderWidth: 1,
                borderColor: "#DFD6C5",
              }}
            >
              <Text style={{ fontFamily: serifFont, fontSize: 26, fontWeight: "700", color: colors.terracotta }}>
                {milestone.streakDays}d
              </Text>
              <Text style={{ fontFamily: sansFont, fontSize: 10, fontWeight: "700", color: colors.mutedInk, letterSpacing: 0.7 }}>
                STREAK
              </Text>
            </View>
            <View
              style={{
                flex: 1,
                backgroundColor: colors.cardBg,
                borderRadius: 14,
                padding: 14,
                alignItems: "center",
                borderWidth: 1,
                borderColor: "#DFD6C5",
              }}
            >
              <Text style={{ fontFamily: serifFont, fontSize: 26, fontWeight: "700", color: colors.teal }}>
                {milestone.memoryRestoredPercent}%
              </Text>
              <Text style={{ fontFamily: sansFont, fontSize: 10, fontWeight: "700", color: colors.mutedInk, letterSpacing: 0.7 }}>
                MEMORY RESTORED
              </Text>
            </View>
          </View>

          <Pressable
            onPress={onClose}
            style={{
              width: "100%",
              backgroundColor: colors.teal,
              paddingVertical: 13,
              borderRadius: 999,
              alignItems: "center",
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
