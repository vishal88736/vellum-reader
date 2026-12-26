import { useEffect, useState } from "react";
import { AkshuMascot } from "@akshara/akshu";
import { colors, fontFamilies } from "@akshara/tokens";
import { useLocalSearchParams, useRouter } from "expo-router";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  Text,
  useWindowDimensions,
  View,
  type ViewStyle,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  ArrowLeftIcon,
  BookOpenIcon,
  BookmarkIcon,
  ChevronDownIcon,
  ComicPanelsIcon,
  HeadphonesIcon,
  MoreHorizontalIcon,
} from "@/components/Icons";
import { VoiceStage } from "@/components/audio/VoiceStage";
import { ComicView } from "@/components/comic/ComicView";
import { ReflowView } from "@/components/reader/ReflowView";
import { TypographySheet } from "@/components/reader/TypographySheet";
import { SAMPLE_DOCUMENTS, fetchDocumentBlocks } from "@/lib/api";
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

  const blocks = blocksByDoc[documentId] ?? [];

  useEffect(() => {
    setActiveDocId(documentId);
    recordActivity("read", { docTitle: doc.title });
    if (modeParam === "read" || modeParam === "comic" || modeParam === "listen") {
      setReaderMode(modeParam);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [documentId, modeParam, setActiveDocId, setReaderMode]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(null);
    fetchDocumentBlocks(documentId)
      .then((items) => {
        if (!alive) return;
        setDocumentBlocks(documentId, items);
        if (items[0] && (!activeBlockId || !items.some((b) => b.block_id === activeBlockId))) {
          setActiveBlockId(items[0].block_id);
        }
      })
      .catch(async (err) => {
        const cached = await getOfflineBlocks(documentId);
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
  }, [documentId]);

  const isNight = typography.theme === "night";
  const pageBg =
    typography.theme === "night"
      ? colors.nightBg
      : typography.theme === "light"
        ? colors.surface
        : colors.parchment;
  const ink = isNight ? colors.nightInk : colors.ink;
  const muted = isNight ? "#A8A295" : colors.mutedInk;
  const pillBg = isNight ? "rgba(31, 30, 27, 0.86)" : "rgba(255, 253, 249, 0.88)";
  const subtlePill = isNight ? "#2A2823" : "#ECE6DA";
  const border = isNight ? "rgba(234,228,215,0.1)" : "rgba(26,25,22,0.08)";

  const activeBlock = blocks.find((b) => b.block_id === activeBlockId) ?? blocks[0] ?? null;
  const currentPage = activeBlock?.page_number ?? doc.current_page ?? 1;

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: pageBg }}>
      {/* Minimalist Top Chrome matching screenshot 19-46-55 / 19-46-59 */}
      {chromeVisible && (
        <View
          className="flex-row items-center justify-between gap-2"
          style={{
            paddingHorizontal: isWide ? 24 : 14,
            paddingTop: 6,
            paddingBottom: 8,
            backgroundColor: pageBg,
          }}
        >
          {/* Left: Back chevron + page indicator + truncated title */}
          <View className="flex-row items-center gap-2" style={{ flex: 1, minWidth: 0 }}>
            <Pressable
              onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))}
              accessibilityRole="button"
              accessibilityLabel="Back to Today"
              style={{
                width: 34,
                height: 34,
                borderRadius: 17,
                backgroundColor: subtlePill,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <ArrowLeftIcon size={17} color={ink} />
            </Pressable>

            <View className="flex-row items-center gap-1" style={{ flexShrink: 0 }}>
              <Text style={{ fontFamily: sansFont, fontSize: 12.5, fontWeight: "600", color: ink }}>
                {currentPage} / {Math.max(1, doc.total_pages)}
              </Text>
              <ChevronDownIcon size={13} color={muted} />
            </View>

            <Text
              numberOfLines={1}
              style={{
                flex: 1,
                fontFamily: sansFont,
                fontSize: 12.5,
                fontWeight: "500",
                color: muted,
                minWidth: 0,
              }}
            >
              {doc.title}
            </Text>
          </View>

          {/* Right: PDF/Text toggle pill + overflow (...) */}
          <View className="flex-row items-center gap-1.5" style={{ flexShrink: 0 }}>
            {readerMode === "read" && (
              <Pressable
                onPress={() => setPeekOpen((p) => !p)}
                accessibilityRole="button"
                accessibilityLabel={peekOpen ? "Switch to reflow text" : "Peek original PDF page"}
                style={{
                  paddingHorizontal: 12,
                  height: 32,
                  borderRadius: 16,
                  backgroundColor: peekOpen ? colors.ink : subtlePill,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Text
                  style={{
                    fontFamily: sansFont,
                    fontSize: 12,
                    fontWeight: "700",
                    color: peekOpen ? colors.surface : colors.teal,
                  }}
                >
                  {peekOpen ? "Text" : "PDF"}
                </Text>
              </Pressable>
            )}

            <Pressable
              onPress={() => setAaOpen(true)}
              accessibilityRole="button"
              accessibilityLabel="Typography and theme settings"
              style={{
                width: 32,
                height: 32,
                borderRadius: 16,
                backgroundColor: subtlePill,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <MoreHorizontalIcon size={18} color={ink} />
            </Pressable>
          </View>
        </View>
      )}

      {/* Main Content */}
      {loading ? (
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 14 }}>
          <AkshuMascot state="thinking" size={76} animated />
          <ActivityIndicator color={colors.teal} />
          <Text style={{ fontFamily: sansFont, fontSize: 13, color: muted }}>Reflowing document…</Text>
        </View>
      ) : error ? (
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 24, gap: 12 }}>
          <AkshuMascot state="shocked" size={96} animated={false} />
          <Text style={{ fontFamily: sansFont, fontSize: 14, color: colors.terracotta, textAlign: "center" }}>
            {error}
          </Text>
        </View>
      ) : readerMode === "read" ? (
        <ReflowView
          documentId={documentId}
          documentTitle={doc.title}
          sourceLanguage={doc.detected_language}
          author={doc.author}
          blocks={blocks}
          onChromeVisibilityChange={setChromeVisible}
          peekOpen={peekOpen}
          onPeekOpenChange={setPeekOpen}
        />
      ) : readerMode === "comic" ? (
        <ComicView
          documentId={documentId}
          documentTitle={doc.title}
          chapterIndex={0}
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
          chapterIndex={0}
          blocks={blocks}
          onCiteBlock={(blockId) => {
            setActiveBlockId(blockId);
            setReaderMode("read");
          }}
        />
      )}

      {/* Floating Frosted 5-Icon Bottom Reader Toolbar matching screenshot 19-46-55 */}
      <SafeAreaView
        edges={["bottom"]}
        pointerEvents="box-none"
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          bottom: 0,
          alignItems: "center",
          paddingHorizontal: 18,
          paddingBottom: isWide ? 16 : 8,
        }}
      >
        <View
          className="flex-row items-center justify-between"
          style={[
            {
              width: "100%",
              maxWidth: 420,
              backgroundColor: pillBg,
              borderRadius: 999,
              paddingHorizontal: 8,
              paddingVertical: 6,
              borderWidth: 1,
              borderColor: border,
            },
            TOOLBAR_SHADOW,
          ]}
        >
          {(
            [
              { id: "read" as ReaderMode, label: "Read", Icon: BookOpenIcon },
              { id: "comic" as ReaderMode, label: "Comic", Icon: ComicPanelsIcon },
              { id: "listen" as ReaderMode, label: "Listen", Icon: HeadphonesIcon },
            ] as const
          ).map(({ id: modeId, label, Icon }) => {
            const active = readerMode === modeId;
            return (
              <Pressable
                key={modeId}
                onPress={() => setReaderMode(modeId)}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                style={{
                  flex: 1,
                  height: 40,
                  borderRadius: 20,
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
                  size={17}
                  color={active ? (isNight ? colors.gold : colors.teal) : ink}
                  strokeWidth={active ? 2.15 : 1.75}
                />
                <Text
                  style={{
                    fontFamily: sansFont,
                    fontSize: 11.5,
                    fontWeight: active ? "700" : "500",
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
            accessibilityLabel="Typography settings"
            style={{
              width: 44,
              height: 40,
              borderRadius: 20,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Text style={{ fontFamily: serifFont, fontSize: 15, fontWeight: "700", color: ink }}>
              AA
            </Text>
          </Pressable>

          <Pressable
            onPress={() => router.push("/vault")}
            accessibilityRole="button"
            accessibilityLabel="Open Vocabulary Vault"
            style={{
              width: 42,
              height: 40,
              borderRadius: 20,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <BookmarkIcon size={17} color={ink} strokeWidth={1.75} />
          </Pressable>
        </View>
      </SafeAreaView>

      <TypographySheet visible={aaOpen} onClose={() => setAaOpen(false)} />
    </SafeAreaView>
  );
}
