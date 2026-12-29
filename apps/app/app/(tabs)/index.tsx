import { AccountBar } from "@/components/AccountGate";
import { Art, ForestHero, cream, featureArt, storyArt } from "@/components/Forest";
import { storyDocuments } from "@/lib/stories";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { DocumentSummary } from "@akshara/schema";
import { colors } from "@akshara/tokens";
import * as DocumentPicker from "expo-document-picker";
import { useRouter, useLocalSearchParams } from "expo-router";
import { Share, Pressable, ScrollView, Text, useWindowDimensions, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ArrowRightIcon } from "@/components/Icons";
import { AksharaBrand, BotanicalSprig, DynamicBookCover, sansFont, serifFont } from "@/components/StorybookArt";
import { SAMPLE_DOCUMENTS, fetchBookForOffline, fetchDocuments, uploadDocumentFile } from "@/lib/api";
import { monitorUpload } from "@/lib/ingestion";
import { useAksharaStore, type ReaderMode } from "@/lib/store";
import { downloadDocumentForOffline, getStorageQuotaSnapshot, removeOfflineDocument } from "@/services/offlineCache";

export default function HomeScreen() {
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);
  const width = hydrated ? screenWidth : 390;
  const isWide = width >= 768;
  const router = useRouter();

  const hidden = useAksharaStore(s=>s.hiddenSamples);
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
      if (seen.has(d.id) || hidden.includes(d.id)) continue;
      seen.add(d.id);
      combined.push(d);
    }
    return combined;
  }, [documents, hidden]);

  const primaryDoc = shelfDocs[0];

  const openDocument = (doc: DocumentSummary | undefined, mode: ReaderMode = "read", tool = "") => {
    if (!doc) return router.navigate("/reader");
    setActiveDocId(doc.id);
    setReaderMode(mode);
    recordActivity("read", { docTitle: doc.title });
    router.push(`/doc/${doc.id}?mode=${mode}&tool=${tool}`);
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
    [
      "Zoom & Read",
      "Focus on the details with clear, flexible reading.",
      () => openDocument(primaryDoc, "read", "zoom"),
    ],
    [
      "Translate",
      "Read in your language with natural, accurate translations.",
      () => openDocument(primaryDoc, "read", "translate"),
    ],
    [
      "Ask Akshu",
      "Get clear answers, explanations, and reading help from Akshu.",
      () => openDocument(primaryDoc, "read", "ask"),
    ],
    ["Podcast", "Listen to books and stories anytime, anywhere.", () => openDocument(primaryDoc, "listen")],
    ["Comic", "Turn stories into beautiful, easy-to-follow comics.", () => openDocument(primaryDoc, "comic")],
    [
      "Simulations",
      "Explore key ideas with interactive, hands-on simulations.",
      () => openDocument(primaryDoc, "read", "simulate"),
    ],
  ] as const;
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const offsets = useRef<Record<string, number>>({});
  const { section, visit } = useLocalSearchParams<{ section?: string; visit?: string }>();
  useEffect(() => {
    if (section) scroll.current?.scrollTo({ y: offsets.current[section] ?? 0 });
  }, [section, visit]);
  const inner = isWide ? Math.min(Math.floor(width * .94), 1680) : width - 40;
  // Keep the illustrated scene in proportion on both wide and short windows.
  const heroWidth = isWide ? inner : width;
  const cropSky = isWide ? Math.max(0, Math.min(heroWidth * .012, heroWidth * .505 + 112 - screenHeight)) : 0;
  const shelfColumns = Math.max(1, Math.min(shelfDocs.length, width >= 940 ? 5 : isWide ? 4 : width >= 540 ? 3 : 2));
  const horizontalBooks = isWide && inner / shelfColumns >= 310;
  const shelfGap = isWide ? 22 : 14;
  const [invite, setInvite] = useState(false);
  const invitation =
    "Join me for an Akshara reading club! Let’s pick a story and share the moment that made us smile.";
  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: cream }}>
      <ScrollView ref={scroll} contentContainerStyle={{ paddingBottom: isWide ? 0 : 96 }}>
        <AccountBar />
        <View style={{ alignSelf: "center", width: heroWidth, borderRadius: isWide ? 18 : 0, overflow: "hidden" }}>
          <View style={{marginTop:-cropSky}}>
          <ForestHero
            width={heroWidth}
            start={() => openDocument(primaryDoc)}
            explore={() => router.navigate("/reader")}
            upload={isWide ? undefined : handleUpload}
          />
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
                <Text
                  style={{
                    fontFamily: sansFont,
                    fontSize: 12,
                    fontWeight: "700",
                    color: uploadJob.stage === "failed" ? colors.terracotta : colors.forest,
                  }}
                >
                  {uploadJob.stage === "failed" ? "Failed" : `${uploadJob.progressPercent}%`}
                </Text>
              </View>
              <Text
                style={{
                  fontFamily: sansFont,
                  fontSize: 12.5,
                  color: uploadJob.error ? colors.terracotta : colors.mutedInk,
                }}
              >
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
                  <Text style={{ fontFamily: sansFont, fontSize: 12, fontWeight: "700", color: colors.forest }}>
                    Dismiss
                  </Text>
                </Pressable>
              )}
            </View>
          </View>
        )}

        {/* === ONE BOOK, MANY WAYS TO READ === */}
        <View
          onLayout={(e) => (offsets.current.about = e.nativeEvent.layout.y)}
          style={{ paddingHorizontal: isWide ? 0 : 20, paddingVertical: isWide ? 32 : 28, alignItems: "center" }}
        >
          <View style={{ width: "100%", maxWidth: inner, gap: isWide ? 28 : 20 }}>
            <View className="flex-row items-center justify-center gap-2.5">
              <BotanicalSprig size={20} flip />
              <Text
                style={{
                  fontFamily: serifFont,
                  fontSize: isWide ? 29 : Math.min(width * 0.05, 24),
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
              {features.map(([title, desc, onPress], index) => (
                <Pressable
                  key={title}
                  onPress={onPress}
                  accessibilityRole="button"
                  style={{
                    width: isWide ? "33.33%" : "50%",
                    borderLeftWidth: index % (isWide ? 3 : 2) ? 1 : 0,
                    borderColor: "#e5ddcb",
                    paddingHorizontal: isWide ? 22 : 8,
                    alignItems: "center",
                    gap: 8,
                  }}
                >
                  <Art
                    sheet="stories"
                    rect={featureArt[index]!}
                    width={Math.min((inner / (isWide ? 3 : 2)) * 0.76, 170)}
                    height={Math.min((inner / (isWide ? 3 : 2)) * 0.33, 74)}
                  />
                  <Text
                    style={{
                      fontFamily: serifFont,
                      fontSize: isWide ? 21 : 18,
                      fontWeight: "700",
                      color: colors.espresso,
                      textAlign: "center",
                    }}
                  >
                    {title}
                  </Text>
                  <Text
                    style={{
                      fontFamily: serifFont,
                      fontSize: isWide ? 16 : 14,
                      lineHeight: isWide ? 21 : 17,
                      color: colors.espresso,
                      textAlign: "center",
                    }}
                  >
                    {desc}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        </View>

        {/* === EXPLORE THE LIBRARY (100% Dynamic book-wise hardcover covers) === */}
        <View
          style={{
            backgroundColor: cream,
            borderTopColor: "#abae78",
            borderTopWidth: 1,
            paddingHorizontal: isWide ? 0 : 20,
            paddingVertical: isWide ? 40 : 28,
            alignItems: "center",
          }}
        >
          <View style={{ width: "100%", maxWidth: inner, gap: 20 }}>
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
                gap: shelfGap,
              }}
            >
              {shelfDocs.slice(0, shelfColumns).map((doc) => {
                const persisted = progressByDoc[doc.id];
                const pct = Math.round(Math.max(0, Math.min(1, persisted?.ratio ?? doc.progress ?? 0)) * 100);
                const cached = offlineDocIds.includes(doc.id);
                const cardWidth = Math.floor((inner - shelfGap * (shelfColumns - 1)) / shelfColumns);
                const coverW = horizontalBooks ? Math.min(158, Math.floor(cardWidth * .39)) : Math.min(cardWidth, 248);
                const coverH = Math.round(coverW * 1.32);

                return (
                  <Pressable
                    key={doc.id}
                    onPress={() => openDocument(doc, "read")}
                    accessibilityRole="link"
                    accessibilityLabel={`Open ${doc.title}`}
                    style={{ width: cardWidth, gap: horizontalBooks ? 16 : 8, flexDirection: horizontalBooks ? "row" : "column", alignItems: horizontalBooks ? "center" : "flex-start" }}
                  >
                    <DynamicBookCover
                      doc={doc}
                      width={coverW}
                      height={coverH}
                      showBookmark
                      isBookmarked={cached}
                      onBookmarkPress={() => void toggleOfflinePack(doc)}
                    />
                    <View style={{ gap: 6, ...(horizontalBooks ? { flex: 1, minWidth: 0 } : { width: coverW }) }}>
                      <Text
                        numberOfLines={horizontalBooks ? 4 : 3}
                        style={{ fontFamily: serifFont, fontSize: horizontalBooks ? 20 : 16, lineHeight: horizontalBooks ? 25 : 21, fontWeight: "700", color: colors.espresso }}
                      >
                        {doc.title}
                      </Text>
                      <Text numberOfLines={2} style={{ fontFamily: sansFont, fontSize: 13, lineHeight: 18, color: colors.mutedInk }}>
                        {doc.author}
                      </Text>
                      <View className="flex-row items-center gap-2" style={{ marginTop: 3 }}>
                        <View
                          style={{
                            flex: 1,
                            height: 5,
                            borderRadius: 999,
                            backgroundColor: "#E0D8C5",
                            overflow: "hidden",
                          }}
                        >
                          <View
                            style={{
                              width: `${pct}%`,
                              height: "100%",
                              backgroundColor: colors.forest,
                              borderRadius: 999,
                            }}
                          />
                        </View>
                        <Text
                          style={{ fontFamily: sansFont, fontSize: 10.5, fontWeight: "700", color: colors.mutedInk }}
                        >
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

        {storyDocuments.slice(0,2).some(d=>!hidden.includes(d.id)) && (
        <View
          onLayout={(e) => (offsets.current.stories = e.nativeEvent.layout.y)}
          style={{
            alignSelf: "center",
            width: inner,
            borderTopWidth: 1,
            borderColor: "#abae78",
            paddingVertical: 22,
            gap: 16,
          }}
        >
          <Text style={{ fontFamily: serifFont, fontWeight: "700", fontSize: isWide ? 28 : 23, color: colors.espresso }}>
            Short Stories ❧
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 16 }}>
            {storyDocuments.slice(0,2).map((doc, i) => hidden.includes(doc.id) ? null : (
              <Pressable accessibilityRole="button" key={doc.id} onPress={() => openDocument(doc)} style={{ gap: 6 }}>
                <View style={{ borderRadius: 18, overflow: "hidden", height: isWide ? Math.min(320,inner*.23) : undefined, justifyContent: "center" }}>
                  <Art sheet="stories" rect={storyArt[i]!} width={isWide ? (inner - 16) / 2 : Math.min(290, inner * 0.76)} />
                </View>
                <Text style={{ color: colors.forest, fontFamily: sansFont }}>1 min read</Text>
                <Text style={{ fontFamily: serifFont, fontSize: 20, fontWeight: "700", color: colors.espresso }}>
                  {doc.title}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
        )}
        <View
          onLayout={(e) => (offsets.current.clubs = e.nativeEvent.layout.y)}
          style={{
            alignSelf: "center",
            width: inner,
            backgroundColor: "#faf4db",
            borderRadius: 20,
            overflow: "hidden",
            marginBottom: 22,
            alignItems: "center",
            flexDirection: isWide ? "row" : "column",
          }}
        >
          <View style={{ padding: 20, gap: 8, flex: isWide ? 1 : undefined }}>
            <Text style={{ fontFamily: serifFont, fontSize: 26, fontWeight: "700", color: colors.espresso }}>
              Join a Reading Club
            </Text>
            <Text selectable style={{ fontFamily: serifFont, fontSize: 18, color: colors.ink }}>
              {invite ? invitation : "Invite friends to read a story together."}
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setInvite(true);
                void Share.share({ message: invitation }).catch(() => undefined);
              }}
              style={{
                backgroundColor: colors.forest,
                borderRadius: 40,
                paddingVertical: 11,
                paddingHorizontal: 22,
                alignSelf: "flex-start",
              }}
            >
              <Text style={{ color: "white", fontWeight: "600" }}>Share invitation →</Text>
            </Pressable>
          </View>
          <Art sheet="stories" rect={[376, 1517, 494, 179]} width={isWide ? inner * 0.56 : inner} />
        </View>
        {/* === DEEP FOREST FOOTER === */}
        {isWide && (
          <View
            style={{
              backgroundColor: colors.forest,
              paddingHorizontal: 0,
              paddingVertical: 22,
              alignItems: "center",
            }}
          >
            <View className="flex-row items-center justify-between" style={{ width: "100%", maxWidth: inner }}>
              <View style={{gap:2}}>
                <AksharaBrand size="sm" light />
                <Text style={{ fontFamily: sansFont, fontSize: 11.5, color: "#DCE9DC" }}>
                  Where every page feels like home.
                </Text>
              </View>
              <View className="flex-row items-center gap-6">
                <Pressable onPress={() => router.navigate("/reader")}>
                  <Text style={{ fontFamily: sansFont, fontSize: 13, fontWeight: "600", color: "#FFFDF8" }}>
                    Library
                  </Text>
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
