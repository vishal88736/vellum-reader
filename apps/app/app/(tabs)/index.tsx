import { useCallback, useEffect, useMemo, useState } from "react";
import type { DocumentSummary } from "@akshara/schema";
import { colors } from "@akshara/tokens";
import * as DocumentPicker from "expo-document-picker";
import { useRouter } from "expo-router";
import {
  Image,
  Platform,
  Pressable,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  ArrowRightIcon,
  BookmarkIcon,
  ComicPanelsIcon,
  ExpandIcon,
  GlobeIcon,
  HeadphonesIcon,
  UploadIcon,
} from "@/components/Icons";
import {
  AksharaBrand,
  BotanicalSprig,
  DynamicBookCover,
  STORYBOOK_ASSETS,
  paperBlendStyle,
  sansFont,
  serifFont,
} from "@/components/StorybookArt";
import {
  SAMPLE_DOCUMENTS,
  fetchBookForOffline,
  fetchDocuments,
  uploadDocumentFile,
} from "@/lib/api";
import { monitorUpload } from "@/lib/ingestion";
import { useAksharaStore, type ReaderMode } from "@/lib/store";
import {
  downloadDocumentForOffline,
  getStorageQuotaSnapshot,
  removeOfflineDocument,
} from "@/services/offlineCache";

