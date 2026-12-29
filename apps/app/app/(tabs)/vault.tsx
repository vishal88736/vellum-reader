import { useCallback, useEffect, useMemo, useState } from "react";
import { Spot } from "@/components/Forest";
import {
  computeMemoryRestoredPercent,
  formatIntervalLabel,
  isCardDue,
  reviewSrsCard,
  type SrsRating,
} from "@akshara/schema";
import { colors, fontFamilies, lineHeights } from "@akshara/tokens";
import { useRouter } from "expo-router";
import {
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { CloseIcon, SparkleIcon } from "@/components/Icons";
import { BotanicalSprig, STORYBOOK_ASSETS, paperBlendStyle } from "@/components/StorybookArt";
import { MilestoneSheet, type MilestoneData } from "@/components/MilestoneSheet";
import { useAksharaStore, type VaultItem } from "@/lib/store";
import {
  clearAllOfflineCache,
  formatBytes,
  getStorageQuotaSnapshot,
} from "@/services/offlineCache";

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

const RATING_BUTTONS: Array<{ rating: SrsRating; label: string; color: string; key: string }> = [
  { rating: 1, label: "Again", color: colors.terracotta, key: "1" },
  { rating: 2, label: "Hard", color: "#9C6B21", key: "2" },
  { rating: 3, label: "Good", color: colors.teal, key: "3" },
  { rating: 4, label: "Easy", color: colors.tealDark, key: "4" },
];

function buildMarkdownExport(items: VaultItem[]): string {
  const byBook = new Map<string, Map<number, VaultItem[]>>();
  for (const item of items) {
    const chMap = byBook.get(item.documentTitle) ?? new Map<number, VaultItem[]>();
    const list = chMap.get(item.chapterIndex) ?? [];
    list.push(item);
    chMap.set(item.chapterIndex, list);
    byBook.set(item.documentTitle, chMap);
  }

  const lines: string[] = [
    "# Akshara Vault — Highlights & Vocabulary",
    "",
    `_Exported ${new Date().toISOString().slice(0, 10)} · ${items.length} saved notes_`,
    "",
  ];

  for (const [bookTitle, chapters] of byBook.entries()) {
    lines.push(`## ${bookTitle}`, "");
    const sortedChapters = Array.from(chapters.keys()).sort((a, b) => a - b);
    for (const chIdx of sortedChapters) {
      lines.push(`### Chapter ${chIdx + 1}`, "");
      for (const note of chapters.get(chIdx) ?? []) {
        lines.push(`> ${note.contextSentence || note.sourceText}`);
        lines.push("");
        lines.push(
          `- **${note.sourceText}** (${note.sourceLanguage.toUpperCase()} → ${note.targetLanguage.toUpperCase()}) — ${note.translatedText} _(p.${note.pageNumber}, \`${note.blockId}\`)_`,
        );
        lines.push("");
      }
    }
  }
  return lines.join("\n");
}

export default function VaultTabScreen() {
  const router = useRouter();
  const activeDocId = useAksharaStore(s=>s.activeDocId);
  const vaultItems = useAksharaStore((s) => s.vaultItems);
  const reviewVaultCard = useAksharaStore((s) => s.reviewVaultCard);
  const removeFromVault = useAksharaStore((s) => s.removeFromVault);
  const setActiveBlockId = useAksharaStore((s) => s.setActiveBlockId);
  const streakDays = useAksharaStore((s) => s.streakDays);
  const incrementStreak = useAksharaStore((s) => s.incrementStreak);
  const setOfflineDocIds = useAksharaStore((s) => s.setOfflineDocIds);

  const [query, setQuery] = useState("");
  const [kindFilter, setKindFilter] = useState<"all" | "highlights" | "notes" | "vocab">("all");
  const [reviewing, setReviewing] = useState(false);
  const [reviewQueue, setReviewQueue] = useState<VaultItem[]>([]);
  const [reviewIdx, setReviewIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [milestone, setMilestone] = useState<MilestoneData | null>(null);
  const [mdPreview, setMdPreview] = useState<string | null>(null);
  const [quota, setQuota] = useState(() => getStorageQuotaSnapshot());

  useEffect(() => {
    setQuota(getStorageQuotaSnapshot());
  }, [vaultItems.length]);

  const memoryRestored = useMemo(
    () => computeMemoryRestoredPercent(vaultItems.map((i) => i.srs)),
    [vaultItems],
  );
  const dueCards = useMemo(
    () => vaultItems.filter((i) => isCardDue(i.srs)),
    [vaultItems],
  );

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return vaultItems.filter((item) => {
      if (kindFilter === "highlights" && item.kind !== "highlight") return false;
      if (kindFilter === "notes" && item.kind !== "qa" && item.kind !== "highlight") return false;
      if (kindFilter === "vocab" && item.kind !== "vocab" && item.kind !== "term" && item.kind !== "sandhi") return false;
      if (!q) return true;
      return (
        item.sourceText.toLowerCase().includes(q) ||
        item.translatedText.toLowerCase().includes(q) ||
        item.contextSentence.toLowerCase().includes(q) ||
        item.documentTitle.toLowerCase().includes(q) ||
        item.kind.toLowerCase().includes(q) ||
        item.blockId.toLowerCase().includes(q)
      );
    });
  }, [kindFilter, query, vaultItems]);

  const startReviewSession = () => {
    const deck = dueCards.length > 0 ? dueCards : vaultItems;
    if (deck.length === 0) return;
    setReviewQueue(deck);
    setReviewIdx(0);
    setFlipped(false);
    setReviewing(true);
  };

  const currentCard = reviewQueue[reviewIdx] ?? null;

  const submitRating = useCallback(
    (rating: SrsRating) => {
      if (!currentCard) return;
      reviewVaultCard(currentCard.id, rating);

      if (reviewIdx + 1 >= reviewQueue.length) {
        setReviewing(false);
        setFlipped(false);
        incrementStreak();
        const nextStates = useAksharaStore.getState().vaultItems.map((v) => v.srs);
        const nextMemory = computeMemoryRestoredPercent(nextStates);
        const nextStreak = useAksharaStore.getState().streakDays;
        setMilestone({
          title: "Review Session Complete!",
          subtitle: `You recalled ${reviewQueue.length} card${reviewQueue.length === 1 ? "" : "s"} and reinforced long-term memory.`,
          streakDays: nextStreak,
          memoryRestoredPercent: nextMemory,
        });
        return;
      }

      setReviewIdx((i) => i + 1);
      setFlipped(false);
    },
    [currentCard, incrementStreak, reviewIdx, reviewQueue.length, reviewVaultCard],
  );

  // Web keyboard shortcuts: Space to flip, 1–4 to rate
  useEffect(() => {
    if (Platform.OS !== "web" || !reviewing || !currentCard) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.code === "Space") {
        ev.preventDefault();
        setFlipped((f) => !f);
      } else if (flipped && ["1", "2", "3", "4"].includes(ev.key)) {
        ev.preventDefault();
        submitRating(Number(ev.key) as SrsRating);
      } else if (ev.key === "Escape") {
        setReviewing(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [currentCard, flipped, reviewing, submitRating]);

  const handleExportMarkdown = () => {
    const md = buildMarkdownExport(filteredItems);
    if (Platform.OS === "web" && typeof document !== "undefined") {
      try {
        const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = "akshara-vault.md";
        document.body.appendChild(anchor);
        anchor.click();
        document.body.removeChild(anchor);
        URL.revokeObjectURL(url);
      } catch {
        // Fallback to modal preview
      }
    }
    setMdPreview(md);
  };

  const handleClearCache = async () => {
    await clearAllOfflineCache();
    setOfflineDocIds([]);
    setQuota(getStorageQuotaSnapshot());
  };

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: colors.parchment }}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 18, paddingBottom: 132, alignItems: "center" }}>
        <View style={{ width: "100%", maxWidth: 680, gap: 20 }}>
          {/* Header matching Storybook Marks mockup */}
          <View className="flex-row flex-wrap items-center justify-between gap-3">
            <View style={{ gap: 2 }}>
              <View className="flex-row items-center gap-2">
                <Text style={{ fontFamily: serifFont, fontSize: 34, fontWeight: "700", color: colors.espresso, letterSpacing: -0.6 }}>
                  Marks
                </Text>
                <BotanicalSprig size={19} />
              </View>
              <Text style={{ fontFamily: sansFont, fontSize: 12, color: colors.mutedInk }}>
                Highlights, notes, translations & spaced recall
              </Text>
            </View>

            <View className="flex-row items-center gap-2">
              <Pressable
                onPress={handleExportMarkdown}
                disabled={filteredItems.length === 0}
                style={{
                  backgroundColor: colors.surface,
                  borderWidth: 1,
                  borderColor: "#DCD2BE",
                  paddingHorizontal: 14,
                  paddingVertical: 9,
                  borderRadius: 999,
                }}
              >
                <Text style={{ fontFamily: sansFont, fontSize: 12.5, fontWeight: "600", color: colors.espresso }}>
                  Export .md
                </Text>
              </Pressable>

              <Pressable
                onPress={startReviewSession}
                disabled={vaultItems.length === 0}
                className="flex-row items-center gap-1.5"
                style={{
                  backgroundColor: colors.forest,
                  paddingHorizontal: 16,
                  paddingVertical: 9,
                  borderRadius: 999,
                }}
              >
                <SparkleIcon size={13} color={colors.gold} />
                <Text style={{ fontFamily: sansFont, fontSize: 12.5, fontWeight: "700", color: "#FFFDF8" }}>
                  Review ({dueCards.length || vaultItems.length})
                </Text>
              </Pressable>
            </View>
          </View>

          {/* Filter pills matching Marks mockup */}
          <View className="flex-row flex-wrap gap-2">
            {(
              [
                { id: "all", label: "All" },
                { id: "highlights", label: "Highlights" },
                { id: "notes", label: "Notes" },
                { id: "vocab", label: "Vocabulary" },
              ] as const
            ).map((chip) => {
              const active = kindFilter === chip.id;
              return (
                <Pressable
                  key={chip.id}
                  onPress={() => setKindFilter(chip.id)}
                  style={{
                    paddingHorizontal: 14,
                    paddingVertical: 6,
                    borderRadius: 999,
                    backgroundColor: active ? colors.forest : colors.surface,
                    borderWidth: 1,
                    borderColor: active ? colors.forestDark : "#DCD2BE",
                  }}
                >
                  <Text style={{ fontFamily: sansFont, fontSize: 12, fontWeight: "700", color: active ? "#FFFDF8" : colors.espresso }}>
                    {chip.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {vaultItems.length > 0 && <View
            className="flex-row flex-wrap items-center gap-4"
            style={{
              backgroundColor: colors.sageWash,
              borderRadius: 20,
              borderWidth: 1,
              borderColor: "#C1D6BF",
              padding: 18,
            }}
          >
            <Image
              source={STORYBOOK_ASSETS.akshuBear}
              style={[{ width: 64, height: 64, borderRadius: 32 }, paperBlendStyle as object]}
              resizeMode="contain"
            />
            <View style={{ flex: 1, minWidth: 180, gap: 6 }}>
              <View className="flex-row items-center justify-between">
                <Text style={{ fontFamily: sansFont, fontSize: 10.5, fontWeight: "700", letterSpacing: 1.0, color: "#3F4A4F" }}>
                  MEMORY RESTORED
                </Text>
                <Text style={{ fontFamily: sansFont, fontSize: 12, fontWeight: "700", color: "#3F4A4F" }}>
                  {streakDays}d streak
                </Text>
              </View>
              <View className="flex-row items-baseline gap-2">
                <Text style={{ fontFamily: serifFont, fontSize: 36, fontWeight: "600", color: colors.ink, letterSpacing: -0.6 }}>
                  {memoryRestored}%
                </Text>
                <Text style={{ fontFamily: sansFont, fontSize: 12.5, color: "#434E53" }}>
                  {vaultItems.length} saved · {dueCards.length} due
                </Text>
              </View>
              <View style={{ height: 6, borderRadius: 999, backgroundColor: "rgba(255,253,249,0.55)", overflow: "hidden" }}>
                <View style={{ width: `${memoryRestored}%`, height: "100%", backgroundColor: colors.ink, borderRadius: 999 }} />
              </View>
            </View>
          </View>}

          {/* Pill Search matching Journals screen */}
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search highlights, Sandhi glosses, or books…"
            placeholderTextColor={colors.mutedInk}
            style={{
              backgroundColor: "#EFEAE0",
              borderRadius: 999,
              paddingHorizontal: 18,
              paddingVertical: 12,
              fontFamily: sansFont,
              fontSize: 14,
              color: colors.ink,
            }}
          />

          {/* Cards List */}
          {filteredItems.length === 0 ? (
            <View
              style={{
                backgroundColor: colors.surface,
                borderRadius: 20,
                borderWidth: 1.25,
                borderColor: "#DFD6C5",
                padding: 28,
                alignItems: "center",
                gap: 10,
              }}
            >
              <Spot name={query||vaultItems.length?"search":"marks"} width={160}/>
              <Text style={{fontFamily:serifFont,fontSize:25,fontWeight:"700",color:colors.ink}}>
                {query||vaultItems.length?"No results":"No marks yet"}
              </Text>
              <Text style={{fontFamily:sansFont,fontSize:14,color:colors.mutedInk,textAlign:"center"}}>
                {query||vaultItems.length?"Try another search or show all marks.":"Highlights, notes, and saved words will appear here as you read."}
              </Text>
              <Pressable accessibilityRole="button" onPress={()=>{
                if(query||vaultItems.length){setQuery("");setKindFilter("all")}
                else if(activeDocId)router.push(`/doc/${activeDocId}?mode=read`);
                else router.navigate("/reader")
              }} style={{paddingVertical:12,paddingHorizontal:24,borderRadius:30,backgroundColor:colors.forest}}>
                <Text style={{fontFamily:sansFont,fontWeight:"600",color:"white"}}>{query||vaultItems.length?"Show all marks":activeDocId?"Back to reading":"Explore books"}</Text>
              </Pressable>
            </View>
          ) : (
            <View style={{ gap: 12 }}>
              {filteredItems.map((item) => {
                const due = isCardDue(item.srs);
                return (
                  <View
                    key={item.id}
                    style={{
                      backgroundColor: colors.surface,
                      borderRadius: 18,
                      borderWidth: 1,
                      borderColor: "#EAE3D5",
                      padding: 18,
                      gap: 10,
                    }}
                  >
                    <View className="flex-row flex-wrap items-center justify-between gap-2">
                      <View className="flex-row flex-wrap items-center gap-1.5">
                        <View style={{ backgroundColor: colors.cardBg, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 }}>
                          <Text style={{ fontFamily: sansFont, fontSize: 10, fontWeight: "700", color: colors.teal }}>
                            {item.sourceLanguage.toUpperCase()} → {item.targetLanguage.toUpperCase()}
                          </Text>
                        </View>
                        <View style={{ backgroundColor: colors.cardBg, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 }}>
                          <Text style={{ fontFamily: sansFont, fontSize: 10, fontWeight: "700", color: colors.terracotta, textTransform: "uppercase" }}>
                            {item.kind}
                          </Text>
                        </View>
                        <View
                          style={{
                            paddingHorizontal: 8,
                            paddingVertical: 3,
                            borderRadius: 6,
                            backgroundColor: due ? "#FBEAD0" : "#E6EFEA",
                          }}
                        >
                          <Text style={{ fontFamily: sansFont, fontSize: 10, fontWeight: "700", color: due ? "#9C6B21" : colors.teal }}>
                            {due ? "Due now" : `Next: ${formatIntervalLabel(item.srs.interval_days)}`}
                          </Text>
                        </View>
                      </View>
                      <Pressable onPress={() => removeFromVault(item.id)} accessibilityLabel="Remove saved note">
                        <CloseIcon size={14} color={colors.mutedInk} />
                      </Pressable>
                    </View>

                    <Text
                      style={{
                        fontFamily: serifFont,
                        fontSize: 19,
                        fontWeight: "700",
                        color: colors.ink,
                        lineHeight: Math.round(19 * lineHeights.indic),
                      }}
                    >
                      {item.sourceText}
                    </Text>
                    <Text
                      style={{
                        fontFamily: serifFont,
                        fontSize: 15,
                        lineHeight: Math.round(15 * lineHeights.indic),
                        color: "#322F28",
                      }}
                    >
                      {item.translatedText}
                    </Text>

                    {item.contextSentence && item.contextSentence !== item.sourceText && (
                      <View style={{ borderLeftWidth: 2.5, borderLeftColor: colors.gold, paddingLeft: 10 }}>
                        <Text
                          style={{
                            fontFamily: serifFont,
                            fontSize: 13,
                            lineHeight: Math.round(13 * lineHeights.indic),
                            fontStyle: "italic",
                            color: colors.mutedInk,
                          }}
                        >
                          “{item.contextSentence}”
                        </Text>
                      </View>
                    )}

                    <Pressable
                      onPress={() => {
                        setActiveBlockId(item.blockId);
                        router.push(`/doc/${item.documentId}?mode=read`);
                      }}
                      style={{ alignSelf: "flex-start" }}
                    >
                      <Text style={{ fontFamily: sansFont, fontSize: 11, fontWeight: "700", color: colors.teal }}>
                        {item.documentTitle} · p.{item.pageNumber} ({item.blockId}) →
                      </Text>
                    </Pressable>
                  </View>
                );
              })}
            </View>
          )}

          {/* Offline Commute Pack Storage Quota Indicator */}
          <View
            style={{
              backgroundColor: colors.cardBg,
              borderRadius: 16,
              padding: 16,
              borderWidth: 1,
              borderColor: "#DED5C5",
              gap: 10,
            }}
          >
            <View className="flex-row items-center justify-between">
              <Text style={{ fontFamily: sansFont, fontSize: 11, fontWeight: "700", letterSpacing: 0.9, color: colors.ink }}>
                OFFLINE COMMUTE PACK STORAGE
              </Text>
              <Pressable onPress={() => void handleClearCache()}>
                <Text style={{ fontFamily: sansFont, fontSize: 11, fontWeight: "700", color: colors.terracotta }}>
                  Clear Cache
                </Text>
              </Pressable>
            </View>
            <View style={{ height: 6, borderRadius: 999, backgroundColor: "#E0D8C8", overflow: "hidden" }}>
              <View style={{ width: `${Math.max(2, quota.usedPercent)}%`, height: "100%", backgroundColor: colors.gold, borderRadius: 999 }} />
            </View>
            <Text style={{ fontFamily: sansFont, fontSize: 11, color: colors.mutedInk }}>
              {formatBytes(quota.usedBytes)} / {formatBytes(quota.quotaBytes)} used · {quota.packs.length} book pack{quota.packs.length === 1 ? "" : "s"} cached locally
            </Text>
          </View>
        </View>
      </ScrollView>

      {/* Quick 2-Minute Card Review Modal (Tap/Flip + Space / 1–4 shortcuts) */}
      <Modal visible={reviewing} transparent animationType="slide" onRequestClose={() => setReviewing(false)}>
        <View style={{ flex: 1, backgroundColor: "rgba(26,25,22,0.58)", justifyContent: "center", alignItems: "center", padding: 20 }}>
          <View
            style={{
              width: "100%",
              maxWidth: 500,
              backgroundColor: colors.surface,
              borderRadius: 24,
              borderWidth: 2,
              borderColor: colors.ink,
              padding: 24,
              gap: 18,
            }}
          >
            <View className="flex-row items-center justify-between">
              <Text style={{ fontFamily: sansFont, fontSize: 11, fontWeight: "800", letterSpacing: 1, color: colors.terracotta }}>
                REVIEW {reviewIdx + 1} / {reviewQueue.length}
              </Text>
              <Pressable onPress={() => setReviewing(false)}>
                <CloseIcon size={16} color={colors.ink} />
              </Pressable>
            </View>

            {currentCard && (
              <Pressable
                onPress={() => setFlipped((f) => !f)}
                style={{
                  minHeight: 200,
                  backgroundColor: colors.parchment,
                  borderRadius: 18,
                  borderWidth: 1.5,
                  borderColor: flipped ? colors.gold : "#D6CCBA",
                  padding: 22,
                  justifyContent: "center",
                  alignItems: "center",
                  gap: 12,
                }}
              >
                <Text style={{ fontFamily: sansFont, fontSize: 10, fontWeight: "700", color: colors.mutedInk, letterSpacing: 1 }}>
                  {flipped ? "ANSWER & CONTEXT" : "TAP OR PRESS SPACE TO REVEAL"}
                </Text>
                <Text
                  style={{
                    fontFamily: serifFont,
                    fontSize: 26,
                    fontWeight: "700",
                    color: colors.ink,
                    textAlign: "center",
                    lineHeight: Math.round(26 * lineHeights.indic),
                  }}
                >
                  {currentCard.sourceText}
                </Text>
                {flipped && (
                  <>
                    <Text
                      style={{
                        fontFamily: serifFont,
                        fontSize: 18,
                        color: colors.teal,
                        fontWeight: "600",
                        textAlign: "center",
                        lineHeight: Math.round(18 * lineHeights.indic),
                      }}
                    >
                      {currentCard.translatedText}
                    </Text>
                    <Text
                      style={{
                        fontFamily: serifFont,
                        fontSize: 13,
                        fontStyle: "italic",
                        color: colors.mutedInk,
                        textAlign: "center",
                      }}
                    >
                      {currentCard.contextSentence}
                    </Text>
                  </>
                )}
              </Pressable>
            )}

            {flipped && currentCard ? (
              <View className="flex-row gap-2">
                {RATING_BUTTONS.map((btn) => {
                  const nextState = reviewSrsCard(currentCard.srs, btn.rating);
                  return (
                    <Pressable
                      key={btn.rating}
                      onPress={() => submitRating(btn.rating)}
                      style={{
                        flex: 1,
                        backgroundColor: btn.color,
                        paddingVertical: 11,
                        borderRadius: 12,
                        alignItems: "center",
                        gap: 2,
                      }}
                    >
                      <Text style={{ fontFamily: sansFont, fontSize: 12, fontWeight: "800", color: colors.surface }}>
                        {btn.key}. {btn.label}
                      </Text>
                      <Text style={{ fontFamily: sansFont, fontSize: 10, color: "#EFE8DC" }}>
                        {formatIntervalLabel(nextState.interval_days)}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : (
              <Pressable
                onPress={() => setFlipped(true)}
                style={{
                  backgroundColor: colors.teal,
                  paddingVertical: 13,
                  borderRadius: 999,
                  alignItems: "center",
                }}
              >
                <Text style={{ fontFamily: sansFont, fontSize: 14, fontWeight: "700", color: colors.surface }}>
                  Show Answer (Space)
                </Text>
              </Pressable>
            )}
          </View>
        </View>
      </Modal>

      {/* Markdown Export Preview Modal */}
      <Modal visible={mdPreview !== null} transparent animationType="fade" onRequestClose={() => setMdPreview(null)}>
        <View style={{ flex: 1, backgroundColor: "rgba(26,25,22,0.55)", justifyContent: "center", alignItems: "center", padding: 20 }}>
          <View
            style={{
              width: "100%",
              maxWidth: 640,
              maxHeight: "82%",
              backgroundColor: colors.surface,
              borderRadius: 20,
              borderWidth: 1.5,
              borderColor: colors.ink,
              padding: 20,
              gap: 12,
            }}
          >
            <View className="flex-row items-center justify-between">
              <Text style={{ fontFamily: sansFont, fontSize: 12, fontWeight: "800", letterSpacing: 0.9, color: colors.teal }}>
                MARKDOWN EXPORT (akshara-vault.md)
              </Text>
              <Pressable onPress={() => setMdPreview(null)}>
                <CloseIcon size={16} color={colors.ink} />
              </Pressable>
            </View>
            <ScrollView style={{ backgroundColor: colors.parchment, borderRadius: 12, padding: 14 }}>
              <Text selectable style={{ fontFamily: Platform.select({ ios: "Menlo", android: "monospace", default: "monospace" }), fontSize: 12, lineHeight: 19, color: colors.ink }}>
                {mdPreview}
              </Text>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Celebrating Akshu Milestone Sheet */}
      <MilestoneSheet milestone={milestone} onClose={() => setMilestone(null)} />
    </SafeAreaView>
  );
}
