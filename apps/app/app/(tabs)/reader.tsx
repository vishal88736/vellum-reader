import { AkshuMascot } from "@akshara/akshu";
import { colors, fontFamilies, lineHeights } from "@akshara/tokens";
import { useRouter } from "expo-router";
import { Platform, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { SAMPLE_DOCUMENTS } from "@/lib/api";
import { useAksharaStore } from "@/lib/store";

const serifFont = Platform.select({
  ios: fontFamilies.serif.native,
  android: fontFamilies.serif.android,
  default: fontFamilies.serif.web,
});

const sansFont = Platform.select({
  ios: fontFamilies.sans.native,
  android: fontFamilies.sans.android,
  default: fontFamilies.sans.web,
});

export default function ReaderTabScreen() {
  const router = useRouter();
  const documents = useAksharaStore((s) => s.documents);
  const activeDocId = useAksharaStore((s) => s.activeDocId);
  const activeBlockId = useAksharaStore((s) => s.activeBlockId);
  const setActiveDocId = useAksharaStore((s) => s.setActiveDocId);

  const list = documents.length > 0 ? documents : SAMPLE_DOCUMENTS;
  const activeDoc = list.find((d) => d.id === activeDocId) ?? list[0]!;

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: colors.parchment }}>
      <ScrollView contentContainerStyle={{ padding: 24, alignItems: "center" }}>
        <View style={{ width: "100%", maxWidth: 680, gap: 20 }}>
          <View style={{ gap: 4 }}>
            <Text style={{ fontFamily: sansFont, fontSize: 11, fontWeight: "700", letterSpacing: 1.1, color: colors.terracotta }}>
              CONTINUE READING
            </Text>
            <Text style={{ fontFamily: serifFont, fontSize: 30, fontWeight: "700", color: colors.ink }}>
              Reader
            </Text>
          </View>

          <View
            style={{
              backgroundColor: colors.surface,
              borderRadius: 22,
              borderWidth: 1.5,
              borderColor: colors.ink,
              padding: 24,
              alignItems: "center",
              gap: 14,
            }}
          >
            <AkshuMascot state="reading" size={108} animated />
            <Text
              style={{
                fontFamily: serifFont,
                fontSize: 22,
                fontWeight: "700",
                color: colors.ink,
                textAlign: "center",
                lineHeight: Math.round(22 * lineHeights.indic),
              }}
            >
              {activeDoc.title}
            </Text>
            <Text style={{ fontFamily: sansFont, fontSize: 12, color: colors.mutedInk }}>
              {activeDoc.author}
              {activeBlockId ? ` · Synced at ${activeBlockId}` : ""}
            </Text>
            <Pressable
              onPress={() => {
                setActiveDocId(activeDoc.id);
                router.push(`/doc/${activeDoc.id}?mode=read`);
              }}
              style={{
                backgroundColor: colors.teal,
                paddingHorizontal: 24,
                paddingVertical: 12,
                borderRadius: 999,
              }}
            >
              <Text style={{ fontFamily: sansFont, fontSize: 13, fontWeight: "700", color: colors.surface }}>
                Resume in Reflow Reader
              </Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