export default function HomeScreen() {
  const { width } = useWindowDimensions();
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);
  const isWide = hydrated && width >= 768;
  const router = useRouter();

  const documents = useAksharaStore((s) => s.documents);
  const setDocuments = useAksharaStore((s) => s.setDocuments);
  const upsertDocument = useAksharaStore((s) => s.upsertDocument);
  const setActiveDocId = useAksharaStore((s) => s.setActiveDocId);
  const setReaderMode = useAksharaStore((s) => s.setReaderMode);
  const uploadJob = useAksharaStore((s) => s.uploadJob);
  const setUploadJob = useAksharaStore((s) => s.setUploadJob);
  const resetUploadJob = useAksharaStore((s) => s.resetUploadJob);
  const offlineDocIds = useAksharaStore((s) => s.offlineDocIds);
  const setOfflineDocIds = useAksharaStore((s) => s.setOfflineDocIds);
  const markDocOffline = useAksharaStore((s) => s.markDocOffline);
  const progressByDoc = useAksharaStore((s) => s.progressByDoc);
  const recordActivity = useAksharaStore((s) => s.recordActivity);

  useEffect(() => {
    const snap = getStorageQuotaSnapshot();
    setOfflineDocIds(snap.packs.map((p) => p.documentId));
  }, [setOfflineDocIds]);

  const loadLibrary = useCallback(async () => {
    const live = await fetchDocuments();
    if (live.length > 0) setDocuments(live);
  }, [setDocuments]);

  useEffect(() => {
    void loadLibrary();
  }, [loadLibrary]);

  const shelfDocs = useMemo(() => {
    const seen = new Set<string>();
    const combined: DocumentSummary[] = [];
    for (const d of [...documents, ...SAMPLE_DOCUMENTS]) {
      if (seen.has(d.id)) continue;
      seen.add(d.id);
      combined.push(d);
    }
    return combined;
  }, [documents]);

  const primaryDoc = shelfDocs[0] ?? SAMPLE_DOCUMENTS[0]!;

  const openDocument = (doc: DocumentSummary, mode: ReaderMode = "read") => {
    setActiveDocId(doc.id);
    setReaderMode(mode);
    recordActivity("read", { docTitle: doc.title });
    router.push(`/doc/${doc.id}?mode=${mode}`);
  };

  const toggleOfflinePack = async (doc: DocumentSummary) => {
    const cached = offlineDocIds.includes(doc.id);
    if (cached) {
      await removeOfflineDocument(doc.id);
      markDocOffline(doc.id, false);
      return;
    }
    const blocks = await fetchBookForOffline(doc).catch(() => null);
    if (!blocks) {
      setUploadJob({
        active: true,
        documentId: doc.id,
        fileName: doc.title,
        stage: "failed",
        progressPercent: 0,
        error: "Unable to download the complete book. Check your connection and retry.",
      });
      return;
    }
    await downloadDocumentForOffline(doc, blocks);
    markDocOffline(doc.id, true);
  };

  const handleUpload = async () => {
    const result = await DocumentPicker.getDocumentAsync({
      type: ["application/pdf", "application/epub+zip", "image/*"],
      copyToCacheDirectory: true,
    });
    if (result.canceled || !result.assets[0]) return;
    const asset = result.assets[0];
    setUploadJob({
      active: true,
      documentId: null,
      fileName: asset.name,
      stage: "queued",
      progressPercent: 10,
      error: null,
    });
    try {
      const res = await uploadDocumentFile({
        uri: asset.uri,
        name: asset.name,
        mimeType: asset.mimeType,
        file: (asset as unknown as { file?: File }).file,
      });
      setUploadJob({ documentId: res.document_id, stage: res.stage, progressPercent: 25 });
      upsertDocument({
        ...res.document,
        stage: res.stage,
        progress: 0,
        current_chapter: 0,
        current_page: 1,
        total_chapters: 1,
        total_blocks: 0,
      });
      await monitorUpload(res.document_id);
      router.push(`/doc/${res.document_id}?mode=read`);
    } catch (err) {
      setUploadJob({
        stage: "failed",
        progressPercent: 0,
        error: err instanceof Error ? err.message : "Upload failed. Please try again.",
      });
    }
  };

  const features = [
    {
      id: "zoom",
      title: "Zoom & Read",
      desc: "Focus on the details with clear, single-column reflow reading.",
      onPress: () => openDocument(primaryDoc, "read"),
      visual: (
        <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: colors.sageWash, alignItems: "center", justifyContent: "center", borderWidth: 1.5, borderColor: "#B7D0B5" }}>
          <ExpandIcon size={26} color={colors.forest} strokeWidth={2} />
        </View>
      ),
    },
    {
      id: "translate",
      title: "Translate",
      desc: "Read in 23 Indian languages with natural inline translations.",
      onPress: () => openDocument(primaryDoc, "read"),
      visual: (
        <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: "#FBF1D4", alignItems: "center", justifyContent: "center", borderWidth: 1.5, borderColor: "#E5C97B" }}>
          <GlobeIcon size={26} color={colors.espresso} strokeWidth={2} />
        </View>
      ),
    },
    {
      id: "akshu",
      title: "Ask Akshu",
      desc: "Get grounded answers, symbol decoding, and reading help.",
      onPress: () => openDocument(primaryDoc, "read"),
      visual: (
        <Image
          source={STORYBOOK_ASSETS.akshuBear}
          style={[{ width: 72, height: 72, borderRadius: 36 }, paperBlendStyle as object]}
          resizeMode="contain"
        />
      ),
    },
    {
      id: "podcast",
      title: "Podcast",
      desc: "Listen to narrated chapters and two-host audio discussions.",
      onPress: () => openDocument(primaryDoc, "listen"),
      visual: (
        <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: colors.sageWash, alignItems: "center", justifyContent: "center", borderWidth: 1.5, borderColor: "#B7D0B5" }}>
          <HeadphonesIcon size={26} color={colors.forest} strokeWidth={2} />
        </View>
      ),
    },
    {
      id: "comic",
      title: "Comic",
      desc: "Follow chapters as illustrated panels with translatable bubbles.",
      onPress: () => openDocument(primaryDoc, "comic"),
      visual: (
        <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: "#F6E7DC", alignItems: "center", justifyContent: "center", borderWidth: 1.5, borderColor: "#E4C1AD" }}>
          <ComicPanelsIcon size={26} color={colors.terracotta} strokeWidth={2} />
        </View>
      ),
    },
    {
      id: "marks",
      title: "Marks & Recall",
      desc: "Collect highlights, notes, and vocabulary with spaced review.",
      onPress: () => router.navigate("/vault"),
      visual: (
        <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: "#F3EEDB", alignItems: "center", justifyContent: "center", borderWidth: 1.5, borderColor: "#D6C9A5" }}>
          <BookmarkIcon size={25} color={colors.forest} strokeWidth={2} />
        </View>
      ),
    },
  ];

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: colors.parchment }}>
      <ScrollView contentContainerStyle={{ paddingBottom: isWide ? 0 : 96 }}>
        {/* === HERO MEADOW BANNER (Exact Storybook Forest Layout) === */}
        <View
          style={{
            width: "100%",
            minHeight: isWide ? 520 : 380,
            backgroundColor: colors.parchment,
            position: "relative",
            overflow: "hidden",
            alignItems: "center",
            borderBottomWidth: 1,
            borderBottomColor: "#E5DEC9",
          }}
        >
          <Image
            source={STORYBOOK_ASSETS.heroMeadow}
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              bottom: 0,
              width: "100%",
              height: isWide ? "100%" : 290,
            }}
            resizeMode="cover"
          />

          {/* Smooth vertical fade so the forest trees and lanterns melt cleanly into cream (zero hard seam) */}
          <View
            pointerEvents="none"
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              right: 0,
              height: isWide ? "66%" : "72%",
              ...(Platform.OS === "web"
                ? ({
                    backgroundImage:
                      "linear-gradient(to bottom, rgba(250,246,238,0.88) 0%, rgba(250,246,238,0.52) 48%, rgba(250,246,238,0) 100%)",
                  } as Record<string, unknown>)
                : { backgroundColor: "rgba(250, 246, 238, 0.45)" }),
            }}
          />

          <View
            style={{
              width: "100%",
              maxWidth: 880,
              paddingTop: isWide ? 48 : 26,
              paddingHorizontal: 20,
              paddingBottom: isWide ? 190 : 185,
              alignItems: "center",
              gap: isWide ? 14 : 10,
            }}
          >
            <AksharaBrand size={isWide ? "hero" : "md"} />

            <Text
              style={{
                fontFamily: serifFont,
                fontSize: isWide ? 24 : 18,
                color: colors.espresso,
                textAlign: "center",
              }}
            >
              Where every page feels like home.
            </Text>

            <View className="flex-row flex-wrap items-center justify-center gap-3" style={{ marginTop: 8 }}>
              <Pressable
                onPress={() => openDocument(primaryDoc, "read")}
                accessibilityRole="button"
                accessibilityLabel="Start Reading"
                className="flex-row items-center gap-2"
                style={{
                  backgroundColor: colors.forest,
                  paddingHorizontal: isWide ? 26 : 20,
                  paddingVertical: isWide ? 13 : 11,
                  borderRadius: 999,
                  borderWidth: 1.5,
                  borderColor: colors.forestDark,
                }}
              >
                <Text style={{ fontFamily: sansFont, fontSize: isWide ? 15 : 14, fontWeight: "700", color: "#FFFDF8" }}>
                  Start Reading
                </Text>
                <ArrowRightIcon size={16} color="#FFFDF8" />
              </Pressable>

              <Pressable
                onPress={() => void handleUpload()}
                accessibilityRole="button"
                accessibilityLabel="Upload PDF"
                className="flex-row items-center gap-2"
                style={{
                  backgroundColor: "rgba(255, 253, 248, 0.94)",
                  paddingHorizontal: isWide ? 24 : 18,
                  paddingVertical: isWide ? 13 : 11,
                  borderRadius: 999,
                  borderWidth: 1.5,
                  borderColor: colors.forest,
                }}
              >
                <UploadIcon size={16} color={colors.forest} />
                <Text style={{ fontFamily: sansFont, fontSize: isWide ? 15 : 14, fontWeight: "700", color: colors.espresso }}>
                  Upload PDF
                </Text>
              </Pressable>
            </View>
          </View>
        </View>

        {/* Active upload feedback if user uploads straight from Home */}
        {uploadJob.active && (
          <View style={{ paddingHorizontal: 20, paddingTop: 20, alignItems: "center" }}>
            <View
              style={{
                width: "100%",
                maxWidth: 680,
                backgroundColor: colors.surface,
                borderRadius: 18,
                borderWidth: 1,
                borderColor: colors.borderSoft,
                padding: 16,
                gap: 8,
              }}
            >
              <View className="flex-row items-center justify-between gap-2">
                <Text style={{ fontFamily: serifFont, fontSize: 16, fontWeight: "700", color: colors.espresso }}>
                  {uploadJob.fileName}
                </Text>
                <Text style={{ fontFamily: sansFont, fontSize: 12, fontWeight: "700", color: uploadJob.stage === "failed" ? colors.terracotta : colors.forest }}>
                  {uploadJob.stage === "failed" ? "Failed" : `${uploadJob.progressPercent}%`}
                </Text>
              </View>
              <Text style={{ fontFamily: sansFont, fontSize: 12.5, color: uploadJob.error ? colors.terracotta : colors.mutedInk }}>
                {uploadJob.error || `Preparing your book (${uploadJob.stage.replace(/_/g, " ")})…`}
              </Text>
              <View style={{ height: 6, borderRadius: 999, backgroundColor: colors.cardBg, overflow: "hidden" }}>
                <View
                  style={{
                    width: `${Math.max(8, uploadJob.progressPercent)}%`,
                    height: "100%",
                    backgroundColor: uploadJob.stage === "failed" ? colors.terracotta : colors.forest,
                    borderRadius: 999,
                  }}
                />
              </View>
              {uploadJob.stage === "failed" && (
                <Pressable onPress={resetUploadJob} style={{ alignSelf: "flex-end" }}>
                  <Text style={{ fontFamily: sansFont, fontSize: 12, fontWeight: "700", color: colors.forest }}>Dismiss</Text>
                </Pressable>
              )}
            </View>
          </View>
        )}

        {/* === ONE BOOK, MANY WAYS TO READ === */}
        <View style={{ paddingHorizontal: isWide ? 40 : 20, paddingVertical: isWide ? 44 : 28, alignItems: "center" }}>
          <View style={{ width: "100%", maxWidth: 1080, gap: isWide ? 28 : 20 }}>
            <View className="flex-row items-center justify-center gap-2.5">
              <BotanicalSprig size={20} flip />
              <Text
                style={{
                  fontFamily: serifFont,
                  fontSize: isWide ? 32 : 24,
                  fontWeight: "700",
                  color: colors.espresso,
                  textAlign: "center",
                }}
              >
                One book, many ways to read
              </Text>
              <BotanicalSprig size={20} />
            </View>

            <View
              style={{
                flexDirection: "row",
                flexWrap: "wrap",
                justifyContent: "space-between",
                rowGap: 20,
              }}
            >
              {features.map((feat) => (
                <Pressable
                  key={feat.id}
                  onPress={feat.onPress}
                  accessibilityRole="button"
                  style={{
                    width: isWide ? "31.5%" : "48%",
                    backgroundColor: colors.surface,
                    borderRadius: 18,
                    borderWidth: 1,
                    borderColor: "#E6DEC9",
                    paddingHorizontal: 14,
                    paddingVertical: 18,
                    alignItems: "center",
                    gap: 8,
                  }}
                >
                  {feat.visual}
                  <Text
                    style={{
                      fontFamily: serifFont,
                      fontSize: isWide ? 20 : 16.5,
                      fontWeight: "700",
                      color: colors.espresso,
                      textAlign: "center",
                    }}
                  >
                    {feat.title}
                  </Text>
                  <Text
                    style={{
                      fontFamily: sansFont,
                      fontSize: isWide ? 13 : 11.5,
                      lineHeight: isWide ? 18 : 16,
                      color: colors.mutedInk,
                      textAlign: "center",
                    }}
                  >
                    {feat.desc}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        </View>

        {/* === EXPLORE THE LIBRARY (100% Dynamic book-wise hardcover covers) === */}
        <View
          style={{
            backgroundColor: "#F6F1E5",
            borderTopWidth: 1,
            borderTopColor: "#E5DEC9",
            paddingHorizontal: isWide ? 40 : 20,
            paddingVertical: isWide ? 40 : 28,
            alignItems: "center",
          }}
        >
          <View style={{ width: "100%", maxWidth: 1080, gap: 20 }}>
            <View className="flex-row items-center justify-between gap-2">
              <View className="flex-row items-center gap-2">
                <Text
                  style={{
                    fontFamily: serifFont,
                    fontSize: isWide ? 28 : 22,
                    fontWeight: "700",
                    color: colors.espresso,
                  }}
                >
                  Explore the library
                </Text>
                <BotanicalSprig size={18} />
              </View>
              <Pressable onPress={() => router.navigate("/reader")} className="flex-row items-center gap-1">
                <Text style={{ fontFamily: sansFont, fontSize: 13.5, fontWeight: "700", color: colors.forest }}>
                  View library
                </Text>
                <ArrowRightIcon size={14} color={colors.forest} />
              </Pressable>
            </View>

            <View
              style={{
                flexDirection: "row",
                flexWrap: "wrap",
                gap: isWide ? 22 : 14,
              }}
            >
              {shelfDocs.slice(0, isWide ? 5 : 4).map((doc) => {
                const persisted = progressByDoc[doc.id];
                const pct = Math.round(Math.max(0, Math.min(1, persisted?.ratio ?? doc.progress ?? 0)) * 100);
                const cached = offlineDocIds.includes(doc.id);
                const coverW = isWide ? 164 : Math.floor((width - 54) / 2);
                const coverH = Math.round(coverW * 1.32);

                return (
                  <Pressable
                    key={doc.id}
                    onPress={() => openDocument(doc, "read")}
                    accessibilityRole="button"
                    accessibilityLabel={`Open ${doc.title}`}
                    style={{ width: coverW, gap: 8 }}
                  >
                    <DynamicBookCover
                      doc={doc}
                      width={coverW}
                      height={coverH}
                      showBookmark
                      isBookmarked={cached}
                      onBookmarkPress={() => void toggleOfflinePack(doc)}
                    />
                    <View style={{ gap: 2 }}>
                      <Text numberOfLines={1} style={{ fontFamily: serifFont, fontSize: 14.5, fontWeight: "700", color: colors.espresso }}>
                        {doc.title}
                      </Text>
                      <Text numberOfLines={1} style={{ fontFamily: sansFont, fontSize: 11.5, color: colors.mutedInk }}>
                        {doc.author}
                      </Text>
                      <View className="flex-row items-center gap-2" style={{ marginTop: 3 }}>
                        <View style={{ flex: 1, height: 5, borderRadius: 999, backgroundColor: "#E0D8C5", overflow: "hidden" }}>
                          <View style={{ width: `${pct}%`, height: "100%", backgroundColor: colors.forest, borderRadius: 999 }} />
                        </View>
                        <Text style={{ fontFamily: sansFont, fontSize: 10.5, fontWeight: "700", color: colors.mutedInk }}>
                          {pct}%
                        </Text>
                      </View>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>

        {/* === DEEP FOREST FOOTER === */}
        {isWide && (
          <View
            style={{
              backgroundColor: colors.forest,
              paddingHorizontal: 40,
              paddingVertical: 22,
              alignItems: "center",
            }}
          >
            <View className="flex-row items-center justify-between" style={{ width: "100%", maxWidth: 1080 }}>
              <View style={{ gap: 2 }}>
                <AksharaBrand size="sm" light />
                <Text style={{ fontFamily: sansFont, fontSize: 11.5, color: "#DCE9DC" }}>
                  Where every page feels like home.
                </Text>
              </View>
              <View className="flex-row items-center gap-6">
                <Pressable onPress={() => router.navigate("/reader")}>
                  <Text style={{ fontFamily: sansFont, fontSize: 13, fontWeight: "600", color: "#FFFDF8" }}>Library</Text>
                </Pressable>
                <Pressable onPress={() => router.navigate("/audio")}>
                  <Text style={{ fontFamily: sansFont, fontSize: 13, fontWeight: "600", color: "#FFFDF8" }}>Audio</Text>
                </Pressable>
                <Pressable onPress={() => router.navigate("/vault")}>
                  <Text style={{ fontFamily: sansFont, fontSize: 13, fontWeight: "600", color: "#FFFDF8" }}>Marks</Text>
                </Pressable>
              </View>
            </View>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
