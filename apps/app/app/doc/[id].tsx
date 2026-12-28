import { useEffect, useState } from "react";
import { AkshuMascot } from "@akshara/akshu";
import { colors, fontFamilies } from "@akshara/tokens";
import { useLocalSearchParams, useRouter } from "expo-router";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
  type ViewStyle,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  BookOpenIcon,
  ChevronDownIcon,
  ComicPanelsIcon,
  HeadphonesIcon,
  SearchIcon,
} from "@/components/Icons";
import { VoiceStage } from "@/components/audio/VoiceStage";
import { ComicView } from "@/components/comic/ComicView";
import { ReflowView } from "@/components/reader/ReflowView";
import { TypographySheet } from "@/components/reader/TypographySheet";
import { SAMPLE_DOCUMENTS, fetchDocumentBlocks, fetchDocuments, fetchDocumentStatus, isSampleDocument } from "@/lib/api";
import { useAksharaStore, type ReaderMode } from "@/lib/store";
import { getOfflineBlocks } from "@/services/offlineCache";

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

const TOOLBAR_SHADOW = Platform.select<ViewStyle>({
  web: {
    boxShadow: "0 12px 32px rgba(26,25,22,0.12), 0 2px 6px rgba(26,25,22,0.06)",
    backdropFilter: "blur(18px)",
    WebkitBackdropFilter: "blur(18px)",
  } as ViewStyle,
  default: {
    shadowColor: "#1A1916",
    shadowOpacity: 0.12,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 7,
  },
});

