import { useCallback, useEffect, useMemo, useState } from "react";
import { AkshuMascot } from "@akshara/akshu";
import type { DocumentSummary } from "@akshara/schema";
import { colors, fontFamilies, lineHeights } from "@akshara/tokens";
import * as DocumentPicker from "expo-document-picker";
import { useRouter } from "expo-router";
import {
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  useWindowDimensions,
  View,
  type ViewStyle,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  EditorialCoverArt,
  MonogramCircle,
  type EditorialArtVariant,
} from "@/components/EditorialArt";
import {
  ArrowRightIcon,
  BookmarkIcon,
  ChevronRightIcon,
  PlusIcon,
  SearchIcon,
  UploadIcon,
} from "@/components/Icons";
import {
  SAMPLE_DOCUMENTS,
  fetchDocumentBlocks,
  fetchDocuments,
  fetchDocumentStatus,
  uploadDocumentFile,
} from "@/lib/api";
import { useAksharaStore, toLocalDateKey, type ReaderMode } from "@/lib/store";
import {
  downloadDocumentForOffline,
  getStorageQuotaSnapshot,
  removeOfflineDocument,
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

const STAGE_LABELS: Record<string, string> = {
  queued: "Queued for ingestion…",
  parsing_layout: "Parsing multi-column layout & tables…",
  cleaning_blocks: "Stripping headers & de-wrapping lines…",
  rendering_previews: "Rendering page previews…",
  ready: "Ready to read",
  failed: "Ingestion failed",
};

const COVER_VARIANTS: EditorialArtVariant[] = [
  "cells",
  "sunrise_book",
  "letter_a",
  "neural",
  "botanical",
  "ribbon_paths",
];

const WEEKDAY_LABELS = ["S", "M", "T", "W", "T", "F", "S"] as const;
const DARK_TOP_VARIANTS = new Set<EditorialArtVariant>(["cells", "ribbon_paths", "botanical"]);

const CARD_SHADOW = Platform.select<ViewStyle>({
  web: { boxShadow: "0 14px 26px rgba(26,25,22,0.16)" } as ViewStyle,
  default: {
    shadowColor: "#1A1916",
    shadowOpacity: 0.16,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 5,
  },
});

export default function TodayScreen() {
  const { width } = useWindowDimensions();
  const isWide = width >= 768;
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
  const streakDays = useAksharaStore((s) => s.streakDays);
  const readingHistory = useAksharaStore((s) => s.readingHistory);
  const recordActivity = useAksharaStore((s) => s.recordActivity);
  const progressByDoc = useAksharaStore((s) => s.progressByDoc);

  const diaryDays = useMemo(() => {
    const today = new Date();
    const todayKey = toLocalDateKey(today);
    return Array.from({ length: 7 }, (_, idx) => {
      const offset = 6 - idx;
      const dt = new Date(today.getFullYear(), today.getMonth(), today.getDate() - offset);
      const key = toLocalDateKey(dt);
      const entry = readingHistory[key];
      const totalEvents = entry ? entry.docsOpened + entry.listens + entry.reviews : 0;
      const artVariant =
        totalEvents > 0
          ? ((entry?.coverVariant as EditorialArtVariant | undefined) ??
            COVER_VARIANTS[dt.getDate() % COVER_VARIANTS.length] ??
            "cells")
          : undefined;
      return {
        key,
        label: WEEKDAY_LABELS[dt.getDay()] ?? "·",
        day: dt.getDate(),
        isToday: key === todayKey,
        art: artVariant,
        darkTop: artVariant ? DARK_TOP_VARIANTS.has(artVariant) : false,
        totalEvents,
      };
    });
  }, [readingHistory]);

  const [dragActive, setDragActive] = useState(false);
  const [heroIdx, setHeroIdx] = useState(0);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");

  useEffect(() => {
    const snap = getStorageQuotaSnapshot();
    setOfflineDocIds(snap.packs.map((p) => p.documentId));
  }, [setOfflineDocIds]);

  const toggleOfflinePack = async (doc: DocumentSummary) => {
    const cached = offlineDocIds.includes(doc.id);
    if (cached) {
      await removeOfflineDocument(doc.id);
      markDocOffline(doc.id, false);
      return;
    }
    const blocks = await fetchDocumentBlocks(doc.id).catch(() => []);
    await downloadDocumentForOffline(doc, blocks);
    markDocOffline(doc.id, true);
  };

  const loadLibrary = useCallback(async () => {
    const live = await fetchDocuments();
    if (live.length > 0) {
      setDocuments(live);
    } else if (documents.length === 0) {
      setDocuments(SAMPLE_DOCUMENTS);
    }
  }, [documents.length, setDocuments]);

  useEffect(() => {
    loadLibrary();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pollUntilReady = useCallback(
    async (documentId: string) => {
      for (let attempt = 0; attempt < 60; attempt += 1) {
        await new Promise((resolve) => setTimeout(resolve, 900));
        try {
          const st = await fetchDocumentStatus(documentId);
          setUploadJob({
            stage: st.stage,
            progressPercent: st.progress_percent,
            error: st.error,
          });
          if (st.status === "ready") {
            const live = await fetchDocuments();
            if (live.length > 0) setDocuments(live);
            setTimeout(() => resetUploadJob(), 900);
            return;
          }
          if (st.status === "failed") return;
        } catch {
          // retry briefly
        }
      }
    },
    [resetUploadJob, setDocuments, setUploadJob],
  );

  const startUpload = useCallback(
    async (asset: { uri: string; name: string; mimeType?: string; file?: File }) => {
      setUploadJob({
        active: true,
        documentId: null,
        fileName: asset.name,
        stage: "queued",
        progressPercent: 10,
        error: null,
      });

      try {
        const res = await uploadDocumentFile(asset);
        setUploadJob({
          documentId: res.document_id,
          stage: res.stage,
          progressPercent: 25,
        });
        upsertDocument({
          ...res.document,
          stage: res.stage,
          progress: 0,
          current_chapter: 0,
          current_page: 1,
          total_chapters: 1,
          total_blocks: 0,
        });
        await pollUntilReady(res.document_id);
      } catch (err) {
        setUploadJob({
          stage: "failed",
          progressPercent: 0,
          error:
            err instanceof Error
              ? err.message
              : "Could not reach apps/api. Start FastAPI on :8000 to upload live files.",
        });
      }
    },
    [pollUntilReady, setUploadJob, upsertDocument],
  );

  const handlePickDocument = async () => {
    const result = await DocumentPicker.getDocumentAsync({
      type: ["application/pdf", "application/epub+zip", "image/*"],
      copyToCacheDirectory: true,
    });
    if (result.canceled || !result.assets[0]) return;
    const asset = result.assets[0];
    await startUpload({
      uri: asset.uri,
      name: asset.name,
      mimeType: asset.mimeType,
      file: (asset as unknown as { file?: File }).file,
    });
  };

  const openDocument = (doc: DocumentSummary, mode: ReaderMode = "read", coverVariant?: EditorialArtVariant) => {
    setActiveDocId(doc.id);
    setReaderMode(mode);
    recordActivity("read", { docTitle: doc.title, coverVariant });
    router.push(`/doc/${doc.id}?mode=${mode}`);
  };

  const shelfDocs: DocumentSummary[] = documents.length > 0 ? documents : SAMPLE_DOCUMENTS;
  const fallbackDoc = SAMPLE_DOCUMENTS[0]!;
  const primaryDoc = shelfDocs[0] ?? fallbackDoc;
  const secondaryDoc = shelfDocs[1] ?? primaryDoc;
  const heroDoc = shelfDocs[heroIdx % shelfDocs.length] ?? primaryDoc;
  const heroArt = COVER_VARIANTS[heroIdx % COVER_VARIANTS.length] ?? "cells";

  const filteredDocs = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return shelfDocs;
    return shelfDocs.filter(
      (d) =>
        d.title.toLowerCase().includes(q) ||
        d.author.toLowerCase().includes(q) ||
        d.detected_language.toLowerCase().includes(q),
    );
  }, [query, shelfDocs]);

  const collections = [
    {
      id: "daily",
      label: "Daily",
      bg: "#FCE9BE",
      fg: colors.ink,
      sunrise: true,
      onPress: () => openDocument(primaryDoc, "read"),
    },
    {
      id: "sanskrit",
      label: "अक्षर",
      bg: "#F6CEBA",
      fg: "#7A341C",
      sunrise: false,
      onPress: () => openDocument(secondaryDoc, "read"),
    },
    {
      id: "ml",
      label: "ML",
      bg: "#233F7B",
      fg: colors.surface,
      sunrise: false,
      onPress: () => openDocument(primaryDoc, "comic"),
    },
    {
      id: "audio",
      label: "Vox",
      bg: "#1D4D4F",
      fg: colors.surface,
      sunrise: false,
      onPress: () => openDocument(primaryDoc, "listen"),
    },
    {
      id: "vault",
      label: "SRS",
      bg: "#183B35",
      fg: colors.surface,
      sunrise: false,
      onPress: () => router.push("/vault"),
    },
  ];

  const webDropProps =
    Platform.OS === "web"
      ? ({
          onDragOver: (e: DragEvent) => {
            e.preventDefault();
            setDragActive(true);
          },
          onDragLeave: () => setDragActive(false),
          onDrop: (e: DragEvent) => {
            e.preventDefault();
            setDragActive(false);
            const dropped = e.dataTransfer?.files?.[0];
            if (dropped) {
              void startUpload({
                uri: "",
                name: dropped.name,
                mimeType: dropped.type,
                file: dropped,
              });
            }
          },
        } as Record<string, unknown>)
      : {};

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: colors.parchment }}>
      <ScrollView
        {...webDropProps}
        contentContainerStyle={{
          paddingHorizontal: isWide ? 40 : 20,
          paddingTop: isWide ? 24 : 10,
          paddingBottom: isWide ? 60 : 124,
          alignItems: "center",
        }}
      >
        <View style={{ width: "100%", maxWidth: 680, gap: 28 }}>
          {/* Top Bar matching uploaded screenshot: large serif Today + clean circular icons */}
          <View className="flex-row items-center justify-between">
            <Text
              style={{
                fontFamily: serifFont,
                fontSize: isWide ? 42 : 36,
                fontWeight: "600",
                color: colors.ink,
                letterSpacing: -0.9,
                lineHeight: isWide ? 48 : 42,
              }}
            >
              Today
            </Text>

            <View className="flex-row items-center gap-2.5">
              <Pressable
                onPress={() => setSearchOpen((o) => !o)}
                accessibilityRole="button"
                accessibilityLabel="Search library"
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 19,
                  backgroundColor: searchOpen ? "#DCE4E0" : "transparent",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <SearchIcon size={20} color={colors.ink} />
              </Pressable>
              <Pressable
                onPress={() => router.push("/vault")}
                accessibilityRole="button"
                accessibilityLabel="Open Akshu and Vault"
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 18,
                  backgroundColor: "#EFE9DC",
                  alignItems: "center",
                  justifyContent: "center",
                  overflow: "hidden",
                }}
              >
                <AkshuMascot state="idle" size={30} animated={false} />
              </Pressable>
            </View>
          </View>

          {searchOpen && (
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search titles, authors, or language…"
              placeholderTextColor={colors.mutedInk}
              autoFocus
              style={{
                backgroundColor: colors.cardBg,
                borderRadius: 999,
                paddingHorizontal: 18,
                paddingVertical: 11,
                fontFamily: sansFont,
                fontSize: 14,
                color: colors.ink,
              }}
            />
          )}

          {/* Active Upload / Drag State (only shown when active so resting screen stays serene) */}
          {(uploadJob.active || dragActive) && (
            <View
              style={{
                backgroundColor: colors.surface,
                borderRadius: 22,
                padding: 22,
                alignItems: "center",
                gap: 12,
                borderWidth: 1,
                borderStyle: uploadJob.active ? "solid" : "dashed",
                borderColor: uploadJob.active ? "#D6CFC1" : colors.teal,
              }}
            >
              <AkshuMascot state={uploadJob.active ? "thinking" : "idle"} size={84} animated />
              <Text
                style={{
                  fontFamily: serifFont,
                  fontSize: 18,
                  fontWeight: "600",
                  color: colors.ink,
                }}
              >
                {uploadJob.active ? uploadJob.fileName : "Drop PDF, EPUB, or scan to reflow"}
              </Text>
              {uploadJob.active && (
                <>
                  <Text
                    style={{
                      fontFamily: sansFont,
                      fontSize: 12,
                      color: uploadJob.error ? colors.terracotta : colors.mutedInk,
                    }}
                  >
                    {uploadJob.error || STAGE_LABELS[uploadJob.stage] || "Processing…"}
                  </Text>
                  <View
                    style={{
                      width: "100%",
                      height: 5,
                      borderRadius: 999,
                      backgroundColor: colors.cardBg,
                      overflow: "hidden",
                    }}
                  >
                    <View
                      style={{
                        width: `${Math.max(8, uploadJob.progressPercent)}%`,
                        height: "100%",
                        backgroundColor: uploadJob.stage === "failed" ? colors.terracotta : colors.teal,
                      }}
                    />
                  </View>
                  {uploadJob.stage === "failed" && (
                    <Pressable onPress={resetUploadJob} style={{ paddingVertical: 4, paddingHorizontal: 12 }}>
                      <Text style={{ fontFamily: sansFont, fontSize: 12, fontWeight: "700", color: colors.teal }}>
                        Dismiss
                      </Text>
                    </Pressable>
                  )}
                </>
              )}
            </View>
          )}

          {/* === CONTINUE READING SAGE HERO CARD (matches screenshot 19-46-41) === */}
          <View style={{ gap: 10 }}>
            <View
              style={{
                backgroundColor: "#C0CBD0",
                borderRadius: 24,
                paddingHorizontal: isWide ? 26 : 18,
                paddingVertical: isWide ? 22 : 18,
                gap: 14,
              }}
            >
              <View className="flex-row items-center justify-between">
                <Text
                  style={{
                    fontFamily: sansFont,
                    fontSize: 11,
                    fontWeight: "700",
                    letterSpacing: 1.0,
                    color: "#3F4A4F",
                  }}
                >
                  CONTINUE READING
                </Text>
                <Text
                  style={{
                    fontFamily: sansFont,
                    fontSize: 12,
                    fontWeight: "500",
                    color: "#434E53",
                  }}
                >
                  Page {Math.max(1, heroDoc.current_page)} of {Math.max(1, heroDoc.total_pages)}
                </Text>
              </View>

              <View className="flex-row items-center" style={{ gap: isWide ? 24 : 18 }}>
                {/* Tilted white-bordered editorial sticker cover */}
                <Pressable
                  onPress={() => openDocument(heroDoc, "read")}
                  style={[
                    {
                      padding: 4,
                      backgroundColor: colors.surface,
                      borderRadius: 16,
                      transform: [{ rotate: "-4deg" }],
                    },
                    CARD_SHADOW,
                  ]}
                >
                  <EditorialCoverArt
                    variant={heroArt}
                    width={isWide ? 132 : 112}
                    height={isWide ? 156 : 134}
                    borderRadius={12}
                  />
                </Pressable>

                <View style={{ flex: 1, gap: 6, minWidth: 0 }}>
                  <Text
                    style={{
                      fontFamily: sansFont,
                      fontSize: 12,
                      fontWeight: "600",
                      color: "#3F4A4F",
                    }}
                  >
                    {heroDoc.source_type.toUpperCase()} · {heroDoc.detected_language.toUpperCase()}
                  </Text>
                  <Text
                    numberOfLines={3}
                    style={{
                      fontFamily: serifFont,
                      fontSize: isWide ? 24 : 20,
                      fontWeight: "600",
                      color: colors.ink,
                      lineHeight: isWide ? 29 : 25,
                      letterSpacing: -0.3,
                    }}
                  >
                    {heroDoc.title}
                  </Text>
                  <Text
                    numberOfLines={1}
                    style={{
                      fontFamily: sansFont,
                      fontSize: 12,
                      color: "#465156",
                    }}
                  >
                    {heroDoc.author}
                  </Text>

                  <View style={{ flexDirection: "row", paddingTop: 6 }}>
                    <Pressable
                      onPress={() => openDocument(heroDoc, "read")}
                      className="flex-row items-center gap-2"
                      style={{
                        backgroundColor: colors.ink,
                        paddingHorizontal: 18,
                        paddingVertical: 10,
                        borderRadius: 999,
                      }}
                    >
                      <Text
                        style={{
                          fontFamily: sansFont,
                          fontSize: 13.5,
                          fontWeight: "700",
                          color: colors.surface,
                        }}
                      >
                        Resume
                      </Text>
                      <ArrowRightIcon size={14} color={colors.surface} />
                    </Pressable>
                  </View>
                </View>
              </View>
            </View>

            {/* Pagination dots */}
            <View className="flex-row items-center justify-center gap-1.5">
              {shelfDocs.slice(0, 5).map((d, i) => {
                const active = i === heroIdx % shelfDocs.length;
                return (
                  <Pressable
                    key={d.id}
                    onPress={() => setHeroIdx(i)}
                    accessibilityRole="button"
                    accessibilityLabel={`Show ${d.title}`}
                    style={{
                      width: active ? 20 : 6,
                      height: 6,
                      borderRadius: 3,
                      backgroundColor: active ? colors.ink : "#D6CEC0",
                    }}
                  />
                );
              })}
            </View>
          </View>

          {/* === YOUR COLLECTIONS (circular serif monograms + Add PDF) === */}
          <View style={{ gap: 14 }}>
            <View className="flex-row items-center justify-between">
              <Pressable
                onPress={() => router.push("/reader")}
                className="flex-row items-center gap-1"
              >
                <Text
                  style={{
                    fontFamily: serifFont,
                    fontSize: 22,
                    fontWeight: "600",
                    color: colors.ink,
                    letterSpacing: -0.3,
                  }}
                >
                  Your library
                </Text>
                <ChevronRightIcon size={18} color={colors.ink} />
              </Pressable>

              <Pressable
                onPress={handlePickDocument}
                className="flex-row items-center gap-1"
                style={{ paddingVertical: 6, paddingHorizontal: 4 }}
              >
                <PlusIcon size={15} color={colors.teal} />
                <Text
                  style={{
                    fontFamily: sansFont,
                    fontSize: 13.5,
                    fontWeight: "600",
                    color: colors.teal,
                  }}
                >
                  Add PDF
                </Text>
              </Pressable>
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 16, paddingRight: 12 }}
            >
              {collections.map((c) => (
                <Pressable
                  key={c.id}
                  onPress={c.onPress}
                  style={{ alignItems: "center", gap: 6 }}
                >
                  <MonogramCircle
                    label={c.label}
                    bg={c.bg}
                    fg={c.fg}
                    size={58}
                    sunrise={c.sunrise}
                  />
                  <Text
                    style={{
                      fontFamily: sansFont,
                      fontSize: 11,
                      fontWeight: "600",
                      color: colors.mutedInk,
                    }}
                  >
                    {c.label}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>

          {/* === READING DIARY 7-DAY MINI-ART STRIP === */}
          <Pressable onPress={() => router.push("/vault")} style={{ gap: 12 }}>
            <View className="flex-row items-center justify-between">
              <Text
                style={{
                  fontFamily: serifFont,
                  fontSize: 22,
                  fontWeight: "600",
                  color: colors.ink,
                  letterSpacing: -0.3,
                }}
              >
                Reading diary
              </Text>
              <View className="flex-row items-center gap-2">
                <Text
                  style={{
                    fontFamily: sansFont,
                    fontSize: 12,
                    fontWeight: "600",
                    color: colors.terracotta,
                  }}
                >
                  {streakDays}d streak
                </Text>
                <ArrowRightIcon size={15} color={colors.ink} />
              </View>
            </View>

            <View className="flex-row" style={{ gap: 8 }}>
              {diaryDays.map((d) => (
                <View key={d.key} style={{ flex: 1, alignItems: "center", gap: 6 }}>
                  <Text
                    style={{
                      fontFamily: sansFont,
                      fontSize: 10.5,
                      fontWeight: d.isToday ? "800" : "600",
                      color: d.isToday ? colors.teal : colors.mutedInk,
                    }}
                  >
                    {d.label}
                  </Text>
                  <View
                    style={{
                      width: "100%",
                      aspectRatio: 0.9,
                      borderRadius: 10,
                      overflow: "hidden",
                      backgroundColor: d.art ? "transparent" : "#EFE9DD",
                      borderWidth: d.isToday && !d.art ? 1.5 : !d.art ? 1 : 0,
                      borderStyle: !d.art && !d.isToday ? "dashed" : "solid",
                      borderColor: d.isToday ? colors.teal : "#D7CEBE",
                      position: "relative",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    {d.art ? (
                      <EditorialCoverArt
                        variant={d.art}
                        width="100%"
                        aspectRatio={0.9}
                        borderRadius={10}
                      />
                    ) : (
                      <View
                        style={{
                          width: 5,
                          height: 5,
                          borderRadius: 3,
                          backgroundColor: d.isToday ? colors.teal : "#CFC6B5",
                          marginTop: 12,
                        }}
                      />
                    )}
                    <Text
                      style={{
                        position: "absolute",
                        top: 5,
                        left: 6,
                        fontFamily: sansFont,
                        fontSize: 10.5,
                        fontWeight: "700",
                        color: d.darkTop ? colors.surface : d.isToday ? colors.teal : colors.ink,
                      }}
                    >
                      {d.day}
                    </Text>
                  </View>
                </View>
              ))}
            </View>
          </Pressable>

          {/* === FROM YOUR SHELF (borderless hairline-divided list with rounded square covers) === */}
          <View style={{ gap: 6 }}>
            <View className="flex-row items-center justify-between" style={{ paddingBottom: 8 }}>
              <Text
                style={{
                  fontFamily: serifFont,
                  fontSize: 22,
                  fontWeight: "600",
                  color: colors.ink,
                  letterSpacing: -0.3,
                }}
              >
                From your shelf
              </Text>
              <Pressable onPress={handlePickDocument} className="flex-row items-center gap-1">
                <UploadIcon size={14} color={colors.mutedInk} />
                <Text style={{ fontFamily: sansFont, fontSize: 12, fontWeight: "600", color: colors.mutedInk }}>
                  Upload
                </Text>
              </Pressable>
            </View>

            <View>
              {filteredDocs.map((doc, idx) => {
                const art = COVER_VARIANTS[(idx + 1) % COVER_VARIANTS.length] ?? "cells";
                const persisted = progressByDoc[doc.id];
                const pct = Math.round(Math.max(0, Math.min(1, persisted?.ratio ?? doc.progress)) * 100);
                const cached = offlineDocIds.includes(doc.id);

                return (
                  <View
                    key={doc.id}
                    style={{
                      paddingVertical: 15,
                      borderBottomWidth: idx < filteredDocs.length - 1 ? 1 : 0,
                      borderBottomColor: "#EAE3D5",
                    }}
                  >
                    <Pressable
                      onPress={() => openDocument(doc, "read", art)}
                      className="flex-row items-start"
                      style={{ gap: 15 }}
                    >
                      <EditorialCoverArt
                        variant={art}
                        width={68}
                        height={68}
                        borderRadius={14}
                      />

                      <View style={{ flex: 1, gap: 5, minWidth: 0 }}>
                        <Text
                          numberOfLines={2}
                          style={{
                            fontFamily: serifFont,
                            fontSize: 17.5,
                            fontWeight: "500",
                            color: colors.ink,
                            lineHeight: Math.round(17.5 * (doc.detected_language === "sa" ? lineHeights.indic : 1.32)),
                            letterSpacing: -0.2,
                          }}
                        >
                          {doc.title}
                        </Text>
                        <Text
                          style={{
                            fontFamily: sansFont,
                            fontSize: 12,
                            color: colors.mutedInk,
                          }}
                        >
                          {doc.source_type.toUpperCase()} · {doc.detected_language.toUpperCase()} · {pct}% read
                          {cached ? " · Offline" : ""}
                        </Text>

                        {/* Quiet tonal mode links */}
                        <View className="flex-row flex-wrap items-center gap-2" style={{ paddingTop: 2 }}>
                          {(
                            [
                              { label: "Read", mode: "read" },
                              { label: "Comic", mode: "comic" },
                              { label: "Listen", mode: "listen" },
                            ] as const
                          ).map((m) => (
                            <Pressable
                              key={m.mode}
                              onPress={() => openDocument(doc, m.mode)}
                              style={{
                                paddingHorizontal: 10,
                                paddingVertical: 4,
                                borderRadius: 999,
                                backgroundColor: m.mode === "read" ? "#E5ECE8" : "#F1ECE1",
                              }}
                            >
                              <Text
                                style={{
                                  fontFamily: sansFont,
                                  fontSize: 11,
                                  fontWeight: "600",
                                  color: m.mode === "read" ? colors.teal : colors.ink,
                                }}
                              >
                                {m.label}
                              </Text>
                            </Pressable>
                          ))}
                        </View>
                      </View>

                      <Pressable
                        onPress={() => void toggleOfflinePack(doc)}
                        accessibilityRole="button"
                        accessibilityLabel={cached ? "Remove offline copy" : "Save offline"}
                        style={{
                          width: 36,
                          height: 36,
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <BookmarkIcon
                          size={18}
                          color={cached ? colors.teal : colors.mutedInk}
                          strokeWidth={cached ? 2.2 : 1.7}
                        />
                      </Pressable>
                    </Pressable>
                  </View>
                );
              })}
            </View>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
