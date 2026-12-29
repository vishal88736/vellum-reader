import { Modal, Platform, Pressable, ScrollView, Text, View, useWindowDimensions } from "react-native";
import { colors } from "@akshara/tokens";
import { CloseIcon, UploadIcon } from "./Icons";
import { Art, cream } from "./Forest";
import { serifFont, sansFont } from "./StorybookArt";

export type UploadKind = "PDF" | "Book" | "Scan";

export function UploadSheet({
  kind,
  select,
  pick,
  dragging,
  dropProps,
}: {
  kind: UploadKind | null;
  select: (kind: UploadKind | null) => void;
  pick: (kind: UploadKind) => void;
  dragging: boolean;
  dropProps: Record<string, unknown>;
}) {
  const { width, height } = useWindowDimensions();
  const mobile = width < 768;
  const w = Math.min(width - 28, 430);
  if (!kind) return null;
  return (
    <Modal transparent visible animationType="fade" onRequestClose={() => select(null)}>
      <View style={{ flex: 1, backgroundColor: "rgba(38,26,15,.32)", alignItems: "center", justifyContent: "center" }}>
        <Pressable
          accessibilityLabel="Dismiss upload"
          onPress={() => select(null)}
          style={{ position: "absolute", width: "100%", height: "100%" }}
        />
        <View {...dropProps} style={{ width: w, maxHeight: "92%", borderRadius: 22, backgroundColor: cream, overflow: "hidden" }}>
          <ScrollView contentContainerStyle={{ padding: 20, gap: 15 }}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <Text
                style={{ fontFamily: serifFont, fontSize: mobile ? 23 : 27, fontWeight: "700", color: colors.espresso }}
              >
                Upload a document
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close upload"
                hitSlop={10}
                onPress={() => select(null)}
              >
                <CloseIcon color={colors.espresso} />
              </Pressable>
            </View>
            <View style={{ flexDirection: "row", borderRadius: 30, borderWidth: 1, borderColor: colors.borderSoft }}>
              {(["PDF", "Book", "Scan"] as const).map((option) => (
                <Pressable
                  key={option}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: option === kind }}
                  onPress={() => select(option)}
                  style={{
                    flex: 1,
                    borderRadius: 30,
                    alignItems: "center",
                    paddingVertical: 10,
                    backgroundColor: kind === option ? colors.forest : "transparent",
                  }}
                >
                  <Text
                    style={{
                      fontFamily: sansFont,
                      fontWeight: "600",
                      color: kind === option ? "white" : colors.forest,
                    }}
                  >
                    {option}
                  </Text>
                </Pressable>
              ))}
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => pick(kind)}
              style={{
                alignItems: "center",
                borderRadius: 16,
                borderStyle: "dashed",
                borderWidth: 1.5,
                borderColor: "#839569",
                paddingVertical: 22,
                gap: 12,
                backgroundColor: dragging ? colors.sageWash : "transparent",
              }}
            >
              <UploadIcon size={36} color={colors.forest} />
              <Text style={{ fontFamily: serifFont, fontWeight: "700", fontSize: 22, color: colors.espresso }}>
                {kind === "Book" ? "Choose an EPUB" : kind === "Scan" ? "Choose an image" : "Choose a PDF"}
              </Text>
              {Platform.OS === "web" && (
                <Text style={{ fontFamily: sansFont, fontSize: 14, color: colors.mutedInk }}>
                  or drag and drop here
                </Text>
              )}
            </Pressable>
          </ScrollView>
          {height > 440 && <Art sheet="forest" rect={[0, 507, 1672, 434]} width={w} />}
        </View>
      </View>
    </Modal>
  );
}