export default function UnifiedDocumentScreen() {
  const { id, mode: modeParam } = useLocalSearchParams<{ id: string; mode?: string }>();
  const documentId = id ?? "sample_attention";
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isWide = width >= 768;

  const documents = useAksharaStore((s) => s.documents);
  const blocksByDoc = useAksharaStore((s) => s.blocksByDoc);
  const setDocumentBlocks = useAksharaStore((s) => s.setDocumentBlocks);
  const setActiveDocId = useAksharaStore((s) => s.setActiveDocId);
  const activeBlockId = useAksharaStore((s) => s.activeBlockId);
  const setActiveBlockId = useAksharaStore((s) => s.setActiveBlockId);
  const readerMode = useAksharaStore((s) => s.readerMode);
  const setReaderMode = useAksharaStore((s) => s.setReaderMode);
  const recordActivity = useAksharaStore((s) => s.recordActivity);
  const typography = useAksharaStore((s) => s.typography);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [chromeVisible, setChromeVisible] = useState(true);
  const [aaOpen, setAaOpen] = useState(false);
  const [peekOpen, setPeekOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  const doc =
    documents.find((d) => d.id === documentId) ??
    SAMPLE_DOCUMENTS.find((d) => d.id === documentId) ?? {
      id: documentId,
      title: "Document",
      author: "Unknown",
      source_type: "pdf" as const,
      detected_language: "en",
      total_pages: 1,
      status: "ready" as const,
      cover_color: colors.teal,
      created_at: new Date().toISOString(),
      stage: "ready" as const,
      progress: 0,
      current_chapter: 0,
      current_page: 1,
      total_chapters: 1,
      total_blocks: 0,
    };

  const savedChapter = useAksharaStore((s) => s.progressByDoc[documentId]?.chapterIndex);
  const upsertDocument = useAksharaStore((s) => s.upsertDocument);
  const [chapter, setChapter] = useState(savedChapter ?? doc.current_chapter);
  const [chapterMenu, setChapterMenu] = useState(false);
  const [retry, setRetry] = useState(0);
  const [statusText, setStatusText] = useState("Opening book…");
  const blocks = blocksByDoc[documentId] ?? [];

  useEffect(() => {
    setChapter(useAksharaStore.getState().progressByDoc[documentId]?.chapterIndex ?? doc.current_chapter);
    setChapterMenu(false);
  }, [documentId]);

  useEffect(() => {
    setActiveDocId(documentId);
    recordActivity("read", { docTitle: doc.title });
    if (modeParam === "read" || modeParam === "comic" || modeParam === "listen") {
      setReaderMode(modeParam);
    } else {
      // Opening a book without an explicit mode always lands straight in calm prose.
      setReaderMode("read");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [documentId, modeParam, setActiveDocId, setReaderMode]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setChromeVisible(true);
    setError(null);
    const load = async () => {
      if (!isSampleDocument(documentId)) {
        let status = await fetchDocumentStatus(documentId);
        while (alive && status.status !== "ready") {
          if (status.status === "failed") throw new Error(status.error || "Book processing failed.");
          setStatusText(status.stage === "queued" ? "Waiting to process this book…" : `Preparing pages · ${status.progress_percent}%`);
          await new Promise((resolve) => setTimeout(resolve, 1500));
          if (!alive) return [];
          status = await fetchDocumentStatus(documentId);
        }
        if (!alive) return [];
        if (!documents.some((d) => d.id === documentId && d.status === "ready" && d.total_chapters === status.total_chapters)) {
          const current = (await fetchDocuments()).find((d) => d.id === documentId);
          if (current && alive) upsertDocument(current);
        }
      }
      if (!alive) return [];
      setStatusText(`Opening chapter ${chapter + 1}…`);
      return fetchDocumentBlocks(documentId, chapter);
    };
    void load()
      .then((items) => {
        if (!alive) return;
        if (!items.length) throw new Error("No readable text was found in this chapter.");
        setDocumentBlocks(documentId, items);
        const state = useAksharaStore.getState();
        const first = items[0];
        if (first && state.progressByDoc[documentId]?.chapterIndex !== chapter) {
          const total = state.documents.find((d) => d.id === documentId)?.total_chapters ?? 1;
          state.updateProgress(documentId, {
            blockId: first.block_id, chapterIndex: chapter, pageNumber: first.page_number,
            ratio: chapter / Math.max(total, chapter + 1),
          });
        }
        if (items[0] && (!activeBlockId || !items.some((b) => b.block_id === activeBlockId))) {
          setActiveBlockId(items[0].block_id);
        }
      })
      .catch(async (err) => {
        const cached = (await getOfflineBlocks(documentId))?.filter((b) => b.chapter_index === chapter);
        if (!alive) return;
        if (cached && cached.length > 0) {
          setDocumentBlocks(documentId, cached);
          if (cached[0]) setActiveBlockId(cached[0].block_id);
          return;
        }
        setError(err instanceof Error ? err.message : "Failed to load document.");
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [documentId, chapter, retry]);

  const isNight = typography.theme === "night";
  const pageBg =
    typography.theme === "night"
      ? "#111110"
      : typography.theme === "light"
        ? "#FFFFFF"
        : colors.parchment;
  const ink = isNight ? "#F2EFE9" : "#141413";
  const muted = isNight ? "#B2ADA2" : colors.mutedInk;
  const pillBg = isNight ? "rgba(26, 26, 24, 0.94)" : typography.theme === "light" ? "rgba(255, 255, 255, 0.94)" : "rgba(255, 253, 249, 0.94)";
  const subtlePill = isNight ? "#242421" : typography.theme === "light" ? "#F0EEEA" : "#ECE6DA";
  const border = isNight ? "rgba(242,239,233,0.14)" : "rgba(20,20,19,0.1)";

  const activeIdx = Math.max(0, blocks.findIndex((b) => b.block_id === activeBlockId));
  const remainingWords = blocks
    .slice(activeIdx)
    .reduce((sum, blk) => sum + blk.text.trim().split(/\s+/).filter(Boolean).length, 0);
  const minutesLeft = Math.max(1, Math.ceil(remainingWords / 220));
  const showFullPdfLabel = width >= 520;

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: pageBg }}>
      {/* Minimalist Omaread-style Top Chrome: "< Library" + compact title + optional PDF toggle */}
      {chromeVisible && (
        <View
          className="flex-row items-center justify-between gap-2"
          style={{
            paddingHorizontal: isWide ? 24 : 14,
            paddingTop: 8,
            paddingBottom: 8,
            backgroundColor: pageBg,
            borderBottomWidth: 1,
            borderBottomColor: border,
          }}
        >
          <View className="flex-row items-center gap-2" style={{ flex: 1, minWidth: 0 }}>
            <Pressable
              onPress={() => router.replace("/reader")}
              accessibilityRole="button"
              accessibilityLabel="Back to Library"
              style={{
                paddingHorizontal: 10,
                height: 32,
                borderRadius: 999,
                backgroundColor: subtlePill,
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
            >
              <Text style={{ fontFamily: sansFont, fontSize: 12.5, fontWeight: "700", color: ink }}>
                ‹ Library
              </Text>
            </Pressable>

            <Pressable
              className="flex-row items-center gap-1"
              style={{ flex: 1, minWidth: 0, paddingVertical: 4 }}
              accessibilityRole="button"
              accessibilityLabel="Choose chapter"
              disabled={doc.total_chapters <= 1}
              onPress={() => setChapterMenu((visible) => !visible)}
            >
              <Text
                numberOfLines={1}
                style={{
                  flexShrink: 1,
                  fontFamily: sansFont,
                  fontSize: 13,
                  fontWeight: "600",
                  color: muted,
                  minWidth: 0,
                }}
              >
                {doc.title}
              </Text>
              {doc.total_chapters > 1 && <ChevronDownIcon size={13} color={muted} />}
            </Pressable>
          </View>

          <View className="flex-row items-center gap-1.5" style={{ flexShrink: 0 }}>
            {readerMode === "read" && (
              <Pressable
                onPress={() => setPeekOpen((p) => !p)}
                accessibilityRole="button"
                accessibilityLabel={peekOpen ? "Switch to reflow text" : "Original PDF"}
                style={{
                  paddingHorizontal: 11,
                  height: 32,
                  borderRadius: 999,
                  backgroundColor: peekOpen ? ink : subtlePill,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Text
                  style={{
                    fontFamily: sansFont,
                    fontSize: 11.5,
                    fontWeight: "700",
                    color: peekOpen ? pageBg : isNight ? colors.gold : colors.teal,
                  }}
                >
                  {peekOpen ? "Reflow" : showFullPdfLabel ? "Original PDF" : "PDF"}
                </Text>
              </Pressable>
            )}
            {readerMode !== "read" && (
              <Pressable
                onPress={() => setReaderMode("read")}
                accessibilityRole="button"
                accessibilityLabel="Back to reading prose"
                style={{
                  paddingHorizontal: 11,
                  height: 32,
                  borderRadius: 999,
                  backgroundColor: subtlePill,
                  alignItems: "center",
                  justifyContent: "center",
                  flexDirection: "row",
                  gap: 4,
                }}
              >
                <BookOpenIcon size={13} color={ink} />
                <Text style={{ fontFamily: sansFont, fontSize: 11.5, fontWeight: "700", color: ink }}>
                  Read
                </Text>
              </Pressable>
            )}
          </View>
        </View>
      )}

      {chromeVisible && doc.total_chapters > 1 && (
        <View style={{ paddingHorizontal: 16, paddingBottom: 6 }}>
          <View className="flex-row items-center justify-between">
            <Pressable disabled={chapter === 0} onPress={() => setChapter(chapter - 1)} accessibilityRole="button">
              <Text style={{ padding: 8, color: chapter === 0 ? muted : ink }}>‹ Previous</Text>
            </Pressable>
            <Pressable onPress={() => setChapterMenu(!chapterMenu)} accessibilityRole="button">
              <Text style={{ fontWeight: "700", color: ink }}>Chapter {chapter + 1} of {doc.total_chapters} ▾</Text>
            </Pressable>
            <Pressable disabled={chapter + 1 >= doc.total_chapters} onPress={() => setChapter(chapter + 1)} accessibilityRole="button">
              <Text style={{ padding: 8, color: chapter + 1 >= doc.total_chapters ? muted : ink }}>Next ›</Text>
            </Pressable>
          </View>
          {chapterMenu && (
            <ScrollView horizontal contentContainerStyle={{ gap: 6 }}>
              {Array.from({ length: doc.total_chapters }, (_, i) => (
                <Pressable key={i} accessibilityRole="button" accessibilityLabel={`Chapter ${i + 1}`}
                  onPress={() => { setChapter(i); setChapterMenu(false); }}
                  style={{ padding: 10, borderRadius: 10, backgroundColor: i === chapter ? colors.teal : subtlePill }}>
                  <Text style={{ color: i === chapter ? colors.surface : ink }}>{i + 1}</Text>
                </Pressable>
              ))}
            </ScrollView>
          )}
        </View>
      )}
      {/* Main Content */}
      {loading ? (
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 14 }}>
          <AkshuMascot state="thinking" size={76} animated />
          <ActivityIndicator color={colors.teal} />
          <Text style={{ fontFamily: sansFont, fontSize: 13, color: muted }}>{statusText}</Text>
        </View>
      ) : error ? (
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 24, gap: 12 }}>
          <AkshuMascot state="shocked" size={96} animated={false} />
          <Text style={{ fontFamily: sansFont, fontSize: 14, color: colors.terracotta, textAlign: "center" }}>
            {error}
          </Text>
          <Pressable accessibilityRole="button" onPress={() => setRetry((n) => n + 1)}>
            <Text style={{ color: ink, padding: 12 }}>Try again</Text>
          </Pressable>
        </View>
      ) : readerMode === "read" ? (
        <ReflowView
          documentId={documentId}
          documentTitle={doc.title}
          sourceLanguage={doc.detected_language}
          totalChapters={doc.total_chapters}
          author={doc.author}
          blocks={blocks}
          onChromeVisibilityChange={setChromeVisible}
          peekOpen={peekOpen}
          onPeekOpenChange={setPeekOpen}
          searchOpen={searchOpen}
          onSearchOpenChange={setSearchOpen}
        />
      ) : readerMode === "comic" ? (
        <ComicView
          documentId={documentId}
          documentTitle={doc.title}
          chapterIndex={chapter}
          blocks={blocks}
          onOpenBlockInReadMode={(blockId) => {
            setActiveBlockId(blockId);
            setReaderMode("read");
          }}
        />
      ) : (
        <VoiceStage
          documentId={documentId}
          documentTitle={doc.title}
          chapterIndex={chapter}
          blocks={blocks}
          onCiteBlock={(blockId) => {
            setActiveBlockId(blockId);
            setReaderMode("read");
          }}
        />
      )}

      {/* Quiet Bottom Status Row + Slim Dock (flex footer so prose never collides behind it) */}
      <SafeAreaView
        edges={["bottom"]}
        style={{
          backgroundColor: pageBg,
          borderTopWidth: 1,
          borderTopColor: border,
          alignItems: "center",
          paddingHorizontal: 14,
          paddingTop: 6,
          paddingBottom: isWide ? 10 : 8,
          gap: 6,
        }}
      >
        <Text style={{ fontFamily: sansFont, fontSize: 11, fontWeight: "600", color: muted }}>
          Ch. {chapter + 1} · ~{minutesLeft} min left
        </Text>

        <View
          className="flex-row items-center justify-between"
          style={[
            {
              width: "100%",
              maxWidth: 400,
              backgroundColor: pillBg,
              borderRadius: 999,
              paddingHorizontal: 6,
              paddingVertical: 5,
              borderWidth: 1,
              borderColor: border,
              gap: 4,
            },
            TOOLBAR_SHADOW,
          ]}
        >
          <Pressable
            onPress={() => {
              if (readerMode !== "read") setReaderMode("read");
              setSearchOpen(true);
            }}
            accessibilityRole="button"
            accessibilityLabel="Search document"
            style={{
              flex: 1,
              height: 38,
              borderRadius: 19,
              alignItems: "center",
              justifyContent: "center",
              flexDirection: "row",
              gap: 5,
            }}
          >
            <SearchIcon size={15} color={ink} strokeWidth={1.9} />
            <Text style={{ fontFamily: sansFont, fontSize: 11.5, fontWeight: "600", color: ink }}>
              Search
            </Text>
          </Pressable>

          {(
            [
              { id: "listen" as ReaderMode, label: "Podcast", Icon: HeadphonesIcon },
              { id: "comic" as ReaderMode, label: "Comic", Icon: ComicPanelsIcon },
            ] as const
          ).map(({ id: modeId, label, Icon }) => {
            const active = readerMode === modeId;
            return (
              <Pressable
                key={modeId}
                onPress={() => setReaderMode(active ? "read" : modeId)}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                style={{
                  flex: 1,
                  height: 38,
                  borderRadius: 19,
                  backgroundColor: active
                    ? isNight
                      ? "rgba(232,182,85,0.22)"
                      : "#DCE4E0"
                    : "transparent",
                  alignItems: "center",
                  justifyContent: "center",
                  flexDirection: "row",
                  gap: 5,
                }}
              >
                <Icon
                  size={15}
                  color={active ? (isNight ? colors.gold : colors.teal) : ink}
                  strokeWidth={active ? 2.15 : 1.75}
                />
                <Text
                  style={{
                    fontFamily: sansFont,
                    fontSize: 11.5,
                    fontWeight: active ? "700" : "600",
                    color: active ? (isNight ? colors.gold : colors.teal) : ink,
                  }}
                >
                  {label}
                </Text>
              </Pressable>
            );
          })}

          <Pressable
            onPress={() => setAaOpen(true)}
            accessibilityRole="button"
            accessibilityLabel="Typography and theme controls"
            style={{
              width: 48,
              height: 38,
              borderRadius: 19,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: subtlePill,
            }}
          >
            <Text style={{ fontFamily: serifFont, fontSize: 14, fontWeight: "700", color: ink }}>
              AA
            </Text>
          </Pressable>
        </View>
      </SafeAreaView>

      <TypographySheet visible={aaOpen} onClose={() => setAaOpen(false)} />
    </SafeAreaView>
  );
}
