import { Modal } from "react-native";
import { TranslateLanguagePicker } from "@/components/reader/LanguagePicker";
import { stories } from "@/lib/stories";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
  BookmarkIcon,
  ChevronDownIcon,
  ComicPanelsIcon,
  HeadphonesIcon,
  SearchIcon,
} from "@/components/Icons";
import { DynamicBookCover, STORYBOOK_ASSETS, paperBlendStyle } from "@/components/StorybookArt";
import { VoiceStage } from "@/components/audio/VoiceStage";
import { ComicView } from "@/components/comic/ComicView";
import { ReflowView } from "@/components/reader/ReflowView";
import { TypographySheet } from "@/components/reader/TypographySheet";
import {
  SAMPLE_DOCUMENTS,
  fetchDocumentBlocks, fetchOutline, sourceChapter,
  fetchDocuments,
  fetchDocumentStatus,
  translateStoredBlock,
  isSampleDocument,
} from "@/lib/api";
import { getTranslateLanguage } from "@/lib/languages";
import { useAksharaStore, type ReaderMode } from "@/lib/store";
import { getOfflineBlocks } from "@/services/offlineCache";
import { Image } from "react-native";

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
  const { id, mode: modeParam, tool, source } = useLocalSearchParams<{ source?: string; id: string; mode?: string; tool?: string }>();
  const documentId = id ?? "sample_attention";
  const router = useRouter();
  const { width } = useWindowDimensions();
  const [hydrated, setHydrated] = useState(false);
  const isWide = hydrated && width >= 768;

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
  const targetLanguage = useAksharaStore((s) => s.targetLanguage);
  const [showLanguage, setShowLanguage] = useState(false);
  const setLanguage = useAksharaStore((s) => s.setTargetLanguage);
  const isStory = stories.some((s) => s.id === documentId);
  const activeLangMeta = getTranslateLanguage(targetLanguage);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [chromeVisible, setChromeVisible] = useState(true);
  const [aaOpen, setAaOpen] = useState(tool === "zoom");
  const [peekOpen, setPeekOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [askSheetTrigger, setAskSheetTrigger] = useState(0);
  const readScrollYRef = useRef(0);
  const preferActiveBlockOnMountRef = useRef(false);

  const consumeRestore = useCallback(() => {
    preferActiveBlockOnMountRef.current = false;
  }, []);

  // Always reveal the top bar when switching modes (Read / Podcast / Comic)
  // so Library / Read controls are never stranded offscreen after scrolling.
  useEffect(() => {
    setChromeVisible(true);
  }, [readerMode]);

  const doc = documents.find((d) => d.id === documentId) ??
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

  const [translateChapter, setTranslateChapter] = useState(false);
  const [translation, setTranslation] = useState<{key:string;lines:Record<string,string>;failed:boolean}>({key:"",lines:{},failed:false});
  const [translationAttempt, setTranslationAttempt] = useState(0);
  const savedChapter = useAksharaStore((s) => s.progressByDoc[documentId]?.chapterIndex);
  const upsertDocument = useAksharaStore((s) => s.upsertDocument);
  const initialChapter = sourceChapter(source ?? "") ?? savedChapter ?? doc.current_chapter;
  const [chapter, setChapter] = useState(initialChapter);
  const pendingSource = useRef<string | undefined>(source);
  const [jumpVersion, setJumpVersion] = useState(0);
  const [chapterMenu, setChapterMenu] = useState(false);
  const [retry, setRetry] = useState(0);
  const [statusText, setStatusText] = useState("Opening book…");
  const blocks = blocksByDoc[documentId] ?? [];

  useEffect(() => {
    pendingSource.current = source;
    const restore = () => {
      const progress = useAksharaStore.getState().progressByDoc[documentId];
      setChapter(sourceChapter(source ?? "") ?? progress?.chapterIndex ?? doc.current_chapter);
      setHydrated(true);
    };
    setChapterMenu(false);
    readScrollYRef.current = 0;
    preferActiveBlockOnMountRef.current = false;
    if (useAksharaStore.persist.hasHydrated()) restore();
    else return useAksharaStore.persist.onFinishHydration(restore);
  }, [documentId, source]);

  useEffect(() => {
    if (!hydrated) return;
    setActiveDocId(documentId);
    recordActivity("read", { docTitle: doc.title });
    if (modeParam === "read" || modeParam === "comic" || modeParam === "listen") {
      setReaderMode(modeParam);
    } else {
      // Opening a book without an explicit mode always lands straight in calm prose.
      setReaderMode("read");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, documentId, modeParam, setActiveDocId, setReaderMode]);

  useEffect(() => {
    if (!hydrated) return;
    let alive = true;
    readScrollYRef.current = 0;
    setLoading(true);
    setChromeVisible(true);
    setError(null);
    const showBlocks = (items: typeof blocks) => {
      const state = useAksharaStore.getState();
      const saved = state.progressByDoc[documentId];
      const wanted = pendingSource.current ?? (saved?.chapterIndex === chapter ? saved.blockId : undefined);
      const index = Math.max(0, items.findIndex(b => b.block_id === wanted));
      const target = items[index];
      if (!target) return;
      preferActiveBlockOnMountRef.current = index > 0;
      pendingSource.current = undefined;
      setDocumentBlocks(documentId, items);
      setActiveBlockId(target.block_id);
      if (saved?.blockId !== target.block_id || saved.chapterIndex !== chapter) {
        const total = state.documents.find(d => d.id === documentId)?.total_chapters ?? 1;
        state.updateProgress(documentId, {
          blockId: target.block_id, chapterIndex: chapter, pageNumber: target.page_number,
          ratio: (chapter + index / items.length) / Math.max(total, chapter + 1),
        });
      }
    };
    const load = async () => {
      if (!isSampleDocument(documentId)) {
        let status = await fetchDocumentStatus(documentId);
        while (alive && status.status !== "ready") {
          if (status.status === "failed") throw new Error(status.error || "Book processing failed.");
          setStatusText(
            status.stage === "queued"
              ? "Waiting to process this book…"
              : `Preparing pages · ${status.progress_percent}%`,
          );
          await new Promise((resolve) => setTimeout(resolve, 1500));
          if (!alive) return [];
          status = await fetchDocumentStatus(documentId);
        }
        if (!alive) return [];
        if (
          !documents.some(
            (d) => d.id === documentId && d.status === "ready" && d.total_chapters === status.total_chapters,
          )
        ) {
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
        showBlocks(items);
      })
      .catch(async (err) => {
        const cached = (await getOfflineBlocks(documentId))?.filter((b) => b.chapter_index === chapter);
        if (!alive) return;
        if (cached && cached.length > 0) {
          showBlocks(cached);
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
  }, [hydrated, documentId, chapter, retry, source]);

  const [outline,setOutline] = useState<Awaited<ReturnType<typeof fetchOutline>>>();
  useEffect(() => {
    let cancelled = false;
    setOutline(undefined);
    if (hydrated && doc.status === "ready" && !isSampleDocument(documentId) && doc.total_blocks > 0) {
      void fetchOutline(documentId).then(data => {
        if (!cancelled) setOutline(data);
      }).catch(() => {});
    }
    return () => { cancelled = true; };
  }, [hydrated, documentId, doc.status, doc.total_blocks]);
  const paper = Boolean(outline?.research);
  const translated = useRef(new Map<string,Record<string,string>>());
  const translationKey = [documentId,chapter,targetLanguage].join("/");
  const translating = translateChapter && readerMode === "read" && targetLanguage !== doc.detected_language;
  const lines = useMemo(() => translation.key === translationKey ? translation.lines : translated.current.get(translationKey) ?? {},
    [translation.key, translation.lines, translationKey]);
  const displayedBlocks = useMemo(() => translating
    ? blocks.map(b => lines[b.block_id] ? {...b, text:lines[b.block_id]!} : b)
    : blocks, [blocks, lines, translating]);
  useEffect(()=>{
    if (!translating || loading || !blocks.length || blocks[0]?.chapter_index !== chapter) return;
    const controller = new AbortController();
    const {signal} = controller;
    const pending = blocks.filter(b=>!lines[b.block_id]);
    async function translate() {
      setTranslation({key:translationKey,lines,failed:false});
      try {
        for (const block of pending) {
          if(signal.aborted) return;
          const text = block.type==="equation" || block.type==="table" || !block.text.trim() ? block.text :
            await translateStoredBlock(documentId,block.block_id,targetLanguage,signal);
          if(signal.aborted) return;
          translated.current.set(translationKey,{...translated.current.get(translationKey),[block.block_id]:text});
          setTranslation(prev=>({...prev,lines:{...prev.lines,[block.block_id]:text}}));
        }
      } catch {
        if (!signal.aborted) setTranslation(prev=>({...prev,failed:true}));
      }
    }
    void translate();
    return ()=>controller.abort();
  },[translating,loading,translationKey,blocks,translationAttempt]);

  function openSource(blockId: string) {
    const next = sourceChapter(blockId) ?? chapter;
    setAskSheetTrigger(0);
    setChapterMenu(false);
    setTranslateChapter(false);
    readScrollYRef.current = 0;
    if (next !== chapter) {
      pendingSource.current = blockId;
      setLoading(true);
      setChapter(next);
    } else {
      const idx = blocks.findIndex(b => b.block_id === blockId);
      const target = blocks[idx];
      if (!target) return;
      preferActiveBlockOnMountRef.current = true;
      setActiveBlockId(blockId);
      useAksharaStore.getState().updateProgress(documentId, {
        blockId, chapterIndex: chapter, pageNumber: target.page_number,
        ratio: (chapter + idx / blocks.length) / Math.max(1, doc.total_chapters),
      });
      setJumpVersion(n => n+1);
    }
    setReaderMode("read");
  }

  // The static [id] page has no document title until the client resolves the URL.
  if (!hydrated) return <View style={{ flex: 1, backgroundColor: colors.parchment }} />;

  const isNight = typography.theme === "night";
  const pageBg = typography.theme === "night" ? "#141210" : typography.theme === "light" ? "#FFFFFF" : colors.parchment;
  const surfaceBg = isNight ? "#1E1B17" : typography.theme === "light" ? "#FFFFFF" : colors.surface;
  const ink = isNight ? "#F2EDE2" : "#1D1B18";
  const muted = isNight ? "#B2ADA2" : colors.mutedInk;
  const subtlePill = isNight ? "#2A2620" : typography.theme === "light" ? "#F3F1EC" : "#F3EDE0";
  const border = isNight ? "rgba(242,237,226,0.14)" : "#E2DAC6";
  const accent = isNight ? colors.gold : colors.forest;

  const activeIdx = Math.max(
    0,
    blocks.findIndex((b) => b.block_id === activeBlockId),
  );
  const progressRatio = blocks.length > 0 ? Math.min(1, (activeIdx + 1) / blocks.length) : 0;
  const remainingWords = blocks
    .slice(activeIdx)
    .reduce((sum, blk) => sum + blk.text.trim().split(/\s+/).filter(Boolean).length, 0);
  const minutesLeft = Math.max(1, Math.ceil(remainingWords / 220));
  const showFullPdfLabel = hydrated && width >= 560;
  const topBarVisible = chromeVisible || readerMode !== "read";

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: pageBg }}>
      {translating && <View style={{backgroundColor:surfaceBg,flexDirection:"row",alignItems:"center",gap:12,padding:10}}>
        <Text style={{flex:1,color:ink}}>{activeLangMeta.label} · {Object.keys(lines).length}/{blocks.length}</Text>
        {translation.failed && <Pressable onPress={()=>setTranslationAttempt(n=>n+1)}><Text style={{color:ink}}>Retry translation</Text></Pressable>}
        <Pressable onPress={()=>setTranslateChapter(false)}><Text style={{color:ink}}>Show original</Text></Pressable>
      </View>}
      {/* Storybook Forest Top Reader Bar matching reference dual-screen mockup */}
      {topBarVisible && (
        <View
          className="flex-row items-center justify-between gap-2"
          style={{
            paddingHorizontal: isWide ? Math.max(24, (width - 1160) / 2) : 12,
            paddingTop: 8,
            paddingBottom: 8,
            backgroundColor: surfaceBg,
            borderBottomWidth: 1,
            borderBottomColor: border,
          }}
        >
          <View className="flex-row items-center gap-2.5" style={{ flex: 1, minWidth: 0 }}>
            <Pressable
              onPress={() => router.replace("/reader")}
              accessibilityRole="button"
              accessibilityLabel="Back to Library"
              style={{
                paddingHorizontal: 10,
                height: 34,
                borderRadius: 999,
                backgroundColor: subtlePill,
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
            >
              <Text style={{ fontFamily: sansFont, fontSize: 12.5, fontWeight: "700", color: ink }}>‹ Library</Text>
            </Pressable>

            {isWide && <DynamicBookCover doc={doc} width={28} height={38} />}

            <Pressable
              style={{ flex: 1, minWidth: 0, paddingVertical: 2 }}
              accessibilityRole="button"
              accessibilityLabel="Choose chapter"
              disabled={doc.total_chapters <= 1}
              onPress={() => setChapterMenu((visible) => !visible)}
            >
              <View className="flex-row items-center gap-1" style={{ minWidth: 0 }}>
                <Text
                  numberOfLines={1}
                  style={{
                    flexShrink: 1,
                    fontFamily: serifFont,
                    fontSize: isWide ? 15.5 : 13.5,
                    fontWeight: "700",
                    color: isNight ? "#F2EDE2" : colors.espresso,
                    minWidth: 0,
                  }}
                >
                  {doc.title}
                </Text>
                {doc.total_chapters > 1 && <ChevronDownIcon size={13} color={muted} />}
              </View>
              <Text numberOfLines={1} style={{ fontFamily: sansFont, fontSize: 10.5, color: muted }}>
                {outline?.labels[chapter] ?? `Ch. ${chapter+1}`} · {doc.author}
              </Text>
            </Pressable>
          </View>

          <View className="flex-row items-center gap-1.5" style={{ flexShrink: 0 }}>
            <Pressable
              onPress={() => setAaOpen(true)}
              accessibilityRole="button"
              accessibilityLabel="Typography and theme controls"
              style={{
                width: 36,
                height: 34,
                borderRadius: 999,
                borderWidth: 1.2,
                borderColor: accent,
                backgroundColor: isNight ? "#24221D" : "#FFFFFF",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Text style={{ fontFamily: serifFont, fontSize: 13.5, fontWeight: "700", color: accent }}>Aa</Text>
            </Pressable>

            {readerMode === "read" && isStory ? null : readerMode === "read" ? (
              <Pressable
                onPress={() => setPeekOpen((p) => !p)}
                accessibilityRole="button"
                accessibilityLabel={peekOpen ? "Switch to reflow text" : "Original PDF"}
                style={{
                  paddingHorizontal: 11,
                  height: 34,
                  borderRadius: 999,
                  backgroundColor: peekOpen ? colors.forest : subtlePill,
                  borderWidth: 1,
                  borderColor: peekOpen ? colors.forestDark : border,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Text
                  style={{
                    fontFamily: sansFont,
                    fontSize: 11.5,
                    fontWeight: "700",
                    color: peekOpen ? "#FFFDF8" : ink,
                  }}
                >
                  {peekOpen ? "Reflow" : showFullPdfLabel ? "Original PDF" : "PDF"}
                </Text>
              </Pressable>
            ) : (
              <Pressable
                onPress={() => setReaderMode("read")}
                accessibilityRole="button"
                accessibilityLabel="Back to reading prose"
                style={{
                  paddingHorizontal: 11,
                  height: 34,
                  borderRadius: 999,
                  backgroundColor: subtlePill,
                  borderWidth: 1,
                  borderColor: border,
                  alignItems: "center",
                  justifyContent: "center",
                  flexDirection: "row",
                  gap: 4,
                }}
              >
                <BookOpenIcon size={13} color={ink} />
                <Text style={{ fontFamily: sansFont, fontSize: 11.5, fontWeight: "700", color: ink }}>Read</Text>
              </Pressable>
            )}

            {width >= 360 && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Translation language"
                onPress={() => setShowLanguage(true)}
                style={{
                  paddingHorizontal: 9,
                  height: 34,
                  borderRadius: 999,
                  backgroundColor: subtlePill,
                  borderWidth: 1,
                  borderColor: border,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Text style={{ fontFamily: sansFont, fontSize: 11, fontWeight: "700", color: ink }}>
                  {activeLangMeta.shortLabel} ▾
                </Text>
              </Pressable>
            )}

            {width >= 390 && (
              <Pressable
                onPress={() => router.navigate("/vault")}
                accessibilityRole="button"
                accessibilityLabel="Open Marks"
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 17,
                  backgroundColor: subtlePill,
                  borderWidth: 1,
                  borderColor: border,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <BookmarkIcon size={15} color={ink} />
              </Pressable>
            )}
          </View>
        </View>
      )}

      {topBarVisible && doc.total_chapters > 1 && (
        <View style={{ paddingHorizontal: 16, paddingBottom: 6 }}>
          <View className="flex-row items-center justify-between">
            <Pressable disabled={chapter === 0} onPress={() => setChapter(chapter - 1)} accessibilityRole="button">
              <Text style={{ padding: 8, color: chapter === 0 ? muted : ink }}>‹ Previous</Text>
            </Pressable>
            <Pressable onPress={() => setChapterMenu(!chapterMenu)} accessibilityRole="button">
              <Text style={{ fontWeight: "700", color: ink }}>
                {paper ? "Section" : "Chapter"} {chapter + 1} of {doc.total_chapters} ▾
              </Text>
            </Pressable>
            <Pressable
              disabled={chapter + 1 >= doc.total_chapters}
              onPress={() => setChapter(chapter + 1)}
              accessibilityRole="button"
            >
              <Text style={{ padding: 8, color: chapter + 1 >= doc.total_chapters ? muted : ink }}>Next ›</Text>
            </Pressable>
          </View>
          {chapterMenu && (
            <ScrollView style={{maxHeight:225}} contentContainerStyle={{ gap: 4, padding: 8 }}>
              {Array.from({ length: doc.total_chapters }, (_, i) => (
                <Pressable
                  key={i}
                  accessibilityRole="button"
                  accessibilityLabel={outline?.labels[i] ?? `Chapter ${i + 1}`}
                  onPress={() => {
                    setChapter(i);
                    setChapterMenu(false);
                  }}
                  style={{ padding: 10, borderRadius: 10, backgroundColor: i === chapter ? colors.teal : subtlePill }}
                >
                  <Text style={{ color: i === chapter ? colors.surface : ink }}>{outline?.labels[i] ?? `Chapter ${i+1}`}</Text>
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
          key={jumpVersion}
          onOpenSource={openSource}
          initialTool={tool}
          documentId={documentId}
          documentTitle={doc.title}
          sourceLanguage={translating ? targetLanguage : doc.detected_language}
          paper={paper}
          totalChapters={doc.total_chapters}
          author={doc.author}
          blocks={displayedBlocks}
          onChromeVisibilityChange={setChromeVisible}
          peekOpen={peekOpen}
          onPeekOpenChange={setPeekOpen}
          searchOpen={searchOpen}
          onSearchOpenChange={setSearchOpen}
          askSheetTrigger={askSheetTrigger}
          initialScrollY={readScrollYRef.current}
          preferActiveBlockOnMount={preferActiveBlockOnMountRef.current}
          onScrollPositionChange={(y) => {
            readScrollYRef.current = y;
          }}
          onConsumeScrollRestore={consumeRestore}
        />
      ) : readerMode === "comic" ? (
        <ComicView
          paper={paper}
          documentId={documentId}
          documentTitle={doc.title}
          chapterIndex={chapter}
          blocks={blocks}
          onOpenBlockInReadMode={openSource}
        />
      ) : (
        <VoiceStage
          paper={paper}
          initialMode="podcast"
          documentId={documentId}
          documentTitle={doc.title}
          chapterIndex={chapter}
          blocks={blocks}
          onCiteBlock={openSource}
        />
      )}

      {/* Flat Storybook Forest Bottom Bar: progress left | Search · Podcast · Comic · Ask Akshu */}
      <SafeAreaView
        edges={["bottom"]}
        style={{
          backgroundColor: surfaceBg,
          borderTopWidth: 1,
          borderTopColor: border,
          paddingHorizontal: isWide ? Math.max(24, (width - 1160) / 2) : 12,
          paddingTop: 8,
          paddingBottom: isWide ? 10 : 8,
        }}
      >
        <View
          style={{
            flexDirection: isWide ? "row" : "column",
            alignItems: "center",
            justifyContent: "space-between",
            gap: isWide ? 24 : 6,
            width: "100%",
          }}
        >
          <View
            className="flex-row items-center gap-2.5"
            style={{ width: isWide ? Math.min(310, width * 0.32) : "100%", justifyContent: isWide ? "flex-start" : "space-between" }}
          >
            <Text style={{ fontFamily: sansFont, fontSize: 11.5, fontWeight: "600", color: muted }}>
              {paper?"Sec.":"Ch."} {chapter + 1} · ~{minutesLeft} min left
            </Text>
            <View
              style={{
                flex: 1,
                maxWidth: 160,
                height: 5,
                borderRadius: 999,
                backgroundColor: isNight ? "#332F28" : "#E3DBC9",
                overflow: "hidden",
              }}
            >
              <View
                style={{
                  width: `${Math.round(progressRatio * 100)}%`,
                  height: "100%",
                  backgroundColor: accent,
                  borderRadius: 999,
                }}
              />
            </View>
          </View>

          <View
            className="flex-row items-center justify-around"
            style={{
              flex: isWide ? 1 : undefined,
              width: isWide ? undefined : "100%",
              maxWidth: isWide ? 630 : 420,
              gap: 4,
            }}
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
                borderRadius: 12,
                alignItems: "center",
                justifyContent: "center",
                flexDirection: isWide ? "row" : "column",
                gap: isWide ? 6 : 2,
              }}
            >
              <SearchIcon size={16} color={ink} strokeWidth={1.9} />
              <Text style={{ fontFamily: sansFont, fontSize: isWide ? 15 : 11, fontWeight: "600", color: ink }}>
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
                    borderRadius: 12,
                    backgroundColor: active ? (isNight ? "rgba(232,182,85,0.18)" : colors.sageWash) : "transparent",
                    alignItems: "center",
                    justifyContent: "center",
                    flexDirection: isWide ? "row" : "column",
                    gap: isWide ? 6 : 2,
                  }}
                >
                  <Icon size={16} color={active ? accent : ink} strokeWidth={active ? 2.15 : 1.75} />
                  <Text
                    style={{
                      fontFamily: sansFont,
                      fontSize: isWide ? 15 : 11,
                      fontWeight: active ? "700" : "600",
                      color: active ? accent : ink,
                    }}
                  >
                    {label}
                  </Text>
                </Pressable>
              );
            })}

            <Pressable
              onPress={() => {
                if (readerMode !== "read") setReaderMode("read");
                setAskSheetTrigger((n) => n + 1);
              }}
              accessibilityRole="button"
              accessibilityLabel="Ask Akshu"
              style={{
                flex: 1,
                height: 38,
                borderRadius: 12,
                alignItems: "center",
                justifyContent: "center",
                flexDirection: isWide ? "row" : "column",
                gap: isWide ? 5 : 2,
              }}
            >
              <Image
                source={STORYBOOK_ASSETS.akshuBear}
                style={[
                  { width: isWide ? 22 : 18, height: isWide ? 22 : 18, borderRadius: 11 },
                  isNight ? {} : (paperBlendStyle as object),
                ]}
                resizeMode="contain"
              />
              <Text style={{ fontFamily: sansFont, fontSize: isWide ? 15 : 11, fontWeight: "600", color: ink }}>
                Ask Akshu
              </Text>
            </Pressable>
          </View>
        </View>
      </SafeAreaView>

      <Modal visible={showLanguage} transparent animationType="fade" onRequestClose={() => setShowLanguage(false)}>
        <Pressable
          onPress={() => setShowLanguage(false)}
          style={{
            flex: 1,
            paddingHorizontal: 14,
            paddingTop: 68,
            alignItems: "flex-end",
            backgroundColor: "rgba(0,0,0,.18)",
          }}
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={{
              padding: 16,
              gap: 14,
              width: "100%",
              maxWidth: 360,
              backgroundColor: surfaceBg,
              borderRadius: 16,
              borderWidth: 1,
              borderColor: border,
            }}
          >
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <Text style={{ fontFamily: serifFont, color: ink, fontSize: 19 }}>Translate to</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close language picker"
                onPress={() => setShowLanguage(false)}
                hitSlop={10}
              >
                <Text style={{ fontSize: 18, color: ink }}>×</Text>
              </Pressable>
            </View>
            {readerMode==="read" && <Text style={{color:ink}}>Choose a language to translate this chapter.</Text>}
            <TranslateLanguagePicker
              value={targetLanguage}
              isNight={isNight}
              onChange={(lang) => {
                setLanguage(lang);
                setTranslateChapter(readerMode === "read");
                setShowLanguage(false);
              }}
            />
          </Pressable>
        </Pressable>
      </Modal>
      <TypographySheet visible={aaOpen} onClose={() => setAaOpen(false)} />
    </SafeAreaView>
  );
}
