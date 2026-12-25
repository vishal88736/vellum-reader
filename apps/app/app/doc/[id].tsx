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
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ArrowLeftIcon, EyeIcon } from "@/components/Icons";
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

const MODES: Array<{ id: ReaderMode; label: string }> = [
  { id: "read", label: "Read" },
  { id: "comic", label: "Comic" },
  { id: "listen", label: "Listen" },
];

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
    if (modeParam === "read" || modeParam === "comic" || modeParam === "listen") {
      setReaderMode(modeParam);
    }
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
  const chromeBg = isNight ? colors.nightSurface : colors.parchment;
  const ink = isNight ? colors.nightInk : colors.ink;
  const muted = isNight ? "#A8A295" : colors.mutedInk;
  const border = isNight ? "#33312C" : "#DFD6C5";
  const pillTrack = isNight ? colors.nightBg : colors.cardBg;

  const badgeState = readerMode === "listen" ? "speaking" : "reading";

  return (
    <SafeAreaView edges={["top", "bottom"]} style={{ flex: 1, backgroundColor: pageBg }}>
      {/* Top Bar: back + Akshu 32px reading badge + 3-way Mode Pill + AA/Peek */}
      {chromeVisible && (
        <View
          className="flex-row items-center justify-between gap-2"
          style={{
            backgroundColor: chromeBg,
            borderBottomWidth: 1,
            borderBottomColor: border,
            paddingHorizontal: isWide ? 20 : 12,
            paddingVertical: 10,
          }}
        >
          {/* Left: Back + Akshu 32px reading badge */}
          <View className="flex-row items-center gap-2">
            <Pressable
              onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))}
              accessibilityRole="button"
              accessibilityLabel="Back to library"
              style={{
                width: 34,
                height: 34,
                borderRadius: 17,
                backgroundColor: pillTrack,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <ArrowLeftIcon size={18} color={ink} />
            </Pressable>
            <AkshuMascot state={badgeState} size={32} animated={false} speakingLevel={0.65} />
          </View>

          {/* Center: Signature 3-way segmented Mode Pill */}
          <View
            className="flex-row items-center"
            style={{
              backgroundColor: pillTrack,
              borderRadius: 999,
              padding: 3,
              borderWidth: 1,
              borderColor: border,
            }}
          >
            {MODES.map((m) => {
              const active = readerMode === m.id;
              return (
                <Pressable
                  key={m.id}
                  onPress={() => setReaderMode(m.id)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                  style={{
                    paddingHorizontal: isWide ? 18 : 13,
                    paddingVertical: 6,
                    borderRadius: 999,
                    backgroundColor: active ? colors.teal : "transparent",
                  }}
                >
                  <Text
                    style={{
                      fontFamily: sansFont,
                      fontSize: 12,
                      fontWeight: "700",
                      color: active ? colors.surface : muted,
                    }}
                  >
                    {m.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Right: AA + Peek Original Page */}
          <View className="flex-row items-center gap-1.5">
            {readerMode === "read" && (
              <Pressable
                onPress={() => setPeekOpen((p) => !p)}
                accessibilityRole="button"
                accessibilityLabel="Peek original page"
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 17,
                  backgroundColor: peekOpen ? colors.gold : pillTrack,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <EyeIcon size={16} color={peekOpen ? colors.ink : ink} />
              </Pressable>
            )}
            <Pressable
              onPress={() => setAaOpen(true)}
              accessibilityRole="button"
              accessibilityLabel="Typography and theme settings"
              style={{
                paddingHorizontal: 10,
                height: 34,
                borderRadius: 17,
                backgroundColor: pillTrack,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Text style={{ fontFamily: serifFont, fontSize: 14, fontWeight: "700", color: ink }}>
                AA
              </Text>
            </Pressable>
          </View>
        </View>
      )}

      {/* Body */}
      {loading ? (
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 12 }}>
          <ActivityIndicator color={colors.teal} />
          <Text style={{ fontFamily: sansFont, fontSize: 13, color: muted }}>Loading document…</Text>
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

      <TypographySheet visible={aaOpen} onClose={() => setAaOpen(false)} />
    </SafeAreaView>
  );
}
