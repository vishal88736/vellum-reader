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
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { EditorialCoverArt, type EditorialArtVariant } from "@/components/EditorialArt";
import { BookmarkIcon, PlusIcon, SearchIcon, UploadIcon } from "@/components/Icons";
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

const COVER_VARIANTS: EditorialArtVariant[] = [
  "cells",
  "sunrise_book",
  "letter_a",
  "neural",
  "botanical",
  "ribbon_paths",
];

type SourceFilter = "all" | "pdf" | "epub" | "scan" | "offline";

export default function LibraryTabScreen() {
  const { width } = useWindowDimensions();
  const isWide = width >= 768;
  const router = useRouter();

  const documents = useAksharaStore((s) => s.documents);
  const setDocuments = useAksharaStore((s) => s.setDocuments);
  const upsertDocument = useAksharaStore((s) => s.upsertDocument);
  const setActiveDocId = useAksharaStore((s) => s.setActiveDocId);
  const setReaderMode = useAksharaStore((s) => s.setReaderMode);
  const progressByDoc = useAksharaStore((s) => s.progressByDoc);
  const recordActivity = useAksharaStore((s) => s.recordActivity);
  const uploadJob = useAksharaStore((s) => s.uploadJob);
  const setUploadJob = useAksharaStore((s) => s.setUploadJob);
  const resetUploadJob = useAksharaStore((s) => s.resetUploadJob);
  const offlineDocIds = useAksharaStore((s) => s.offlineDocIds);
  const setOfflineDocIds = useAksharaStore((s) => s.setOfflineDocIds);
  const markDocOffline = useAksharaStore((s) => s.markDocOffline);

  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<SourceFilter>("all");
  const [dragActive, setDragActive] = useState(false);

  const refreshLibrary = useCallback(async () => {
    const live = await fetchDocuments();
    if (live.length > 0) {
      setDocuments(live);
    }
  }, [setDocuments]);

  useEffect(() => {
    void refreshLibrary();
    const snap = getStorageQuotaSnapshot();
    setOfflineDocIds(snap.packs.map((p) => p.documentId));
  }, [refreshLibrary, setOfflineDocIds]);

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
            await refreshLibrary();
            setTimeout(() => resetUploadJob(), 900);
            return;
          }
          if (st.status === "failed") return;
        } catch {
          // retry briefly
        }
      }
    },
    [refreshLibrary, resetUploadJob, setUploadJob],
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

  const openDocument = (doc: DocumentSummary, mode: ReaderMode, coverVariant: EditorialArtVariant) => {
    setActiveDocId(doc.id);
    setReaderMode(mode);
    recordActivity("read", { docTitle: doc.title, coverVariant });
    router.push(`/doc/${doc.id}?mode=${mode}`);
  };

  // Combine backend documents with showcase sample docs (live docs first, deduplicated by id).
  const allDocs = useMemo(() => {
    const seen = new Set<string>();
    const combined: DocumentSummary[] = [];
    for (const d of [...documents, ...SAMPLE_DOCUMENTS]) {
      if (seen.has(d.id)) continue;
      seen.add(d.id);
      combined.push(d);
    }
    return combined;
  }, [documents]);

  const filteredDocs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allDocs.filter((doc) => {
      if (filter === "offline" && !offlineDocIds.includes(doc.id)) return false;
      if (filter !== "all" && filter !== "offline" && doc.source_type !== filter) return false;
      if (!q) return true;
      return (
        doc.title.toLowerCase().includes(q) ||
        doc.author.toLowerCase().includes(q) ||
        doc.detected_language.toLowerCase().includes(q) ||
        doc.source_type.toLowerCase().includes(q)
      );
    });
  }, [allDocs, filter, offlineDocIds, query]);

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
          paddingTop: isWide ? 24 : 12,
          paddingBottom: isWide ? 64 : 128,
          alignItems: "center",
        }}
      >
        <View style={{ width: "100%", maxWidth: 820, gap: 20 }}>
          {/* Header + Primary Upload Action */}
          <View className="flex-row flex-wrap items-end justify-between gap-3">
            <View style={{ gap: 2 }}>
              <Text
                style={{
                  fontFamily: serifFont,
                  fontSize: isWide ? 40 : 34,
                  fontWeight: "600",
                  color: colors.ink,
                  letterSpacing: -0.8,
                }}
              >
                Library
              </Text>
              <Text style={{ fontFamily: sansFont, fontSize: 12.5, color: colors.mutedInk }}>
                {allDocs.length} document{allDocs.length === 1 ? "" : "s"} · Backend shelf + sample editions
              </Text>
            </View>

            <Pressable
              onPress={handlePickDocument}
              className="flex-row items-center gap-1.5"
              style={{
                backgroundColor: colors.ink,
                paddingHorizontal: 16,
                paddingVertical: 10,
                borderRadius: 999,
              }}
            >
              <PlusIcon size={15} color={colors.surface} />
              <Text style={{ fontFamily: sansFont, fontSize: 13, fontWeight: "700", color: colors.surface }}>
                Upload PDF / EPUB / Scan
              </Text>
            </Pressable>
          </View>

          {/* Search Bar + Filter Pills */}
          <View style={{ gap: 10 }}>
            <View
              className="flex-row items-center gap-2"
              style={{
                backgroundColor: "#EFEAE0",
                borderRadius: 999,
                paddingHorizontal: 16,
                paddingVertical: Platform.OS === "ios" ? 11 : 4,
              }}
            >
              <SearchIcon size={16} color={colors.mutedInk} />
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder="Search titles, authors, language, or source type…"
                placeholderTextColor={colors.mutedInk}
                style={{
                  flex: 1,
                  fontFamily: sansFont,
                  fontSize: 14,
                  color: colors.ink,
                  paddingVertical: Platform.OS === "ios" ? 0 : 8,
                }}
              />
            </View>

            <View className="flex-row flex-wrap gap-2">
              {(
                [
                  { id: "all", label: "All" },
                  { id: "pdf", label: "PDF" },
                  { id: "epub", label: "EPUB" },
                  { id: "scan", label: "Scan" },
                  { id: "offline", label: `Offline (${offlineDocIds.length})` },
                ] as const
              ).map((chip) => {
                const active = filter === chip.id;
                return (
                  <Pressable
                    key={chip.id}
                    onPress={() => setFilter(chip.id)}
                    style={{
                      paddingHorizontal: 12,
                      paddingVertical: 6,
                      borderRadius: 999,
                      backgroundColor: active ? colors.teal : "#F1ECE1",
                    }}
                  >
                    <Text
                      style={{
                        fontFamily: sansFont,
                        fontSize: 11.5,
                        fontWeight: "700",
                        color: active ? colors.surface : colors.ink,
                      }}
                    >
                      {chip.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* Dropzone / Active Upload Ingest Progress with Akshu thinking */}
          {uploadJob.active || dragActive ? (
            <View
              style={{
                backgroundColor: colors.surface,
                borderRadius: 20,
                padding: 20,
                alignItems: "center",
                gap: 10,
                borderWidth: 1.5,
                borderStyle: uploadJob.active ? "solid" : "dashed",
                borderColor: uploadJob.active ? "#D6CFC1" : colors.teal,
              }}
            >
              <AkshuMascot state={uploadJob.active ? "thinking" : "idle"} size={82} animated />
              <Text style={{ fontFamily: serifFont, fontSize: 18, fontWeight: "600", color: colors.ink }}>
                {uploadJob.active ? uploadJob.fileName : "Drop PDF, EPUB, or scan to ingest"}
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
                      height: 6,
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
          ) : (
            <Pressable
              onPress={handlePickDocument}
              className="flex-row items-center justify-between gap-3"
              style={{
                backgroundColor: colors.cardBg,
                borderRadius: 16,
                borderWidth: 1,
                borderStyle: "dashed",
                borderColor: "#CBC2B2",
                paddingHorizontal: 16,
                paddingVertical: 13,
              }}
            >
              <View className="flex-row items-center gap-3" style={{ flex: 1 }}>
                <UploadIcon size={17} color={colors.teal} />
                <Text style={{ fontFamily: sansFont, fontSize: 12.5, color: colors.mutedInk }}>
                  Drop any book, research paper, or scanned page here
                </Text>
              </View>
              <Text style={{ fontFamily: sansFont, fontSize: 12, fontWeight: "700", color: colors.teal }}>
                Browse
              </Text>
            </Pressable>
          )}

          {/* Grid / List of Documents */}
          {filteredDocs.length === 0 ? (
            <View
              style={{
                backgroundColor: colors.surface,
                borderRadius: 20,
                padding: 28,
                alignItems: "center",
                gap: 10,
                borderWidth: 1,
                borderColor: "#EAE3D5",
              }}
            >
              <AkshuMascot state="idle" size={88} animated />
              <Text style={{ fontFamily: serifFont, fontSize: 19, fontWeight: "600", color: colors.ink }}>
                No matching documents
              </Text>
              <Text style={{ fontFamily: sansFont, fontSize: 12.5, color: colors.mutedInk, textAlign: "center" }}>
                Try clearing your filter or upload a PDF, EPUB, or scanned image.
              </Text>
            </View>
          ) : (
            <View
              style={{
                flexDirection: isWide ? "row" : "column",
                flexWrap: isWide ? "wrap" : "nowrap",
                gap: 14,
              }}
            >
              {filteredDocs.map((doc, idx) => {
                const art = COVER_VARIANTS[idx % COVER_VARIANTS.length] ?? "cells";
                const persisted = progressByDoc[doc.id];
                const ratio = persisted?.ratio ?? doc.progress ?? 0;
                const pct = Math.round(Math.max(0, Math.min(1, ratio)) * 100);
                const cached = offlineDocIds.includes(doc.id);
                const isSample = doc.id.startsWith("sample_");

                return (
                  <View
                    key={doc.id}
                    style={{
                      width: isWide ? "48.8%" : "100%",
                      backgroundColor: colors.surface,
                      borderRadius: 18,
                      borderWidth: 1,
                      borderColor: "#E6DED0",
                      padding: 16,
                      gap: 12,
                    }}
                  >
                    <Pressable
                      onPress={() => openDocument(doc, "read", art)}
                      className="flex-row items-start gap-3"
                    >
                      <EditorialCoverArt variant={art} width={66} height={74} borderRadius={12} />

                      <View style={{ flex: 1, gap: 4, minWidth: 0 }}>
                        <View className="flex-row flex-wrap items-center gap-1.5">
                          <View
                            style={{
                              paddingHorizontal: 7,
                              paddingVertical: 2,
                              borderRadius: 5,
                              backgroundColor: "#EFE9DC",
                            }}
                          >
                            <Text style={{ fontFamily: sansFont, fontSize: 9.5, fontWeight: "700", color: colors.teal }}>
                              {doc.detected_language.toUpperCase()}
                            </Text>
                          </View>
                          <Text style={{ fontFamily: sansFont, fontSize: 10, fontWeight: "600", color: colors.mutedInk }}>
                            {doc.source_type.toUpperCase()}
                            {isSample ? " · SAMPLE" : ""}
                          </Text>
                        </View>

                        <Text
                          numberOfLines={2}
                          style={{
                            fontFamily: serifFont,
                            fontSize: 17,
                            fontWeight: "600",
                            color: colors.ink,
                            lineHeight: Math.round(17 * (doc.detected_language === "sa" ? lineHeights.indic : 1.28)),
                          }}
                        >
                          {doc.title}
                        </Text>

                        <Text numberOfLines={1} style={{ fontFamily: sansFont, fontSize: 11.5, color: colors.mutedInk }}>
                          {doc.author}
                        </Text>
                      </View>

                      <Pressable
                        onPress={() => void toggleOfflinePack(doc)}
                        accessibilityRole="button"
                        accessibilityLabel={cached ? "Remove offline copy" : "Save for offline"}
                        style={{
                          width: 34,
                          height: 34,
                          borderRadius: 17,
                          backgroundColor: cached ? "#DCE4E0" : "transparent",
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <BookmarkIcon
                          size={17}
                          color={cached ? colors.teal : colors.mutedInk}
                          strokeWidth={cached ? 2.2 : 1.7}
                        />
                      </Pressable>
                    </Pressable>

                    {/* Reading Progress Bar */}
                    <View style={{ gap: 4 }}>
                      <View style={{ height: 4, borderRadius: 999, backgroundColor: "#EFE9DC", overflow: "hidden" }}>
                        <View style={{ width: `${pct}%`, height: "100%", backgroundColor: colors.teal, borderRadius: 999 }} />
                      </View>
                      <Text style={{ fontFamily: sansFont, fontSize: 10.5, color: colors.mutedInk }}>
                        {pct}% read · {Math.max(1, doc.total_pages)} page{doc.total_pages === 1 ? "" : "s"}
                        {cached ? " · Cached offline" : ""}
                      </Text>
                    </View>

                    {/* Mode Badges */}
                    <View className="flex-row flex-wrap items-center gap-2">
                      {(
                        [
                          { label: "Reflow", mode: "read" },
                          { label: "Comic", mode: "comic" },
                          { label: "Audio", mode: "listen" },
                        ] as const
                      ).map((badge) => (
                        <Pressable
                          key={badge.mode}
                          onPress={() => openDocument(doc, badge.mode, art)}
                          style={{
                            paddingHorizontal: 11,
                            paddingVertical: 5,
                            borderRadius: 999,
                            backgroundColor: badge.mode === "read" ? "#E5ECE8" : "#F3EDE2",
                          }}
                        >
                          <Text
                            style={{
                              fontFamily: sansFont,
                              fontSize: 11,
                              fontWeight: "700",
                              color: badge.mode === "read" ? colors.teal : colors.ink,
                            }}
                          >
                            {badge.label}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
