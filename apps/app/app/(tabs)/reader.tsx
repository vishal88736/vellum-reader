import { UploadSheet, type UploadKind } from "@/components/UploadSheet";
import { Spot, ShelfHero, cream } from "@/components/Forest";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { DocumentSummary } from "@akshara/schema";
import { colors } from "@akshara/tokens";
import * as DocumentPicker from "expo-document-picker";
import { useRouter, useLocalSearchParams } from "expo-router";
import { Alert, Platform, Pressable, ScrollView, Text, TextInput, useWindowDimensions, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { PlusIcon, SearchIcon, UploadIcon } from "@/components/Icons";
import {
  BotanicalSprig,
  DynamicBookCover,

  resolveBookCoverTheme,
  sansFont,
  serifFont,
} from "@/components/StorybookArt";
import { deleteUpload, SAMPLE_DOCUMENTS, fetchBookForOffline, fetchDocuments, uploadDocumentFile } from "@/lib/api";
import { monitorUpload } from "@/lib/ingestion";
import { useAksharaStore, type ReaderMode } from "@/lib/store";
import { downloadDocumentForOffline, getStorageQuotaSnapshot, removeOfflineDocument } from "@/services/offlineCache";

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
  const { width: screenWidth } = useWindowDimensions();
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
  const progressByDoc = useAksharaStore((s) => s.progressByDoc);
  const recordActivity = useAksharaStore((s) => s.recordActivity);
  const uploadJob = useAksharaStore((s) => s.uploadJob);
  const setUploadJob = useAksharaStore((s) => s.setUploadJob);
  const resetUploadJob = useAksharaStore((s) => s.resetUploadJob);
  const offlineDocIds = useAksharaStore((s) => s.offlineDocIds);
  const setOfflineDocIds = useAksharaStore((s) => s.setOfflineDocIds);
  const markDocOffline = useAksharaStore((s) => s.markDocOffline);

  const searchInput = useRef<React.ComponentRef<typeof TextInput>>(null);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const { search } = useLocalSearchParams<{ search?: string }>();
  useEffect(() => {
    if (search) searchInput.current?.focus();
  }, [search]);
  const [list, setList] = useState(false);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<ShelfFilter>("all");
  const [uploadKind, setUploadKind] = useState<UploadKind | null>(null);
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
      setUploadKind(null);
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
          error: err instanceof Error ? err.message : "Could not reach backend API to upload this file.",
        });
      }
    },
    [setUploadJob, upsertDocument],
  );

  const handlePickDocument = async (kind: UploadKind) => {
    const result = await DocumentPicker.getDocumentAsync({
      type: kind === "PDF" ? "application/pdf" : kind === "Book" ? "application/epub+zip" : "image/*",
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

  const [deleteError, setDeleteError] = useState("");
  function confirmDelete(doc: DocumentSummary) {
    const sample = doc.id.startsWith("sample_");
    const message = sample ? "Remove this default book from your library?" : "Delete this upload from your library and remove its reading progress? Saved marks will be kept.";
    async function remove() {
      try {
        setDeleteError("");
        if (!sample) await deleteUpload(doc.id);
        await removeOfflineDocument(doc.id);
        useAksharaStore.setState(s => {
          const blocksByDoc = {...s.blocksByDoc};
          const progressByDoc = {...s.progressByDoc};
          delete blocksByDoc[doc.id];
          delete progressByDoc[doc.id];
          return {
            blocksByDoc, progressByDoc,
            hiddenSamples: sample ? Array.from(new Set([...s.hiddenSamples,doc.id])) : s.hiddenSamples,
            documents: s.documents.filter(d=>d.id!==doc.id),
            offlineDocIds:s.offlineDocIds.filter(id=>id!==doc.id),
            ...(s.activeDocId===doc.id ? {activeDocId:null,activeBlockId:null} : {}),
            ...(s.miniPlayer?.documentId===doc.id ? {miniPlayer:null} : {}),
          };
        });
      } catch (err) { setDeleteError(err instanceof Error ? err.message : "Please retry."); }
    }
    if (Platform.OS==="web") {
      if (window.confirm(doc.title+"\n"+message)) void remove();
    } else Alert.alert(doc.title,message,[{text:"Cancel",style:"cancel"},{text:"Remove",style:"destructive",onPress:()=>void remove()}]);
  }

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

  const openDocument = (doc: DocumentSummary | undefined, mode: ReaderMode = "read") => {
    if (!doc) return router.navigate("/reader");
    setActiveDocId(doc.id);
    setReaderMode(mode);
    recordActivity("read", { docTitle: doc.title });
    router.push(`/doc/${doc.id}?mode=${mode}`);
  };

  const allDocs = useMemo(() => {
    const seen = new Set<string>();
    const combined: DocumentSummary[] = [];
    for (const d of [...documents, ...SAMPLE_DOCUMENTS]) {
      if (seen.has(d.id) || hidden.includes(d.id)) continue;
      seen.add(d.id);
      combined.push(d);
    }
    return combined;
  }, [documents, hidden]);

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

  const primaryDoc = allDocs[0];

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

  const gridCols = width >= 980 ? 5 : width >= 760 ? 4 : width >= 540 ? 3 : 2;
  const maxInnerWidth = 1080;
  const horizPad = isWide ? 30 : 16;
  const gap = isWide ? 22 : 16;
  const effectiveW = Math.min(width, maxInnerWidth + horizPad * 2) - horizPad * 2;
  const coverW = list ? 74 : Math.max(100, Math.floor((effectiveW - gap * (gridCols - 1)) / gridCols));
  const coverH = Math.round(coverW * 1.13);

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: cream }}>
      <UploadSheet
        kind={uploadKind}
        pick={handlePickDocument}
        select={(k) => {
          setDragActive(false);
          setUploadKind(k);
        }}
        dragging={dragActive}
        dropProps={webDropProps}
      />
      <ScrollView
        ref={scroll}
        {...webDropProps}
        contentContainerStyle={{
          paddingHorizontal: horizPad,
          paddingTop: isWide ? 20 : 10,
          paddingBottom: isWide ? 64 : 112,
          alignItems: "center",
        }}
      >
        <View style={{ width: "100%", maxWidth: maxInnerWidth, gap: isWide ? 22 : 16 }}>
          <ShelfHero
            width={effectiveW}
            start={() => openDocument(primaryDoc)}
            explore={() => {
              setFilter("all");
              setQuery("");
              scroll.current?.scrollTo({ y: effectiveW >= 700 ? effectiveW * 0.19 : 195 });
            }}
          />

          {/* === LIBRARY HEADER + SEARCH + DROPZONE === */}
          <View className="flex-row flex-wrap items-center justify-between gap-3">
            <View className="flex-row items-center gap-2">
              <Text
                style={{ fontFamily: serifFont, fontSize: isWide ? 32 : 24, fontWeight: "700", color: colors.espresso }}
              >
                Library
              </Text>
              {width >= 380 && <BotanicalSprig size={20} />}
            </View>

            <View
              className="flex-row items-center gap-2"
              style={{
                flex: 1,
                minWidth: 0,
                maxWidth: isWide ? 380 : undefined,
                backgroundColor: colors.surface,
                borderRadius: 999,
                borderWidth: 1,
                borderColor: "#DDD3BE",
                paddingHorizontal: isWide ? 14 : 8,
                paddingVertical: Platform.OS === "ios" ? 10 : 4,
              }}
            >
              <SearchIcon size={16} color={colors.mutedInk} />
              <TextInput
                ref={searchInput}
                value={query}
                onChangeText={setQuery}
                placeholder={isWide ? "Search your library…" : "Search"}
                placeholderTextColor={colors.mutedInk}
                style={{
                  flex: 1,
                  minWidth: 0,
                  fontFamily: sansFont,
                  fontSize: 13.5,
                  color: colors.ink,
                  paddingVertical: Platform.OS === "ios" ? 0 : 7,
                }}
              />
            </View>

            <Pressable
              accessibilityRole="button"
              onPress={() => setUploadKind("PDF")}
              style={{
                borderRadius: 40,
                backgroundColor: "#006225",
                paddingHorizontal: isWide ? 22 : 12,
                height: 42,
                flexDirection: "row",
                alignItems: "center",
                gap: 5,
              }}
            >
              <PlusIcon color="white" />
              <Text style={{ color: "white", fontSize: isWide ? 16 : 13, fontWeight: "600" }}>
                {isWide ? "Upload PDF" : "Upload"}
              </Text>
            </Pressable>
            {isWide && (
              <Pressable
                onPress={() => setUploadKind("Book")}
                accessibilityRole="button"
                style={{
                  borderWidth: 1,
                  borderRadius: 32,
                  borderColor: colors.forest,
                  paddingHorizontal: 20,
                  height: 42,
                  justifyContent: "center",
                }}
              >
                <Text style={{ fontWeight: "600", fontSize: 16, color: colors.forest }}>＋ Book</Text>
              </Pressable>
            )}
            {width >= 1080 && Platform.OS === "web" && (
              <Pressable
                onPress={() => setUploadKind("PDF")}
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

          {deleteError ? <Text accessibilityRole="alert" style={{color:"#912d23"}}>{deleteError}</Text> : null}
          {/* Filter Pills matching mockup */}
          <View style={{ flexDirection: "row", gap: 8, borderTopWidth: 1, borderColor: "#ded6c6", paddingTop: 12 }}>
            <View style={{ flex: 1, flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              {(
                [
                  { id: "all", label: "All" },
                  { id: "books", label: "Books" },
                  { id: "papers", label: width < 540 ? "Papers" : "Research Papers" },
                  { id: "classical", label: width < 540 ? "Classical" : "Classical / Sanskrit" },
                  { id: "offline", label: `Offline (${offlineDocIds.length})` },
                ] as const
              ).map((chip) => {
                const active = filter === chip.id;
                return (
                  <Pressable
                    key={chip.id}
                    onPress={() => setFilter(chip.id)}
                    style={{
                      paddingHorizontal: isWide ? 15 : 9,
                      paddingVertical: isWide ? 9 : 8,
                      borderRadius: 999,
                      backgroundColor: active ? "#006225" : cream,
                      borderWidth: 1,
                      borderColor: active ? colors.forestDark : "#879277",
                    }}
                  >
                    <Text
                      style={{
                        fontFamily: sansFont,
                        fontSize: isWide ? 14 : 12,
                        fontWeight: "700",
                        color: active ? "#FFFDF8" : colors.espresso,
                      }}
                    >
                      {chip.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {[false, true].map((value) => (
              <Pressable
                key={String(value)}
                accessibilityRole="button"
                accessibilityLabel={value ? "List view" : "Grid view"}
                accessibilityState={{ selected: list === value }}
                onPress={() => setList(value)}
                style={{
                  width: isWide ? 40 : 34,
                  height: isWide ? 38 : 34,
                  alignItems: "center",
                  justifyContent: "center",
                  borderWidth: 1,
                  borderRadius: 10,
                  borderColor: list === value ? colors.forest : colors.borderSoft,
                }}
              >
                <Text style={{ fontSize: 22, color: list === value ? colors.forest : colors.mutedInk }}>
                  {value ? "☰" : "▦"}
                </Text>
              </Pressable>
            ))}
          </View>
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
                  <Text
                    style={{
                      fontFamily: sansFont,
                      fontSize: 12.5,
                      color: uploadJob.error ? colors.terracotta : colors.forest,
                    }}
                  >
                    {uploadJob.error ||
                      `${STAGE_LABELS[uploadJob.stage] || "Processing…"} · ${uploadJob.progressPercent}%`}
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
                        style={{
                          backgroundColor: colors.forest,
                          paddingHorizontal: 14,
                          paddingVertical: 8,
                          borderRadius: 999,
                        }}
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
              <Spot name={query?"search":"empty"} width={175}/>
              <Text style={{ fontFamily: serifFont, fontSize: 22, fontWeight: "700", color: colors.espresso }}>
                {query ? "No results found" : "Your library is empty"}
              </Text>
              <Text
                style={{
                  fontFamily: sansFont,
                  fontSize: 13,
                  color: colors.mutedInk,
                  textAlign: "center",
                  maxWidth: 340,
                }}
              >
                {query
                  ? `We couldn't find anything matching "${query}".`
                  : "Upload a book, paper, or scanned page to start reading with Akshara."}
              </Text>
              <Pressable
                onPress={query ? () => setQuery("") : () => setUploadKind("PDF")}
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
                    accessibilityRole="link"
                    accessibilityLabel={doc.title}
                    style={
                      list
                        ? {
                            width: "100%",
                            flexDirection: "row",
                            alignItems: "center",
                            gap: 18,
                            borderBottomWidth: 1,
                            borderColor: colors.borderSoft,
                            paddingBottom: 12,
                          }
                        : { width: coverW, gap: 8 }
                    }
                  >
                    <DynamicBookCover
                      doc={doc}
                      width={coverW}
                      height={coverH}
                      showBookmark
                      isBookmarked={cached}
                      onBookmarkPress={() => void toggleOfflinePack(doc)}
                    />
                    <View style={{ gap: 5, flex: list ? 1 : undefined }}>
                      <Text
                        numberOfLines={2}
                        style={{
                          fontFamily: serifFont,
                          fontSize: isWide ? 17 : 15,
                          fontWeight: "700",
                          color: colors.espresso,
                          lineHeight: isWide ? 21 : 18,
                        }}
                      >
                        {doc.title}
                      </Text>
                      <Text numberOfLines={1} style={{ fontFamily: sansFont, fontSize: 11, color: colors.mutedInk }}>
                        Ch. {ch} · {doc.detected_language.toUpperCase()} · {doc.source_type.toUpperCase()}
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
                      <Pressable accessibilityRole="button" accessibilityLabel={"Remove " + doc.title}
                        onPress={event=>{event.stopPropagation();confirmDelete(doc);}}
                        style={{alignSelf:"flex-start",paddingVertical:8,paddingRight:12}}>
                        <Text style={{fontFamily:sansFont,fontSize:13,color:"#8a422e"}}>{doc.id.startsWith("sample_") ? "Remove" : "Delete"}</Text>
                      </Pressable>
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
