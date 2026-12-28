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
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ArrowRightIcon, PlusIcon, SearchIcon, UploadIcon } from "@/components/Icons";
import {
  AksharaBrand,
  BotanicalSprig,
  DynamicBookCover,
  STORYBOOK_ASSETS,
  paperBlendStyle,
  resolveBookCoverTheme,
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

const STAGE_LABELS: Record<string, string> = {
  queued: "Uploading complete",
  parsing_layout: "Parsing pages & equations…",
  cleaning_blocks: "Cleaning chapters & layout…",
  rendering_previews: "Rendering page previews…",
  ready: "Ready to read",
  failed: "Ingestion failed",
};

type ShelfFilter = "all" | "books" | "papers" | "classical" | "offline";

export default function LibraryTabScreen() {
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
  const progressByDoc = useAksharaStore((s) => s.progressByDoc);
  const recordActivity = useAksharaStore((s) => s.recordActivity);
  const uploadJob = useAksharaStore((s) => s.uploadJob);
  const setUploadJob = useAksharaStore((s) => s.setUploadJob);
  const resetUploadJob = useAksharaStore((s) => s.resetUploadJob);
  const offlineDocIds = useAksharaStore((s) => s.offlineDocIds);
  const setOfflineDocIds = useAksharaStore((s) => s.setOfflineDocIds);
  const markDocOffline = useAksharaStore((s) => s.markDocOffline);

  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<ShelfFilter>("all");
  const [dragActive, setDragActive] = useState(false);

  const refreshLibrary = useCallback(async () => {
    const live = await fetchDocuments();
    if (live.length > 0) setDocuments(live);
  }, [setDocuments]);

  useEffect(() => {
    void refreshLibrary();
    const snap = getStorageQuotaSnapshot();
    setOfflineDocIds(snap.packs.map((p) => p.documentId));
  }, [refreshLibrary, setOfflineDocIds]);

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
      } catch (err) {
        setUploadJob({
          stage: "failed",
          progressPercent: 0,
          error:
            err instanceof Error
              ? err.message
              : "Could not reach backend API to upload this file.",
        });
      }
    },
    [setUploadJob, upsertDocument],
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

  const openDocument = (doc: DocumentSummary, mode: ReaderMode = "read") => {
    setActiveDocId(doc.id);
    setReaderMode(mode);
    recordActivity("read", { docTitle: doc.title });
    router.push(`/doc/${doc.id}?mode=${mode}`);
  };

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
      const theme = resolveBookCoverTheme(doc);
      if (filter === "offline" && !offlineDocIds.includes(doc.id)) return false;
      if (filter === "papers" && theme !== "research" && doc.source_type !== "pdf") return false;
      if (filter === "classical" && theme !== "classical") return false;
      if (filter === "books" && theme !== "garden" && doc.source_type !== "epub") return false;
      if (!q) return true;
      return (
        doc.title.toLowerCase().includes(q) ||
        doc.author.toLowerCase().includes(q) ||
        doc.detected_language.toLowerCase().includes(q) ||
        doc.source_type.toLowerCase().includes(q)
      );
    });
  }, [allDocs, filter, offlineDocIds, query]);

  const primaryDoc = allDocs[0] ?? SAMPLE_DOCUMENTS[0]!;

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
              void startUpload({ uri: "", name: dropped.name, mimeType: dropped.type, file: dropped });
            }
          },
        } as Record<string, unknown>)
      : {};

  const gridCols = isWide ? (width >= 1180 ? 5 : 4) : 2;
  const maxInnerWidth = 1140;
  const horizPad = isWide ? 36 : 16;
  const gap = isWide ? 20 : 14;
  const effectiveW = Math.min(width, maxInnerWidth + horizPad * 2) - horizPad * 2;
  const coverW = Math.max(120, Math.floor((effectiveW - gap * (gridCols - 1)) / gridCols));
  const coverH = Math.round(coverW * 1.32);

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: colors.parchment }}>
      <ScrollView
        {...webDropProps}
        contentContainerStyle={{
          paddingHorizontal: horizPad,
          paddingTop: isWide ? 20 : 10,
          paddingBottom: isWide ? 64 : 112,
          alignItems: "center",
        }}
      >
        <View style={{ width: "100%", maxWidth: maxInnerWidth, gap: isWide ? 22 : 16 }}>
          {/* === FOX READING WELCOME BANNER (Exact Storybook Library mockup) === */}
          <View
            style={{
              width: "100%",
              minHeight: isWide ? 186 : 148,
              borderRadius: 20,
              borderWidth: 1,
              borderColor: "#E3DAC5",
              backgroundColor: colors.surface,
              overflow: "hidden",
              position: "relative",
              justifyContent: "center",
            }}
          >
            <Image
              source={STORYBOOK_ASSETS.libraryFoxBanner}
              style={{
                position: "absolute",
                right: 0,
                top: 0,
                bottom: 0,
                width: isWide ? "100%" : "115%",
                height: "100%",
                opacity: isWide ? 1 : 0.42,
              }}
              resizeMode="cover"
            />
            <View
              style={{
                paddingHorizontal: isWide ? 32 : 18,
                paddingVertical: 18,
                maxWidth: isWide ? 470 : "100%",
                gap: 8,
              }}
            >
              <AksharaBrand size={isWide ? "md" : "sm"} />
              <Text style={{ fontFamily: serifFont, fontSize: isWide ? 16 : 13.5, color: colors.espresso }}>
                Where every page feels like home.
              </Text>
              <View className="flex-row flex-wrap items-center gap-2.5" style={{ marginTop: 4 }}>
                <Pressable
                  onPress={() => openDocument(primaryDoc, "read")}
                  className="flex-row items-center gap-1.5"
                  style={{
                    backgroundColor: colors.forest,
                    paddingHorizontal: 18,
                    paddingVertical: 9,
                    borderRadius: 999,
                  }}
                >
                  <Text style={{ fontFamily: sansFont, fontSize: 13, fontWeight: "700", color: "#FFFDF8" }}>
                    Start Reading
                  </Text>
                  <ArrowRightIcon size={14} color="#FFFDF8" />
                </Pressable>
                <Pressable
                  onPress={handlePickDocument}
                  className="flex-row items-center gap-1.5"
                  style={{
                    backgroundColor: "rgba(255,253,248,0.92)",
                    paddingHorizontal: 16,
                    paddingVertical: 9,
                    borderRadius: 999,
                    borderWidth: 1.4,
                    borderColor: colors.forest,
                  }}
                >
                  <PlusIcon size={14} color={colors.forest} />
                  <Text style={{ fontFamily: sansFont, fontSize: 13, fontWeight: "700", color: colors.espresso }}>
                    Upload PDF
                  </Text>
                </Pressable>
              </View>
            </View>
          </View>

          {/* === LIBRARY HEADER + SEARCH + DROPZONE === */}
          <View className="flex-row flex-wrap items-center justify-between gap-3">
            <View className="flex-row items-center gap-2">
              <Text style={{ fontFamily: serifFont, fontSize: isWide ? 34 : 26, fontWeight: "700", color: colors.espresso }}>
                Library
              </Text>
              <BotanicalSprig size={20} />
            </View>

            <View
              className="flex-row items-center gap-2"
              style={{
                flex: isWide ? 1 : undefined,
                width: isWide ? undefined : "100%",
                maxWidth: isWide ? 380 : undefined,
                backgroundColor: colors.surface,
                borderRadius: 999,
                borderWidth: 1,
                borderColor: "#DDD3BE",
                paddingHorizontal: 14,
                paddingVertical: Platform.OS === "ios" ? 10 : 4,
              }}
            >
              <SearchIcon size={16} color={colors.mutedInk} />
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder="Search your library…"
                placeholderTextColor={colors.mutedInk}
                style={{
                  flex: 1,
                  fontFamily: sansFont,
                  fontSize: 13.5,
                  color: colors.ink,
                  paddingVertical: Platform.OS === "ios" ? 0 : 7,
                }}
              />
            </View>

            {isWide && (
              <Pressable
                onPress={handlePickDocument}
                className="flex-row items-center gap-2"
                style={{
                  backgroundColor: colors.surface,
                  borderRadius: 12,
                  borderWidth: 1.2,
                  borderStyle: "dashed",
                  borderColor: "#C8BEA7",
                  paddingHorizontal: 16,
                  paddingVertical: 10,
                }}
              >
                <UploadIcon size={15} color={colors.forest} />
                <Text style={{ fontFamily: sansFont, fontSize: 12, fontWeight: "600", color: colors.mutedInk }}>
                  Drag & drop PDF, EPUB, scan
                </Text>
              </Pressable>
            )}
          </View>

          {/* Filter Pills matching mockup */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {(
              [
                { id: "all", label: "All" },
                { id: "books", label: "Books" },
                { id: "papers", label: "Research Papers" },
                { id: "classical", label: "Classical / Sanskrit" },
                { id: "offline", label: `Offline (${offlineDocIds.length})` },
              ] as const
            ).map((chip) => {
              const active = filter === chip.id;
              return (
                <Pressable
                  key={chip.id}
                  onPress={() => setFilter(chip.id)}
                  style={{
                    paddingHorizontal: 15,
                    paddingVertical: 7,
                    borderRadius: 999,
                    backgroundColor: active ? colors.forest : colors.surface,
                    borderWidth: 1,
                    borderColor: active ? colors.forestDark : "#DCD2BE",
                  }}
                >
                  <Text
                    style={{
                      fontFamily: sansFont,
                      fontSize: 12.5,
                      fontWeight: "700",
                      color: active ? "#FFFDF8" : colors.espresso,
                    }}
                  >
                    {chip.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {/* Active Upload / Dropzone card */}
          {(uploadJob.active || dragActive) && (
            <View
              style={{
                backgroundColor: colors.surface,
                borderRadius: 18,
                padding: 20,
                borderWidth: 1.5,
                borderStyle: uploadJob.active ? "solid" : "dashed",
                borderColor: uploadJob.active ? colors.borderSoft : colors.forest,
                gap: 10,
              }}
            >
              <Text style={{ fontFamily: serifFont, fontSize: 18, fontWeight: "700", color: colors.espresso }}>
                {uploadJob.active ? uploadJob.fileName : "Drop PDF, EPUB, or scan to add to your library"}
              </Text>
              {uploadJob.active && (
                <>
                  <Text style={{ fontFamily: sansFont, fontSize: 12.5, color: uploadJob.error ? colors.terracotta : colors.forest }}>
                    {uploadJob.error || `${STAGE_LABELS[uploadJob.stage] || "Processing…"} · ${uploadJob.progressPercent}%`}
                  </Text>
                  <View style={{ height: 6, borderRadius: 999, backgroundColor: colors.cardBg, overflow: "hidden" }}>
                    <View
                      style={{
                        width: `${Math.max(8, uploadJob.progressPercent)}%`,
                        height: "100%",
                        backgroundColor: uploadJob.stage === "failed" ? colors.terracotta : colors.forest,
                      }}
                    />
                  </View>
                  <View className="flex-row items-center justify-end gap-3">
                    {uploadJob.stage === "ready" && uploadJob.documentId && (
                      <Pressable
                        onPress={() => {
                          const id = uploadJob.documentId!;
                          resetUploadJob();
                          router.push(`/doc/${id}?mode=read`);
                        }}
                        style={{ backgroundColor: colors.forest, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999 }}
                      >
                        <Text style={{ fontFamily: sansFont, fontSize: 12.5, fontWeight: "700", color: "#FFFDF8" }}>
                          Open in reader →
                        </Text>
                      </Pressable>
                    )}
                    {(uploadJob.stage === "failed" || uploadJob.stage === "ready") && (
                      <Pressable onPress={resetUploadJob} style={{ paddingHorizontal: 10, paddingVertical: 6 }}>
                        <Text style={{ fontFamily: sansFont, fontSize: 12, fontWeight: "700", color: colors.mutedInk }}>
                          Dismiss
                        </Text>
                      </Pressable>
                    )}
                  </View>
                </>
              )}
            </View>
          )}

          {/* Dynamic Hardcover Book Grid */}
          {filteredDocs.length === 0 ? (
            <View
              style={{
                backgroundColor: colors.surface,
                borderRadius: 22,
                padding: 32,
                alignItems: "center",
                gap: 12,
                borderWidth: 1,
                borderColor: colors.borderSoft,
              }}
            >
              <Image
                source={STORYBOOK_ASSETS.emptyLibrary}
                style={[{ width: 150, height: 150 }, paperBlendStyle as object]}
                resizeMode="contain"
              />
              <Text style={{ fontFamily: serifFont, fontSize: 22, fontWeight: "700", color: colors.espresso }}>
                {query ? "No results found" : "Your library is empty"}
              </Text>
              <Text style={{ fontFamily: sansFont, fontSize: 13, color: colors.mutedInk, textAlign: "center", maxWidth: 340 }}>
                {query
                  ? `We couldn't find anything matching "${query}".`
                  : "Upload a book, paper, or scanned page to start reading with Akshara."}
              </Text>
              <Pressable
                onPress={query ? () => setQuery("") : handlePickDocument}
                style={{
                  backgroundColor: colors.forest,
                  paddingHorizontal: 20,
                  paddingVertical: 10,
                  borderRadius: 999,
                  marginTop: 4,
                }}
              >
                <Text style={{ fontFamily: sansFont, fontSize: 13, fontWeight: "700", color: "#FFFDF8" }}>
                  {query ? "Clear search" : "Upload a book"}
                </Text>
              </Pressable>
            </View>
          ) : (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap }}>
              {filteredDocs.map((doc) => {
                const persisted = progressByDoc[doc.id];
                const ratio = persisted?.ratio ?? doc.progress ?? 0;
                const pct = Math.round(Math.max(0, Math.min(1, ratio)) * 100);
                const cached = offlineDocIds.includes(doc.id);
                const ch = (persisted?.chapterIndex ?? doc.current_chapter ?? 0) + 1;

                return (
                  <Pressable
                    key={doc.id}
                    onPress={() => openDocument(doc, "read")}
                    accessibilityRole="button"
                    accessibilityLabel={doc.title}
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
                      <Text
                        numberOfLines={2}
                        style={{
                          fontFamily: serifFont,
                          fontSize: isWide ? 15 : 14,
                          fontWeight: "700",
                          color: colors.espresso,
                          lineHeight: 19,
                        }}
                      >
                        {doc.title}
                      </Text>
                      <Text numberOfLines={1} style={{ fontFamily: sansFont, fontSize: 11, color: colors.mutedInk }}>
                        Ch. {ch} · {doc.detected_language.toUpperCase()} · {doc.source_type.toUpperCase()}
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
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
