import { useCallback, useEffect, useState } from "react";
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
  useWindowDimensions,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { UploadIcon } from "@/components/Icons";
import {
  SAMPLE_DOCUMENTS,
  fetchDocumentBlocks,
  fetchDocuments,
  fetchDocumentStatus,
  uploadDocumentFile,
} from "@/lib/api";
import { useAksharaStore, type ReaderMode } from "@/lib/store";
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

export default function LibraryScreen() {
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

  const [dragActive, setDragActive] = useState(false);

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
          if (st.status === "failed") {
            return;
          }
        } catch {
          // keep polling briefly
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

  const openDocument = (doc: DocumentSummary, mode: ReaderMode = "read") => {
    setActiveDocId(doc.id);
    setReaderMode(mode);
    router.push(`/doc/${doc.id}?mode=${mode}`);
  };

  const hasLiveUploads = documents.some((d) => !d.id.startsWith("sample_"));
  const shelfDocs = documents.length > 0 ? documents : SAMPLE_DOCUMENTS;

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
        contentContainerStyle={{
          paddingHorizontal: isWide ? 36 : 20,
          paddingTop: 20,
          paddingBottom: 48,
          alignItems: "center",
        }}
      >
        <View style={{ width: "100%", maxWidth: 920, gap: 26 }}>
          {/* Page Header */}
          <View className="flex-row flex-wrap items-end justify-between gap-4">
            <View style={{ gap: 4 }}>
              <Text
                style={{
                  fontFamily: sansFont,
                  fontSize: 11,
                  fontWeight: "700",
                  letterSpacing: 1.1,
                  color: colors.terracotta,
                }}
              >
                AKSHARA · PERSONAL SHELF
              </Text>
              <Text
                style={{
                  fontFamily: serifFont,
                  fontSize: isWide ? 34 : 28,
                  fontWeight: "700",
                  color: colors.ink,
                  lineHeight: isWide ? 40 : 34,
                }}
              >
                Library
              </Text>
            </View>

            <Pressable
              onPress={handlePickDocument}
              className="flex-row items-center gap-2"
              style={{
                backgroundColor: colors.teal,
                paddingHorizontal: 16,
                paddingVertical: 10,
                borderRadius: 999,
              }}
            >
              <UploadIcon size={15} color={colors.surface} />
              <Text style={{ fontFamily: sansFont, fontSize: 13, fontWeight: "700", color: colors.surface }}>
                Add Document
              </Text>
            </Pressable>
          </View>

          {/* Dropzone / Empty State or Active Upload Progress State */}
          <View
            {...webDropProps}
            style={{
              backgroundColor: dragActive ? "#EFE8D9" : colors.surface,
              borderRadius: 24,
              borderWidth: 1.75,
              borderStyle: uploadJob.active ? "solid" : "dashed",
              borderColor: uploadJob.active
                ? colors.teal
                : dragActive
                  ? colors.terracotta
                  : "#C7BBA6",
              paddingVertical: 28,
              paddingHorizontal: 24,
              alignItems: "center",
              gap: 14,
            }}
          >
            {uploadJob.active ? (
              <>
                <AkshuMascot state="thinking" size={108} animated />
                <View style={{ alignItems: "center", gap: 6, width: "100%", maxWidth: 420 }}>
                  <View
                    style={{
                      paddingHorizontal: 12,
                      paddingVertical: 4,
                      borderRadius: 999,
                      backgroundColor: colors.cardBg,
                    }}
                  >
                    <Text
                      style={{
                        fontFamily: sansFont,
                        fontSize: 11,
                        fontWeight: "700",
                        color: uploadJob.stage === "failed" ? colors.terracotta : colors.teal,
                        letterSpacing: 0.6,
                      }}
                    >
                      {uploadJob.stage.toUpperCase()} · {uploadJob.progressPercent}%
                    </Text>
                  </View>
                  <Text
                    numberOfLines={1}
                    style={{
                      fontFamily: serifFont,
                      fontSize: 20,
                      fontWeight: "700",
                      color: colors.ink,
                    }}
                  >
                    {uploadJob.fileName}
                  </Text>
                  <Text
                    style={{
                      fontFamily: sansFont,
                      fontSize: 13,
                      color: uploadJob.error ? colors.terracotta : colors.mutedInk,
                      textAlign: "center",
                    }}
                  >
                    {uploadJob.error || STAGE_LABELS[uploadJob.stage] || "Processing document…"}
                  </Text>

                  {/* Progress bar */}
                  <View
                    style={{
                      width: "100%",
                      height: 7,
                      borderRadius: 999,
                      backgroundColor: colors.cardBg,
                      overflow: "hidden",
                      marginTop: 6,
                    }}
                  >
                    <View
                      style={{
                        width: `${Math.max(8, uploadJob.progressPercent)}%`,
                        height: "100%",
                        backgroundColor: uploadJob.stage === "failed" ? colors.terracotta : colors.teal,
                        borderRadius: 999,
                      }}
                    />
                  </View>

                  {uploadJob.stage === "failed" && (
                    <Pressable
                      onPress={resetUploadJob}
                      style={{
                        marginTop: 8,
                        paddingHorizontal: 14,
                        paddingVertical: 7,
                        borderRadius: 999,
                        backgroundColor: colors.cardBg,
                      }}
                    >
                      <Text style={{ fontFamily: sansFont, fontSize: 12, fontWeight: "700", color: colors.ink }}>
                        Dismiss
                      </Text>
                    </Pressable>
                  )}
                </View>
              </>
            ) : (
              <>
                <AkshuMascot state="idle" size={108} animated />
                <View style={{ alignItems: "center", gap: 6, maxWidth: 460 }}>
                  <Text
                    style={{
                      fontFamily: serifFont,
                      fontSize: 22,
                      fontWeight: "700",
                      color: colors.ink,
                      textAlign: "center",
                    }}
                  >
                    Drop any book or research paper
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
                    PDF, EPUB, or scanned pages — Akshara reflows multi-column layouts, Devanagari
                    scripts, equations, and figures into calm reading modes.
                  </Text>
                </View>
                <Pressable
                  onPress={handlePickDocument}
                  className="flex-row items-center gap-2"
                  style={{
                    backgroundColor: colors.ink,
                    paddingHorizontal: 22,
                    paddingVertical: 12,
                    borderRadius: 999,
                    marginTop: 4,
                  }}
                >
                  <UploadIcon size={16} color={colors.surface} />
                  <Text style={{ fontFamily: sansFont, fontSize: 13, fontWeight: "700", color: colors.surface }}>
                    Choose PDF, EPUB, or Scan
                  </Text>
                </Pressable>
              </>
            )}
          </View>

          {/* Minimalist Warm-Paper Book Spine Shelf */}
          <View style={{ gap: 12 }}>
            <Text
              style={{
                fontFamily: sansFont,
                fontSize: 11,
                fontWeight: "700",
                letterSpacing: 1,
                color: colors.mutedInk,
              }}
            >
              {hasLiveUploads ? "YOUR LIBRARY" : "CURATED SAMPLE SHELF"}
            </Text>

            <View className="flex-row flex-wrap" style={{ gap: 14 }}>
              {shelfDocs.map((doc) => {
                const pct = Math.round(Math.max(0, Math.min(1, doc.progress)) * 100);
                return (
                  <Pressable
                    key={doc.id}
                    onPress={() => openDocument(doc, "read")}
                    style={{
                      flexBasis: isWide ? "48%" : "100%",
                      flexGrow: 1,
                      minWidth: isWide ? 290 : undefined,
                      backgroundColor: colors.surface,
                      borderRadius: 16,
                      borderWidth: 1.5,
                      borderColor: "#DFD6C5",
                      overflow: "hidden",
                      flexDirection: "row",
                    }}
                  >
                    {/* Minimalist book spine strip */}
                    <View
                      style={{
                        width: 18,
                        backgroundColor: doc.cover_color,
                        justifyContent: "space-between",
                        alignItems: "center",
                        paddingVertical: 16,
                      }}
                    >
                      <View style={{ width: 8, height: 2, backgroundColor: "rgba(255,253,249,0.55)", borderRadius: 1 }} />
                      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.gold }} />
                      <View style={{ width: 8, height: 2, backgroundColor: "rgba(255,253,249,0.55)", borderRadius: 1 }} />
                    </View>

                    {/* Spine card body */}
                    <View style={{ flex: 1, padding: 16, gap: 12 }}>
                      <View className="flex-row items-start justify-between gap-2">
                        <View style={{ flex: 1, gap: 3 }}>
                          <Text
                            numberOfLines={2}
                            style={{
                              fontFamily: serifFont,
                              fontSize: 19,
                              fontWeight: "700",
                              color: colors.ink,
                              lineHeight: Math.round(19 * 1.45),
                            }}
                          >
                            {doc.title}
                          </Text>
                          <Text style={{ fontFamily: sansFont, fontSize: 12, color: colors.mutedInk }}>
                            {doc.author} · {doc.source_type.toUpperCase()} · {Math.max(1, doc.total_pages)}p
                          </Text>
                        </View>

                        {/* Detected language badge */}
                        <View
                          style={{
                            paddingHorizontal: 8,
                            paddingVertical: 3,
                            borderRadius: 6,
                            backgroundColor: colors.cardBg,
                            borderWidth: 1,
                            borderColor: "#DED5C5",
                          }}
                        >
                          <Text
                            style={{
                              fontFamily: sansFont,
                              fontSize: 10,
                              fontWeight: "700",
                              color: colors.teal,
                              letterSpacing: 0.7,
                            }}
                          >
                            {doc.detected_language.toUpperCase()}
                          </Text>
                        </View>
                      </View>

                      {/* Progress bar */}
                      <View style={{ gap: 5 }}>
                        <View className="flex-row items-center justify-between">
                          <Text style={{ fontFamily: sansFont, fontSize: 10, fontWeight: "700", color: colors.mutedInk }}>
                            PROGRESS
                          </Text>
                          <Text style={{ fontFamily: sansFont, fontSize: 11, fontWeight: "700", color: colors.teal }}>
                            {pct}%
                          </Text>
                        </View>
                        <View style={{ height: 5, borderRadius: 999, backgroundColor: colors.cardBg, overflow: "hidden" }}>
                          <View style={{ width: `${pct}%`, height: "100%", backgroundColor: doc.cover_color, borderRadius: 999 }} />
                        </View>
                      </View>

                      {/* Available modes: Reflow · Comic · Audio + Offline Pack toggle */}
                      <View className="flex-row flex-wrap items-center justify-between gap-2">
                        <View className="flex-row flex-wrap gap-2">
                          {(
                            [
                              { label: "Reflow", mode: "read" },
                              { label: "Comic", mode: "comic" },
                              { label: "Audio", mode: "listen" },
                            ] as const
                          ).map(({ label, mode }) => (
                            <Pressable
                              key={mode}
                              onPress={() => openDocument(doc, mode)}
                              style={{
                                paddingHorizontal: 10,
                                paddingVertical: 5,
                                borderRadius: 999,
                                backgroundColor: mode === "read" ? colors.teal : colors.cardBg,
                              }}
                            >
                              <Text
                                style={{
                                  fontFamily: sansFont,
                                  fontSize: 11,
                                  fontWeight: "700",
                                  color: mode === "read" ? colors.surface : colors.ink,
                                }}
                              >
                                {label}
                              </Text>
                            </Pressable>
                          ))}
                        </View>
                        <Pressable
                          onPress={() => void toggleOfflinePack(doc)}
                          style={{
                            paddingHorizontal: 9,
                            paddingVertical: 4,
                            borderRadius: 999,
                            backgroundColor: offlineDocIds.includes(doc.id) ? "#E6EFEA" : "transparent",
                            borderWidth: 1,
                            borderColor: offlineDocIds.includes(doc.id) ? colors.teal : "#D6CCBA",
                          }}
                        >
                          <Text
                            style={{
                              fontFamily: sansFont,
                              fontSize: 10,
                              fontWeight: "700",
                              color: offlineDocIds.includes(doc.id) ? colors.teal : colors.mutedInk,
                            }}
                          >
                            {offlineDocIds.includes(doc.id) ? "Offline ✓" : "Save Offline"}
                          </Text>
                        </Pressable>
                      </View>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
