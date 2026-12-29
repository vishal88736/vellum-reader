import {RetentionDemo} from "./RetentionDemo";
import {Spot,Art,featureArt} from "../Forest";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ContentBlock } from "@akshara/schema";
import { colors, fontFamilies } from "@akshara/tokens";
import {
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  useWindowDimensions,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
} from "react-native";
import { STORYBOOK_ASSETS, paperBlendStyle } from "@/components/StorybookArt";
import { FallbackChip } from "@/components/FallbackChip";
import { BookmarkIcon, CloseIcon, ExpandIcon, GlobeIcon, SearchIcon, SparkleIcon } from "@/components/Icons";
import { MilestoneSheet, type MilestoneData } from "@/components/MilestoneSheet";
import { computeMemoryRestoredPercent, type AskAkshuResponse } from "@akshara/schema";
import { DecodeFormulaSheet } from "@/components/reader/DecodeFormulaSheet";
import {
  FigurePreviewArt,
  MediaLightboxModal,
  MediaTableGrid,
} from "@/components/reader/MediaLightboxModal";
import { OriginalPagePeek } from "@/components/reader/OriginalPagePeek";
import { SimulationCard } from "@/components/reader/SimulationCard";
import { TranslatePopover, type SelectionTarget } from "@/components/reader/TranslatePopover";
import { useAksharaAudio } from "@akshara/audio";
import { mediaUrl } from "@/lib/account";
import { absoluteApiUrl, askAkshuQuestion, searchDocument, isSampleDocument } from "@/lib/api";
import { getTranslateLanguage } from "@/lib/languages";
import { LINE_HEIGHT_MULTIPLIERS, useAksharaStore, type ReaderColumnWidth } from "@/lib/store";

const HIGHLIGHT_SWATCHES = [
  { id: "gold", bg: "#F5DC9B", darkBg: "#3D331B", dot: "#F2C96B", label: "Gold highlight" },
  { id: "peach", bg: "#F6DDD2", darkBg: "#422720", dot: "#EFA990", label: "Peach highlight" },
  { id: "sage", bg: "#DCE9DC", darkBg: "#1F3631", dot: "#76AF7A", label: "Sage highlight" },
  { id: "slate", bg: "#DCE6EE", darkBg: "#22303A", dot: "#87A6BD", label: "Blue-slate highlight" },
] as const;

type HighlightId = (typeof HIGHLIGHT_SWATCHES)[number]["id"];

function canDecodeBlock(blk: ContentBlock, snippet?: string | null): boolean {
  if (blk.type === "equation") return true;
  const sample = (snippet || blk.text).trim();
  return /[=^∑∫√λσΔαβθ]|[\u0900-\u097F]/.test(sample);
}

const COLUMN_MAX_WIDTH: Record<ReaderColumnWidth, number> = {
  narrow: 560,
  balanced: 680,
  wide: 840,
};

interface ReflowViewProps {
  documentId: string;
  documentTitle: string;
  onOpenSource?: (blockId: string) => void;
  paper?: boolean;
  totalChapters?: number;
  sourceLanguage: string;
  author?: string;
  blocks: ContentBlock[];
  onChromeVisibilityChange?: (visible: boolean) => void;
  peekOpen: boolean;
  onPeekOpenChange: (open: boolean) => void;
  searchOpen?: boolean;
  onSearchOpenChange?: (open: boolean) => void;
  initialTool?: string;
  askSheetTrigger?: number;
  initialScrollY?: number;
  preferActiveBlockOnMount?: boolean;
  onScrollPositionChange?: (y: number) => void;
  onConsumeScrollRestore?: () => void;
}

const monoFont = Platform.select({
  ios: "Menlo",
  android: "monospace",
  default: '"JetBrains Mono", ui-monospace, SFMono-Regular, monospace',
});

const sansFont = Platform.select({
  ios: fontFamilies.sans.native,
  android: fontFamilies.sans.android,
  default: fontFamilies.sans.web,
});

function resolveFontFamily(kind: "serif" | "sans" | "indic"): string {
  if (kind === "sans") {
    return Platform.select({
      ios: fontFamilies.sans.native,
      android: fontFamilies.sans.android,
      default: fontFamilies.sans.web,
    })!;
  }
  if (kind === "indic") {
    return Platform.select({
      ios: "Kohinoor Devanagari",
      android: "Noto Serif Devanagari",
      default: '"Noto Serif Devanagari", "Newsreader", Georgia, serif',
    })!;
  }
  return Platform.select({
    ios: fontFamilies.serif.native,
    android: fontFamilies.serif.android,
    default: fontFamilies.serif.web,
  })!;
}

export function ReflowView({
  documentId,
  documentTitle,
  sourceLanguage,
  onOpenSource,
  paper = false,
  totalChapters = 1,
  author,
  blocks,
  onChromeVisibilityChange,
  peekOpen,
  onPeekOpenChange,
  searchOpen = false,
  onSearchOpenChange,
  initialTool,
  askSheetTrigger = 0,
  initialScrollY = 0,
  preferActiveBlockOnMount = false,
  onScrollPositionChange,
  onConsumeScrollRestore,
}: ReflowViewProps) {
  const { width } = useWindowDimensions();
  const isWide = width >= 768;

  const typography = useAksharaStore((s) => s.typography);
  const activeBlockId = useAksharaStore((s) => s.activeBlockId);
  const setActiveBlockId = useAksharaStore((s) => s.setActiveBlockId);
  const updateProgress = useAksharaStore((s) => s.updateProgress);
  const saveToVault = useAksharaStore((s) => s.saveToVault);
  const targetLanguage = useAksharaStore((s) => s.targetLanguage);

  const [simulateBlockId, setSimulateBlockId] = useState<string | null>(null);
  const [formulaTarget, setFormulaTarget] = useState<{
    blockId: string;
    equation: string;
    context: string;
  } | null>(null);
  const [translateFallback, setTranslateFallback] = useState(false);
  const [decodeFallback, setDecodeFallback] = useState(false);
  const fallbackUsed = translateFallback || decodeFallback;
  const [lightboxBlock, setLightboxBlock] = useState<ContentBlock | null>(null);
  const [translateTarget, setTranslateTarget] = useState<SelectionTarget | null>(null);
  const [selectionBarBlockId, setSelectionBarBlockId] = useState<string | null>(null);
  const [selectedSnippet, setSelectedSnippet] = useState<string | null>(null);
  const [blockHighlights, setBlockHighlights] = useState<Record<string, HighlightId>>({});
  const [flippedBlocks, setFlippedBlocks] = useState<Record<string, { text: string; lang: string; viewMode: "original" | "translated" | "split" }>>({});
  const [copiedBlockId, setCopiedBlockId] = useState<string | null>(null);
  const [noteBlockId, setNoteBlockId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState("");
  const [noteSavedId, setNoteSavedId] = useState<string | null>(null);
  const [askBlockId, setAskBlockId] = useState<string | null>(null);
  const [askError,setAskError]=useState(false);
  const [askDraft, setAskDraft] = useState("");
  const [askLoading, setAskLoading] = useState(false);
  const answerAudio = useAksharaAudio();
  const [expandedSource,setExpandedSource] = useState("");
  const audioVersion = useRef(0);
  const loadedAnswer = useRef("");
  const [answerAudioError, setAnswerAudioError] = useState(false);
  useEffect(() => {
    answerAudio.pause();
    setExpandedSource("");
    setAnswerAudioError(false);
    loadedAnswer.current = "";
    return () => { audioVersion.current++; };
  }, [askBlockId, askLoading, answerAudio.pause]);
  const [askResult, setAskResult] = useState<AskAkshuResponse | null>(null);
  const [drawerTab, setDrawerTab] = useState<"peek" | "translate">("peek");
  const [milestone, setMilestone] = useState<MilestoneData | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const incrementStreak = useAksharaStore((s) => s.incrementStreak);

  const scrollRef = useRef<ScrollViewInstance>(null);
  const blockOffsets = useRef<Record<string, number>>({});
  const lastScrollY = useRef(initialScrollY);
  const shouldRestoreScroll = !preferActiveBlockOnMount && initialScrollY > 0;
  const didRestoreScrollRef = useRef(!shouldRestoreScroll);
  const didJumpToCitedRef = useRef(false);
  const suppressChromeHideUntilRef = useRef(0);
  const [citedHighlightId] = useState<string | null>(
    preferActiveBlockOnMount ? activeBlockId : null,
  );
  const skipAutoScrollRef = useRef(shouldRestoreScroll);

  const isNight = typography.theme === "night";
  const pageBg =
    typography.theme === "night"
      ? "#111110"
      : typography.theme === "light"
        ? "#FFFFFF"
        : colors.parchment;
  const surfaceBg = isNight ? "#1A1A18" : typography.theme === "light" ? "#FAFAFA" : colors.surface;
  const cardBg = isNight ? "#22221F" : typography.theme === "light" ? "#F4F2EE" : colors.cardBg;
  const ink = isNight ? "#F2EFE9" : "#141413";
  const muted = isNight ? "#B2ADA2" : colors.mutedInk;
  const border = isNight ? "#33332E" : "#DFD6C5";

  const bodyFont = resolveFontFamily(typography.fontFamily);
  const lineMult = LINE_HEIGHT_MULTIPLIERS[typography.lineHeightMode];
  const columnMaxWidth = COLUMN_MAX_WIDTH[typography.columnWidth ?? "balanced"];

  const query = searchQuery.trim();
  const [searchOffset, setSearchOffset] = useState(0);
  const [results, setResults] = useState<ContentBlock[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchFailed, setSearchFailed] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const globalSearch = searchOpen && query && totalChapters > 1 && !isSampleDocument(documentId);
  useEffect(() => {
    if (!globalSearch) return;
    const controller = new AbortController();
    const { signal } = controller;
    setSearching(true);
    setSearchFailed(false);
    if (!searchOffset) setResults([]);
    const timer = setTimeout(() => {
      void searchDocument(documentId, query, searchOffset, signal).then(items => {
        if (signal.aborted) return;
        setResults(prev => searchOffset ? [...prev, ...items] : items);
        setHasMore(items.length === 50);
      }).catch(() => {
        if (!signal.aborted) setSearchFailed(true);
      }).finally(() => {
        if (!signal.aborted) setSearching(false);
      });
    }, 250);
    return () => {clearTimeout(timer); controller.abort();};
  }, [documentId, globalSearch, query, searchOffset]);
  useEffect(() => { if (!searchOpen) setSearchOffset(0); }, [searchOpen]);

  const searchMatches = useMemo(() => {
    if (!query) return blocks.slice(0, 12);
    const local = blocks.filter(b => b.text.toLowerCase().includes(query.toLowerCase()));
    if (!globalSearch || searchFailed) return local;
    // Keep matches in the displayed translation as well as original-language hits.
    const ids = new Set(results.map(b => b.block_id));
    return [...results, ...local.filter(b => !ids.has(b.block_id))];
  }, [blocks, query, results, globalSearch, searchFailed]);

  // Auto-select first block if none active
  useEffect(() => {
    if (!activeBlockId && blocks[0]) {
      setActiveBlockId(blocks[0].block_id);
    }
  }, [activeBlockId, blocks, setActiveBlockId]);

  // Open inline Ask Akshu when triggered from bottom dock.
  useEffect(() => {
    if (!askSheetTrigger) return;
    const targetBlk = blocks.find((b) => b.block_id === activeBlockId) ?? blocks[0];
    if (!targetBlk) return;
    skipAutoScrollRef.current = true;
    setSelectionBarBlockId(targetBlk.block_id);
    setNoteBlockId(null);
    setTranslateTarget(null);
    setAskBlockId(targetBlk.block_id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [askSheetTrigger]);

  // Scroll to active block only on external jumps (Search / Peek / citation jump), never on inline taps or mode restore.
  useEffect(() => {
    if (!activeBlockId || activeBlockId === citedHighlightId && !didJumpToCitedRef.current) return;
    if (skipAutoScrollRef.current) {
      skipAutoScrollRef.current = false;
      return;
    }
    if (!preferActiveBlockOnMount && activeBlockId === blocks[0]?.block_id) return;
    const y = blockOffsets.current[activeBlockId];
    if (typeof y === "number" && scrollRef.current) {
      scrollRef.current.scrollTo({ y: Math.max(0, y - 36), animated: true });
      if (preferActiveBlockOnMount) {
        onConsumeScrollRestore?.();
      }
    }
  }, [activeBlockId, onConsumeScrollRestore, preferActiveBlockOnMount]);

  // Restore scroll position when returning from Podcast/Comic back to Read.
  const attemptScrollRestore = () => {
    if (didRestoreScrollRef.current || !shouldRestoreScroll || !scrollRef.current) return;
    scrollRef.current.scrollTo({ y: initialScrollY, animated: false });
    lastScrollY.current = initialScrollY;
    didRestoreScrollRef.current = true;
    onConsumeScrollRestore?.();
  };

  useEffect(() => {
    if (!shouldRestoreScroll) return;
    const t1 = setTimeout(attemptScrollRestore, 60);
    const t2 = setTimeout(() => {
      if (scrollRef.current && initialScrollY > 0) {
        scrollRef.current.scrollTo({ y: initialScrollY, animated: false });
        lastScrollY.current = initialScrollY;
      }
    }, 180);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Web text-selection capture: dragging across words opens the Omaread floating bar above that block.
  useEffect(() => {
    if (Platform.OS !== "web" || typeof document === "undefined") return;
    const blockIds = new Set(blocks.map((b) => b.block_id));
    const onSelectionRelease = () => {
      const sel = window.getSelection?.();
      const text = sel ? sel.toString().trim() : "";
      if (!text || text.length < 1 || !sel?.anchorNode) return;
      let node: Node | null = sel.anchorNode;
      let matchedId: string | null = null;
      while (node) {
        if (node instanceof HTMLElement && node.id && blockIds.has(node.id)) {
          matchedId = node.id;
          break;
        }
        node = node.parentNode;
      }
      if (!matchedId) return;
      const blk = blocks.find((b) => b.block_id === matchedId);
      if (!blk) return;
      skipAutoScrollRef.current = true;
      setActiveBlockId(blk.block_id);
      setSelectionBarBlockId(blk.block_id);
      setSelectedSnippet(text);
    };
    document.addEventListener("mouseup", onSelectionRelease);
    return () => document.removeEventListener("mouseup", onSelectionRelease);
  }, [blocks, setActiveBlockId]);

  const activeBlock = blocks.find((b) => b.block_id === activeBlockId) ?? blocks[0] ?? null;
  const drawerVisible = isWide && (peekOpen || translateTarget !== null);

  const handleSelectBlock = (blk: ContentBlock, idx: number, preserveScroll = false) => {
    if (preserveScroll) skipAutoScrollRef.current = true;
    setActiveBlockId(blk.block_id);
    updateProgress(documentId, {
      blockId: blk.block_id,
      chapterIndex: blk.chapter_index,
      pageNumber: blk.page_number,
      ratio: blocks.length > 0 ? Math.min(1, (blk.chapter_index + (idx + 1) / blocks.length) / Math.max(1, totalChapters)) : 0,
    });
  };

  const openSelectionBar = (blk: ContentBlock, idx: number) => {
    // Keep existing text selection if user just dragged to highlight a snippet on web.
    const webSel =
      Platform.OS === "web" && typeof window !== "undefined"
        ? window.getSelection?.()?.toString().trim() ?? ""
        : "";
    handleSelectBlock(blk, idx, true);
    setSelectionBarBlockId(blk.block_id);
    setSelectedSnippet(webSel.length > 0 ? webSel : null);
  };

  const handleScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const y = e.nativeEvent.contentOffset.y;
    if (didRestoreScrollRef.current || y > 0) {
      onScrollPositionChange?.(y);
    }
    if (Date.now() < suppressChromeHideUntilRef.current) {
      lastScrollY.current = y;
      onChromeVisibilityChange?.(true);
      return;
    }
    const delta = y - lastScrollY.current;
    if (!isWide && onChromeVisibilityChange) {
      if (y < 24) {
        onChromeVisibilityChange(true);
      } else if (delta > 14) {
        onChromeVisibilityChange(false);
      } else if (delta < -14) {
        onChromeVisibilityChange(true);
      }
    }
    lastScrollY.current = y;
  };

  const openTranslate = (blk: ContentBlock, selection: string) => {
    const MAX_TRANSLATE_CHARS = 4000;
    let payload = selection;
    let truncatedNote: string | undefined;
    if (selection.length > MAX_TRANSLATE_CHARS) {
      const cut = selection.lastIndexOf(" ", MAX_TRANSLATE_CHARS);
      payload = selection.slice(0, cut > 0 ? cut : MAX_TRANSLATE_CHARS).trim();
      truncatedNote = `Showing first ${payload.length.toLocaleString()} of ${selection.length.toLocaleString()} characters.`;
    }
    skipAutoScrollRef.current = true;
    setActiveBlockId(blk.block_id);
    setSelectionBarBlockId(blk.block_id);
    setNoteBlockId(null);
    setAskBlockId(null);
    setTranslateTarget({
      blockId: blk.block_id,
      selection: payload,
      contextSentence: blk.text,
      chapterIndex: blk.chapter_index,
      pageNumber: blk.page_number,
      sourceLanguage,
      truncatedNote,
      isFullBlock: payload.trim() === blk.text.trim(),
    });
    setDrawerTab("translate");
  };

  const jumpedToTool = useRef(false);
  const launched = useRef(false);
  useEffect(() => {
    if (!initialTool || launched.current || !blocks.length) return;
    launched.current = true;
    const target =
      initialTool === "simulate"
        ? blocks.find((b) => b.type === "equation" || b.type === "figure")
        : (blocks.find((b) => b.type === "paragraph") ?? blocks[0]);
    if (!target) return;
    if (initialTool === "translate") openTranslate(target, target.text);
    if (initialTool === "ask" || initialTool === "simulate") {
      setActiveBlockId(target.block_id);
      if (initialTool === "ask") {
        setSelectionBarBlockId(target.block_id);
        setAskBlockId(target.block_id);
      } else setSimulateBlockId(target.block_id);
    }
  }, [initialTool, blocks, setActiveBlockId]);

  const handleHighlightPick = (blk: ContentBlock, swatchId: HighlightId) => {
    setBlockHighlights((prev) => {
      if (prev[blk.block_id] === swatchId) {
        const next = { ...prev };
        delete next[blk.block_id];
        return next;
      }
      return { ...prev, [blk.block_id]: swatchId };
    });
  };

  const handleSaveNote = (blk: ContentBlock) => {
    const note = noteDraft.trim();
    if (!note) return;
    saveToVault({
      documentId,
      documentTitle,
      chapterIndex: blk.chapter_index,
      pageNumber: blk.page_number,
      blockId: blk.block_id,
      kind: "highlight",
      sourceText: (selectedSnippet && selectionBarBlockId === blk.block_id ? selectedSnippet : blk.text).slice(0, 400),
      translatedText: note,
      contextSentence: blk.text,
      sourceLanguage,
      targetLanguage,
    });
    setNoteSavedId(blk.block_id);
    setNoteDraft("");
    setNoteBlockId(null);
  };

  const handleSubmitAsk = async (blk: ContentBlock) => {
    const q = askDraft.trim() || `Explain this passage simply: ${(selectedSnippet || blk.text).slice(0, 140)}`;
    setAskLoading(true);
    setAskError(false);
    setAskResult(null);
    try {
      const res = await askAkshuQuestion({
        documentId,
        question: q,
        activeBlockId: blk.block_id,
        blocks,
        documentTitle,
        language: targetLanguage,
        codeMix: false,
      });
      setAskResult(res);
    } catch {
      setAskError(true);
    } finally {
      setAskLoading(false);
    }
  };

  const handleCopyText = (blk: ContentBlock, snippet: string) => {
    if (Platform.OS === "web" && typeof navigator !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText(snippet).catch(() => undefined);
    }
    setCopiedBlockId(blk.block_id);
    setTimeout(() => setCopiedBlockId((cur) => (cur === blk.block_id ? null : cur)), 1400);
  };

  const renderPassageText = (blk: ContentBlock, textStyle: object) => {
    const flipped = flippedBlocks[blk.block_id];
    const flippedMeta = flipped ? getTranslateLanguage(flipped.lang) : null;
    if (flipped && flippedMeta && flipped.viewMode === "split") {
      return (
        <View style={{ flexDirection: isWide ? "row" : "column", gap: 14 }}>
          <Text selectable style={[textStyle, { flex: 1 }]}>
            {blk.text}
          </Text>
          <View style={{ width: isWide ? 1 : "100%", height: isWide ? undefined : 1, backgroundColor: border }} />
          <Text
            selectable
            style={[
              textStyle,
              {
                flex: 1,
                writingDirection: flippedMeta.rtl ? "rtl" : "ltr",
                textAlign: flippedMeta.rtl ? "right" : "left",
              },
            ]}
          >
            {flipped.text}
          </Text>
        </View>
      );
    }
    const showTranslated = flipped?.viewMode === "translated";
    const shownText = showTranslated ? flipped.text : blk.text;
    return (
      <Text
        selectable
        style={[
          textStyle,
          showTranslated && flippedMeta
            ? {
                writingDirection: flippedMeta.rtl ? "rtl" : "ltr",
                textAlign: flippedMeta.rtl ? "right" : "left",
              }
            : null,
        ]}
      >
        {shownText}
      </Text>
    );
  };

  useEffect(() => {
    setAskResult(null);
    setAskDraft("");
    setAskError(false);
  }, [askBlockId]);
  const askedBlock = blocks.find((b) => b.block_id === askBlockId);
  const renderAsk = (blk: ContentBlock) => (
    <View
      style={{
        backgroundColor: surfaceBg,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: border,
        padding: 12,
        gap: 8,
      }}
    >
      <View className="flex-row items-center justify-between">
        <View className="flex-row items-center gap-2">
          <Art sheet="stories" rect={featureArt[2]} width={78} />
          <Text style={{ fontFamily: sansFont, fontSize: 17, fontWeight: "700", color: ink }}>Ask Akshu</Text>
        </View>
        <Pressable onPress={() => setAskBlockId(null)} accessibilityLabel="Close Ask Akshu">
          <CloseIcon size={13} color={muted} />
        </Pressable>
      </View>
      <Text numberOfLines={4} style={{ color: muted, fontFamily: bodyFont, fontSize: 15, lineHeight: 21 }}>
        {blk.text}
      </Text>
      {["Explain this passage simply", "What is the main idea?", "Give me an example"].map((prompt) => (
        <Pressable
          key={prompt}
          accessibilityRole="button"
          onPress={() => setAskDraft(prompt)}
          style={{ padding: 10, borderRadius: 10, borderWidth: 1, borderColor: border }}
        >
          <Text style={{ color: ink, fontSize: 13 }}>{prompt} ›</Text>
        </Pressable>
      ))}
      <View className="flex-row items-center gap-2">
        <TextInput
          value={askDraft}
          onChangeText={setAskDraft}
          placeholder="Ask about this passage…"
          placeholderTextColor={muted}
          onSubmitEditing={() => void handleSubmitAsk(blk)}
          style={{
            flex: 1,
            fontFamily: sansFont,
            fontSize: 13,
            color: ink,
            backgroundColor: cardBg,
            borderRadius: 8,
            paddingHorizontal: 10,
            paddingVertical: 7,
            borderWidth: 1,
            borderColor: border,
          }}
        />
        <Pressable
          disabled={askLoading}
          onPress={() => void handleSubmitAsk(blk)}
          style={{
            paddingHorizontal: 12,
            paddingVertical: 7,
            borderRadius: 999,
            backgroundColor: colors.terracotta,
            opacity: askLoading ? 0.6 : 1,
          }}
        >
          <Text style={{ fontFamily: sansFont, fontSize: 12, fontWeight: "700", color: colors.surface }}>
            {askLoading ? "…" : "Ask"}
          </Text>
        </Pressable>
      </View>
      {askError && <Text style={{ color: colors.terracotta }}>Couldn’t reach Akshu. Try again.</Text>}
      {askResult && (
        <View style={{gap:10}}>
          <Text selectable style={{ fontFamily: bodyFont, fontSize: 16, lineHeight: 24, color: ink }}>{askResult.answer_text}</Text>
          {!!askResult.audio_url && <Pressable accessibilityRole="button" onPress={async () => {
            if (answerAudio.isPlaying) return answerAudio.pause();
            if (loadedAnswer.current === askResult.audio_url) return answerAudio.play();
            const request = ++audioVersion.current;
            setAnswerAudioError(false);
            try {
              const url = await mediaUrl(absoluteApiUrl(askResult.audio_url));
              if (request !== audioVersion.current) return;
              loadedAnswer.current = askResult.audio_url;
              answerAudio.loadTrack({url, title:"Ask Akshu", artist:"Akshara", durationMs:askResult.duration_ms}, true);
            } catch {
              if (request === audioVersion.current) setAnswerAudioError(true);
            }
          }}>
            <Text style={{color:ink,fontWeight:"700"}}>{answerAudio.isPlaying ? "Pause" :
              loadedAnswer.current && answerAudio.positionMs > 0 && answerAudio.positionMs < answerAudio.durationMs
                ? "Resume answer" : "▶ Listen to answer"}</Text>
          </Pressable>}
          {answerAudioError && <Text accessibilityRole="alert" style={{color:ink}}>Audio unavailable. Try again.</Text>}
          {askResult.sources?.map((s,i) => (
            <View key={s.block_id} style={{padding:10,borderWidth:1,borderColor:border,borderRadius:10,gap:8}}>
              <Pressable accessibilityRole="button" accessibilityState={{expanded:expandedSource===s.block_id}}
                onPress={()=>setExpandedSource(expandedSource===s.block_id?"":s.block_id)}>
                <Text style={{color:ink}}>Source {i+1} · Page {s.page_number} {expandedSource===s.block_id?"−":"+"}</Text>
              </Pressable>
              {expandedSource===s.block_id && <>
                <Text selectable style={{color:ink,lineHeight:21}}>{s.text}</Text>
                {onOpenSource && <Pressable accessibilityRole="button" onPress={()=>onOpenSource(s.block_id)}>
                  <Text style={{color:ink,fontWeight:"700"}}>Open cited passage →</Text>
                </Pressable>}
              </>}
            </View>
          ))}
        </View>
      )}
    </View>
  );

  return (
    <View style={{ flex: 1, flexDirection: "row", backgroundColor: pageBg }}>
      <ScrollView
        ref={scrollRef}
        onScroll={handleScroll}
        onContentSizeChange={(_w, h) => {
          if (shouldRestoreScroll && h >= initialScrollY) attemptScrollRestore();
        }}
        scrollEventThrottle={16}
        style={{ flex: 1, minWidth: 0 }}
        contentContainerStyle={{
          paddingHorizontal: isWide ? 44 : 20,
          paddingTop: isWide ? 24 : 14,
          paddingBottom: 48,
          alignItems: "center",
        }}
      >
        <View style={{ width: "100%", maxWidth: isWide ? columnMaxWidth : "100%", gap: 20 }}>
          {/* Storybook Forest botanical vignette + centered editorial chapter title */}
          {paper ? (blocks[0]?.chapter_index===0 && <View style={{gap:8}}>
            <Text style={{fontFamily:bodyFont,fontSize:isWide?28:21,lineHeight:isWide?35:27,fontWeight:"700",color:ink}}>{documentTitle}</Text>
            <Text style={{fontFamily:sansFont,fontSize:14,lineHeight:20,color:muted}}>{author}</Text>
          </View>) : (
          <View style={{ alignItems: "center", gap: 6, paddingBottom: 18, borderBottomWidth: 1, borderBottomColor: border }}>
            {!isNight && (
              <Image
                source={STORYBOOK_ASSETS.chapterVignette}
                style={[{ width: isWide ? 240 : 190, height: isWide ? 82 : 66 }, paperBlendStyle as object]}
                resizeMode="contain"
              />
            )}
            <Text
              style={{
                fontFamily: bodyFont, fontStyle:"italic",fontSize:16,color:ink,
              }}
            >
              {sourceLanguage === "sa" ? "Sanskrit Edition" : `Chapter ${(blocks[0]?.chapter_index??0)+1}`}
            </Text>
            <Text
              style={{
                fontFamily: bodyFont,
                fontSize: Math.round(typography.fontSize * (isWide ? 1.6 : 1.42)),
                lineHeight: Math.round(typography.fontSize * (isWide ? 1.6 : 1.42) * 1.24),
                fontWeight: "700",
                color: isNight ? "#F2EDE2" : colors.espresso,
                letterSpacing: -0.4,
                textAlign: "center",
              }}
            >
              {documentTitle}
            </Text>
            {author ? (
              <Text style={{ fontFamily: sansFont, fontSize: 13, color: muted, textAlign: "center" }}>
                {author}
              </Text>
            ) : null}
            {fallbackUsed && (
              <View style={{ marginTop: 4 }}>
                <FallbackChip isNight={isNight} />
              </View>
            )}
          </View>)}
          {blocks.map((blk, idx) => {
            const isActive = activeBlock?.block_id === blk.block_id;
            const showSelectionBar = selectionBarBlockId === blk.block_id;
            const dimmed = typography.focusBeam && !isActive;
            const prevText = blocks[idx - 1]?.text ?? "";
            const nextText = blocks[idx + 1]?.text ?? "";
            const hlId = blockHighlights[blk.block_id];
            const hlSwatch = hlId ? HIGHLIGHT_SWATCHES.find((s) => s.id === hlId) : null;
            const hlBg = hlSwatch ? (isNight ? hlSwatch.darkBg : hlSwatch.bg) : "transparent";
            const activeSnippet = showSelectionBar && selectedSnippet ? selectedSnippet : blk.text;
            const showDecode = canDecodeBlock(blk, activeSnippet);
            const flipped = flippedBlocks[blk.block_id];
            const flippedLangMeta = flipped ? getTranslateLanguage(flipped.lang) : null;

            return (
              <View
                key={blk.block_id}
                nativeID={blk.block_id}
                onLayout={(e) => {
                  const yPos = e.nativeEvent.layout.y;
                  blockOffsets.current[blk.block_id] = yPos;
                  if (initialTool && !jumpedToTool.current && simulateBlockId === blk.block_id) {
                    jumpedToTool.current = true;
                    scrollRef.current?.scrollTo({ y: Math.max(0, yPos - 24), animated: false });
                  }
                  if (
                    preferActiveBlockOnMount &&
                    !didJumpToCitedRef.current &&
                    blk.block_id === activeBlockId &&
                    scrollRef.current
                  ) {
                    didJumpToCitedRef.current = true;
                    const targetY = Math.max(0, yPos - 36);
                    suppressChromeHideUntilRef.current = Date.now() + 800;
                    lastScrollY.current = targetY;
                    onChromeVisibilityChange?.(true);
                    setTimeout(() => {
                      if (!scrollRef.current) return;
                      if (Platform.OS === "web") {
                        document.getElementById(blk.block_id)?.scrollIntoView({block:"center", behavior:"instant"});
                      } else {
                        scrollRef.current.scrollTo({ y: targetY, animated: false });
                      }
                    }, 40);
                    onConsumeScrollRestore?.();
                  }
                }}
                style={{
                  opacity: dimmed ? 0.28 : 1,
                  paddingLeft: isActive && (typography.focusBeam || citedHighlightId === blk.block_id) ? 12 : hlSwatch ? 10 : 0,
                  paddingRight: hlSwatch ? 10 : 0,
                  paddingVertical: hlSwatch ? 8 : 0,
                  borderRadius: hlSwatch ? 12 : 0,
                  backgroundColor: hlBg,
                  borderLeftWidth: isActive && (typography.focusBeam || citedHighlightId === blk.block_id) ? 3 : 0,
                  borderLeftColor: colors.gold,
                  gap: 8,
                }}
              >
                {/* Storybook warm-cream Floating Selection Bar matching reference popover */}
                {showSelectionBar && blk.type !== "figure" && blk.type !== "table" && (
                  <View
                    accessibilityRole="toolbar"
                    accessibilityLabel="Passage actions"
                    className="flex-row flex-wrap items-center gap-1.5"
                    style={{
                      alignSelf: "flex-start",
                      backgroundColor: isNight ? "#24211B" : colors.surface,
                      borderRadius: 14,
                      paddingHorizontal: 10,
                      paddingVertical: 7,
                      borderWidth: 1.2,
                      borderColor: isNight ? "#403B31" : "#D6CCBA",
                      ...(Platform.OS === "web"
                        ? ({ boxShadow: "0 10px 24px rgba(59,36,20,0.12)" } as Record<string, unknown>)
                        : {}),
                    }}
                  >
                    <View className="flex-row items-center gap-1.5" style={{ paddingRight: 4 }}>
                      {HIGHLIGHT_SWATCHES.map((sw) => {
                        const picked = hlId === sw.id;
                        return (
                          <Pressable
                            key={sw.id}
                            onPress={() => handleHighlightPick(blk, sw.id)}
                            accessibilityRole="button"
                            accessibilityLabel={sw.label}
                            accessibilityState={{ selected: picked }}
                            style={{
                              width: 18,
                              height: 18,
                              borderRadius: 9,
                              backgroundColor: sw.dot,
                              borderWidth: picked ? 2 : 1,
                              borderColor: picked ? colors.forest : "rgba(29,27,24,0.22)",
                            }}
                          />
                        );
                      })}
                    </View>

                    <View style={{ width: 1, height: 16, backgroundColor: border }} />

                    <Pressable
                      onPress={() => openTranslate(blk, activeSnippet)}
                      accessibilityRole="button"
                      accessibilityLabel="Translate passage"
                      className="flex-row items-center gap-1"
                      style={{ paddingHorizontal: 7, paddingVertical: 3, borderRadius: 8 }}
                    >
                      <GlobeIcon size={13} color={isNight ? colors.gold : colors.forest} />
                      <Text style={{ fontFamily: sansFont, fontSize: 11.5, fontWeight: "700", color: ink }}>
                        Translate
                      </Text>
                    </Pressable>

                    {showDecode && (
                      <Pressable
                        onPress={() => {
                          skipAutoScrollRef.current = true;
                          setFormulaTarget({
                            blockId: blk.block_id,
                            equation: activeSnippet,
                            context: `${prevText} ${nextText}`,
                          });
                        }}
                        accessibilityRole="button"
                        accessibilityLabel="Decode symbols or term"
                        className="flex-row items-center gap-1"
                        style={{ paddingHorizontal: 7, paddingVertical: 3, borderRadius: 8 }}
                      >
                        <SparkleIcon size={12} color={colors.terracotta} />
                        <Text style={{ fontFamily: sansFont, fontSize: 11.5, fontWeight: "700", color: ink }}>
                          Decode
                        </Text>
                      </Pressable>
                    )}

                    <Pressable
                      onPress={() => {
                        setNoteBlockId(null);
                        setTranslateTarget(null);
                        setAskResult(null);
                        setAskBlockId((cur) => (cur === blk.block_id ? null : blk.block_id));
                      }}
                      accessibilityRole="button"
                      accessibilityLabel="Ask Akshu"
                      style={{ paddingHorizontal: 7, paddingVertical: 3, borderRadius: 8 }}
                    >
                      <Text style={{ fontFamily: sansFont, fontSize: 11.5, fontWeight: "700", color: ink }}>
                        Ask Akshu
                      </Text>
                    </Pressable>

                    <Pressable
                      onPress={() => {
                        setAskBlockId(null);
                        setTranslateTarget(null);
                        setNoteBlockId((cur) => (cur === blk.block_id ? null : blk.block_id));
                      }}
                      accessibilityRole="button"
                      accessibilityLabel="Add note"
                      className="flex-row items-center gap-1"
                      style={{ paddingHorizontal: 7, paddingVertical: 3, borderRadius: 8 }}
                    >
                      <BookmarkIcon size={12} color={ink} />
                      <Text style={{ fontFamily: sansFont, fontSize: 11.5, fontWeight: "700", color: ink }}>
                        Note
                      </Text>
                    </Pressable>

                    <Pressable
                      onPress={() => handleCopyText(blk, activeSnippet)}
                      accessibilityRole="button"
                      accessibilityLabel="Copy passage"
                      style={{ paddingHorizontal: 7, paddingVertical: 3, borderRadius: 8 }}
                    >
                      <Text style={{ fontFamily: sansFont, fontSize: 11.5, fontWeight: "700", color: copiedBlockId === blk.block_id ? colors.forest : ink }}>
                        {copiedBlockId === blk.block_id ? "Copied" : "Copy"}
                      </Text>
                    </Pressable>

                    <Pressable
                      onPress={() => {
                        setSelectionBarBlockId(null);
                        setSelectedSnippet(null);
                      }}
                      accessibilityRole="button"
                      accessibilityLabel="Close passage toolbar"
                      style={{ paddingHorizontal: 4, paddingVertical: 3 }}
                    >
                      <CloseIcon size={12} color={muted} />
                    </Pressable>
                  </View>
                )}

                {blk.type === "heading" && (
                  <Pressable onPress={() => openSelectionBar(blk, idx)}>
                    {renderPassageText(blk, {
                      fontFamily: bodyFont,
                      fontSize: Math.round(typography.fontSize * (paper ? 1.18 : 1.45)),
                      lineHeight: Math.round(typography.fontSize * (paper ? 1.18 : 1.45) * 1.32),
                      fontWeight: "700",
                      color: ink,
                    })}
                  </Pressable>
                )}

                {blk.type === "paragraph" && (
                  <Pressable onPress={() => openSelectionBar(blk, idx)}>
                    {renderPassageText(blk, {
                      fontFamily: bodyFont,
                      fontSize: typography.fontSize,
                      lineHeight: Math.round(typography.fontSize * lineMult),
                      color: ink,
                    })}
                  </Pressable>
                )}

                {blk.type === "quote" && (
                  <Pressable
                    onPress={() => openSelectionBar(blk, idx)}
                    style={{
                      borderLeftWidth: 3.5,
                      borderLeftColor: colors.terracotta,
                      paddingLeft: 16,
                      paddingVertical: 6,
                    }}
                  >
                    {renderPassageText(blk, {
                      fontFamily: bodyFont,
                      fontSize: typography.fontSize + 1,
                      lineHeight: Math.round((typography.fontSize + 1) * lineMult),
                      fontStyle: "italic",
                      color: isNight ? "#E1DAC9" : "#322F28",
                    })}
                  </Pressable>
                )}

                {blk.type === "footnote" && (
                  <Pressable
                    onPress={() => openSelectionBar(blk, idx)}
                    style={{
                      borderTopWidth: 1,
                      borderTopColor: border,
                      paddingTop: 10,
                    }}
                  >
                    {renderPassageText(blk, {
                      fontFamily: sansFont,
                      fontSize: Math.max(12, typography.fontSize - 5),
                      lineHeight: Math.round(Math.max(12, typography.fontSize - 5) * 1.65),
                      color: muted,
                    })}
                  </Pressable>
                )}

                {blk.type === "equation" && (
                  <Pressable
                    onPress={() => {
                      handleSelectBlock(blk, idx, true);
                      setLightboxBlock(blk);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`Zoom equation ${blk.block_id}`}
                    style={{
                      width: "100%",
                      backgroundColor: cardBg,
                      borderRadius: 16,
                      borderWidth: 1,
                      borderColor: isActive ? colors.gold : border,
                      padding: 18,
                      gap: 12,
                    }}
                  >
                    <View className="flex-row items-center justify-between">
                      <Text style={{ fontFamily: sansFont, fontSize: 10, fontWeight: "700", color: muted, letterSpacing: 0.9 }}>
                        EQUATION · {blk.block_id}
                      </Text>
                      <View className="flex-row items-center gap-1">
                        <ExpandIcon size={13} color={isNight ? colors.gold : colors.teal} />
                        <Text style={{ fontFamily: sansFont, fontSize: 11, fontWeight: "700", color: isNight ? colors.gold : colors.teal }}>
                          Zoom
                        </Text>
                      </View>
                    </View>
                    <Text
                      selectable
                      style={{
                        fontFamily: monoFont,
                        fontSize: Math.max(15, typography.fontSize),
                        lineHeight: Math.max(22, Math.round(typography.fontSize * 1.5)),
                        fontWeight: "700",
                        color: ink,
                        textAlign: "center",
                        maxWidth: "100%",
                        ...(Platform.OS === "web" ? {overflowWrap: "anywhere" as const} : {}),
                      }}
                    >
                      {blk.text}
                    </Text>
                    <View className="flex-row flex-wrap items-center justify-center gap-2">
                      <Pressable
                        onPress={(e) => {
                          e.stopPropagation();
                          handleSelectBlock(blk, idx, true);
                          setFormulaTarget({
                            blockId: blk.block_id,
                            equation: blk.text,
                            context: `${prevText} ${nextText}`,
                          });
                        }}
                        className="flex-row items-center gap-1.5"
                        style={{
                          paddingHorizontal: 10,
                          paddingVertical: 5,
                          borderRadius: 999,
                          backgroundColor: surfaceBg,
                          borderWidth: 1,
                          borderColor: border,
                        }}
                      >
                        <SparkleIcon size={12} color={colors.terracotta} />
                        <Text
                          style={{
                            fontFamily: sansFont,
                            fontSize: 11,
                            fontWeight: "700",
                            color: colors.terracotta,
                          }}
                        >
                          Decode Symbols
                        </Text>
                      </Pressable>

                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Simulate equation ${blk.block_id}`}
                        onPress={(e) => {
                          e.stopPropagation();
                          skipAutoScrollRef.current = true;
                          handleSelectBlock(blk, idx, true);
                          setSimulateBlockId((cur) => (cur === blk.block_id ? null : blk.block_id));
                        }}
                        className="flex-row items-center gap-1.5"
                        style={{
                          paddingHorizontal: 10,
                          paddingVertical: 5,
                          borderRadius: 999,
                          backgroundColor: simulateBlockId === blk.block_id ? colors.forest : colors.sageWash,
                          borderWidth: 1,
                          borderColor: colors.forest,
                        }}
                      >
                        <SparkleIcon
                          size={12}
                          color={simulateBlockId === blk.block_id ? colors.gold : colors.forest}
                        />
                        <Text
                          style={{
                            fontFamily: sansFont,
                            fontSize: 11,
                            fontWeight: "700",
                            color: simulateBlockId === blk.block_id ? "#FFFDF8" : colors.forest,
                          }}
                        >
                          Simulate
                        </Text>
                      </Pressable>
                    </View>
                  </Pressable>
                )}

                {blk.type === "equation" && simulateBlockId === blk.block_id && (initialTool==="simulate" && documentId==="sample_attention" ?
                  <RetentionDemo night={isNight} close={()=>setSimulateBlockId(null)}/> :
                  <SimulationCard
                    documentId={documentId}
                    blockId={blk.block_id}
                    isNight={isNight}
                    onBeforeExpand={() => {
                      skipAutoScrollRef.current = true;
                    }}
                    onClose={() => {
                      skipAutoScrollRef.current = true;
                      setSimulateBlockId(null);
                    }}
                  />
                )}

                {blk.type === "table" && (
                  <Pressable
                    onPress={() => {
                      handleSelectBlock(blk, idx, true);
                      setLightboxBlock(blk);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`Zoom table ${blk.block_id}`}
                    style={{
                      width: "100%",
                      backgroundColor: surfaceBg,
                      borderRadius: 16,
                      borderWidth: 1,
                      borderColor: isActive ? colors.gold : border,
                      padding: 14,
                      gap: 8,
                    }}
                  >
                    <View className="flex-row items-center justify-between">
                      <Text style={{ fontFamily: sansFont, fontSize: 10, fontWeight: "700", color: muted, letterSpacing: 0.9 }}>
                        TABLE · {blk.block_id}
                      </Text>
                      <View className="flex-row items-center gap-1">
                        <ExpandIcon size={13} color={isNight ? colors.gold : colors.teal} />
                        <Text style={{ fontFamily: sansFont, fontSize: 11, fontWeight: "700", color: isNight ? colors.gold : colors.teal }}>
                          Zoom
                        </Text>
                      </View>
                    </View>
                    <MediaTableGrid
                      markdown={blk.text}
                      isNight={isNight}
                      compact
                      onPress={() => {
                        handleSelectBlock(blk, idx, true);
                        setLightboxBlock(blk);
                      }}
                    />
                  </Pressable>
                )}

                {blk.type === "figure" && (
                  <Pressable
                    onPress={() => {
                      handleSelectBlock(blk, idx, true);
                      setLightboxBlock(blk);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`Zoom figure ${blk.block_id}`}
                    style={{
                      width: "100%",
                      backgroundColor: surfaceBg,
                      borderRadius: 16,
                      borderWidth: 1,
                      borderColor: isActive ? colors.gold : border,
                      padding: 14,
                      gap: 8,
                    }}
                  >
                    <View className="flex-row items-center justify-between">
                      <Text style={{ fontFamily: sansFont, fontSize: 10, fontWeight: "700", color: muted, letterSpacing: 0.9 }}>
                        FIGURE · {blk.block_id}
                      </Text>
                      <View className="flex-row items-center gap-1">
                        <ExpandIcon size={13} color={isNight ? colors.gold : colors.teal} />
                        <Text style={{ fontFamily: sansFont, fontSize: 11, fontWeight: "700", color: isNight ? colors.gold : colors.teal }}>
                          Zoom
                        </Text>
                      </View>
                    </View>
                    <FigurePreviewArt block={blk} height={150} />
                    <Text style={{ fontFamily: sansFont, fontSize: 12, color: muted }}>
                      {blk.text}
                    </Text>
                    <View className="flex-row items-center justify-center">
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Simulate figure ${blk.block_id}`}
                        onPress={(e) => {
                          e.stopPropagation();
                          skipAutoScrollRef.current = true;
                          handleSelectBlock(blk, idx, true);
                          setSimulateBlockId((cur) => (cur === blk.block_id ? null : blk.block_id));
                        }}
                        className="flex-row items-center gap-1.5"
                        style={{
                          paddingHorizontal: 10,
                          paddingVertical: 5,
                          borderRadius: 999,
                          backgroundColor: simulateBlockId === blk.block_id ? colors.forest : colors.sageWash,
                          borderWidth: 1,
                          borderColor: colors.forest,
                        }}
                      >
                        <SparkleIcon
                          size={12}
                          color={simulateBlockId === blk.block_id ? colors.gold : colors.forest}
                        />
                        <Text
                          style={{
                            fontFamily: sansFont,
                            fontSize: 11,
                            fontWeight: "700",
                            color: simulateBlockId === blk.block_id ? "#FFFDF8" : colors.forest,
                          }}
                        >
                          Simulate
                        </Text>
                      </Pressable>
                    </View>
                  </Pressable>
                )}

                {blk.type === "figure" && simulateBlockId === blk.block_id && (
                  <SimulationCard
                    documentId={documentId}
                    blockId={blk.block_id}
                    isNight={isNight}
                    onBeforeExpand={() => {
                      skipAutoScrollRef.current = true;
                    }}
                    onClose={() => {
                      skipAutoScrollRef.current = true;
                      setSimulateBlockId(null);
                    }}
                  />
                )}

                {/* Original / Translated / Side-by-side pill toggle when a passage is flipped */}
                {flipped && flippedLangMeta && (
                  <View
                    className="flex-row items-center"
                    style={{
                      alignSelf: "flex-start",
                      backgroundColor: cardBg,
                      borderRadius: 999,
                      borderWidth: 1,
                      borderColor: border,
                      padding: 2,
                      gap: 2,
                    }}
                  >
                    {(
                      [
                        { id: "original", label: "Original" },
                        { id: "translated", label: flippedLangMeta.label },
                        { id: "split", label: "Side-by-side" },
                      ] as const
                    ).map((opt) => {
                      const active = flipped.viewMode === opt.id;
                      return (
                        <Pressable
                          key={opt.id}
                          onPress={() => {
                            skipAutoScrollRef.current = true;
                            setFlippedBlocks((prev) => {
                              const cur = prev[blk.block_id];
                              if (!cur) return prev;
                              return { ...prev, [blk.block_id]: { ...cur, viewMode: opt.id } };
                            });
                          }}
                          accessibilityRole="button"
                          accessibilityLabel={opt.id === "original" ? "Show original text" : `Show ${opt.label}`}
                          style={{
                            paddingHorizontal: 11,
                            paddingVertical: 4,
                            borderRadius: 999,
                            backgroundColor: active ? colors.forest : "transparent",
                          }}
                        >
                          <Text
                            style={{
                              fontFamily: sansFont,
                              fontSize: 10.5,
                              fontWeight: "700",
                              color: active ? "#FFFDF8" : ink,
                            }}
                          >
                            {opt.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                )}

                {noteSavedId === blk.block_id && noteBlockId !== blk.block_id && (
                  <Text style={{ fontFamily: sansFont, fontSize: 11, fontWeight: "600", color: isNight ? colors.gold : colors.teal }}>
                    Note saved to Vault.
                  </Text>
                )}

                {/* Inline Note editor */}
                {noteBlockId === blk.block_id && (
                  <View
                    style={{
                      backgroundColor: surfaceBg,
                      borderRadius: 12,
                      borderWidth: 1,
                      borderColor: border,
                      padding: 12,
                      gap: 8,
                    }}
                  >
                    <Text style={{ fontFamily: sansFont, fontSize: 10.5, fontWeight: "700", color: muted, letterSpacing: 0.6 }}>
                      ADD NOTE TO VAULT · {blk.block_id}
                    </Text>
                    <TextInput
                      value={noteDraft}
                      onChangeText={setNoteDraft}
                      multiline
                      placeholder="Write a quick takeaway or reminder…"
                      placeholderTextColor={muted}
                      style={{
                        fontFamily: sansFont,
                        fontSize: 13,
                        color: ink,
                        minHeight: 54,
                        backgroundColor: cardBg,
                        borderRadius: 8,
                        padding: 9,
                        borderWidth: 1,
                        borderColor: border,
                      }}
                    />
                    <View className="flex-row items-center justify-end gap-2">
                      <Pressable
                        onPress={() => setNoteBlockId(null)}
                        style={{ paddingHorizontal: 10, paddingVertical: 6 }}
                      >
                        <Text style={{ fontFamily: sansFont, fontSize: 12, color: muted }}>Cancel</Text>
                      </Pressable>
                      <Pressable
                        onPress={() => handleSaveNote(blk)}
                        style={{
                          paddingHorizontal: 13,
                          paddingVertical: 6,
                          borderRadius: 999,
                          backgroundColor: colors.teal,
                        }}
                      >
                        <Text style={{ fontFamily: sansFont, fontSize: 12, fontWeight: "700", color: colors.surface }}>
                          Save Note
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                )}

                {/* Inline Ask Akshu drawer */}
                {!isWide && askBlockId === blk.block_id && renderAsk(blk)}

                {/* Inline translation popover on mobile */}
                {!isWide && translateTarget?.blockId === blk.block_id && (
                  <View style={{ marginTop: 6 }}>
                    <TranslatePopover
                      documentId={documentId}
                      documentTitle={documentTitle}
                      target={translateTarget}
                      isNight={isNight}
                      onFallbackChange={setTranslateFallback}
                      onApplyInline={(translatedText, languageCode) => {
                        skipAutoScrollRef.current = true;
                        setFlippedBlocks((prev) => ({
                          ...prev,
                          [blk.block_id]: {
                            text: translatedText,
                            lang: languageCode,
                            viewMode: "translated",
                          },
                        }));
                        setTranslateTarget(null);
                      }}
                      onClose={() => setTranslateTarget(null)}
                    />
                  </View>
                )}
              </View>
            );
          })}

          {/* Finish Chapter Milestone CTA */}
          {blocks.length > 0 && (
            <Pressable
              onPress={() => {
                incrementStreak();
                const state = useAksharaStore.getState();
                setMilestone({
                  title: "Chapter Complete!",
                  subtitle: `Finished reading '${documentTitle}'. Every saved note is ready for quick recall.`,
                  streakDays: state.streakDays,
                  memoryRestoredPercent: computeMemoryRestoredPercent(
                    state.vaultItems.map((v) => v.srs),
                  ),
                });
              }}
              className="flex-row items-center justify-center gap-2"
              style={{
                marginTop: 12,
                paddingVertical: 13,
                paddingHorizontal: 22,
                borderRadius: 999,
                backgroundColor: colors.teal,
                alignSelf: "center",
              }}
            >
              <SparkleIcon size={15} color={colors.gold} />
              <Text style={{ fontFamily: sansFont, fontSize: 13, fontWeight: "700", color: colors.surface }}>
                Mark Chapter Complete
              </Text>
            </Pressable>
          )}
        </View>
      </ScrollView>

      {/* Web / Tablet Right-Side Inspector Drawer (split screen for Original Page Peek or Translations) */}
      {isWide && askedBlock ? (
        <ScrollView style={{width:Math.min(380,width*.4),flexGrow:0,backgroundColor:surfaceBg,borderLeftWidth:1,borderColor:border}} contentContainerStyle={{padding:12}}>
          {renderAsk(askedBlock)}
        </ScrollView>
      ) : drawerVisible && (
        <View
          style={{
            width: 360,
            borderLeftWidth: 1,
            borderLeftColor: border,
            backgroundColor: isNight ? colors.nightSurface : colors.cardBg,
          }}
        >
          <View
            className="flex-row"
            style={{
              padding: 8,
              gap: 6,
              borderBottomWidth: 1,
              borderColor: border,
            }}
          >
            <Pressable
              onPress={() => {
                setDrawerTab("peek");
                onPeekOpenChange(true);
              }}
              style={{
                flex: 1,
                paddingVertical: 7,
                borderRadius: 8,
                backgroundColor: drawerTab === "peek" ? colors.teal : "transparent",
                alignItems: "center",
              }}
            >
              <Text
                style={{
                  fontFamily: sansFont,
                  fontSize: 12,
                  fontWeight: "700",
                  color: drawerTab === "peek" ? colors.surface : muted,
                }}
              >
                Original Page
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setDrawerTab("translate")}
              style={{
                flex: 1,
                paddingVertical: 7,
                borderRadius: 8,
                backgroundColor: drawerTab === "translate" ? colors.teal : "transparent",
                alignItems: "center",
              }}
            >
              <Text
                style={{
                  fontFamily: sansFont,
                  fontSize: 12,
                  fontWeight: "700",
                  color: drawerTab === "translate" ? colors.surface : muted,
                }}
              >
                Translate
              </Text>
            </Pressable>
          </View>

          {drawerTab === "peek" ? (
            <OriginalPagePeek
              documentId={documentId}
              pageNumber={activeBlock?.page_number ?? 1}
              activeBlock={activeBlock}
              onSelectBlock={(id) => setActiveBlockId(id)}
              onClose={() => onPeekOpenChange(false)}
              isNight={isNight}
            />
          ) : (
            <ScrollView contentContainerStyle={{ padding: 14, gap: 12 }}>
              {translateTarget ? (
                <TranslatePopover
                  documentId={documentId}
                  documentTitle={documentTitle}
                  target={translateTarget}
                  isNight={isNight}
                  onFallbackChange={setTranslateFallback}
                  onApplyInline={(translatedText, languageCode) => {
                    skipAutoScrollRef.current = true;
                    setFlippedBlocks((prev) => ({
                      ...prev,
                      [translateTarget.blockId]: {
                        text: translatedText,
                        lang: languageCode,
                        viewMode: "translated",
                      },
                    }));
                    setTranslateTarget(null);
                  }}
                  onClose={() => setTranslateTarget(null)}
                />
              ) : (
                <Text style={{ fontFamily: sansFont, fontSize: 13, color: muted }}>
                  Tap any word or sentence in the reading stream to translate it inline.
                </Text>
              )}
            </ScrollView>
          )}
        </View>
      )}

      {/* Mobile Original Page Peek Modal */}
      {!isWide && (
        <Modal visible={peekOpen} animationType="slide" onRequestClose={() => onPeekOpenChange(false)}>
          <View style={{ flex: 1, paddingTop: 40, backgroundColor: isNight ? colors.nightSurface : colors.cardBg }}>
            <OriginalPagePeek
              documentId={documentId}
              pageNumber={activeBlock?.page_number ?? 1}
              activeBlock={activeBlock}
              onSelectBlock={(id) => {
                setActiveBlockId(id);
                onPeekOpenChange(false);
              }}
              onClose={() => onPeekOpenChange(false)}
              isNight={isNight}
            />
          </View>
        </Modal>
      )}

      {/* Decode Formula Sheet */}
      <DecodeFormulaSheet
        visible={formulaTarget !== null}
        documentId={documentId}
        blockId={formulaTarget?.blockId ?? ""}
        equation={formulaTarget?.equation ?? ""}
        surroundingContext={formulaTarget?.context ?? ""}
        isNight={isNight}
        onFallbackChange={setDecodeFallback}
        onClose={() => setFormulaTarget(null)}
      />

      {/* Zoomable Full-Screen Equation / Table / Figure Lightbox */}
      <MediaLightboxModal
        block={lightboxBlock}
        onClose={() => setLightboxBlock(null)}
        onDecodeEquation={(blk) => {
          const bIdx = blocks.findIndex((x) => x.block_id === blk.block_id);
          const prevText = bIdx > 0 ? blocks[bIdx - 1]?.text ?? "" : "";
          const nextText = bIdx >= 0 ? blocks[bIdx + 1]?.text ?? "" : "";
          setLightboxBlock(null);
          setFormulaTarget({
            blockId: blk.block_id,
            equation: blk.text,
            context: `${prevText} ${nextText}`,
          });
        }}
      />

      {/* In-Document Search Modal */}
      <Modal
        visible={searchOpen}
        transparent
        animationType="fade"
        onRequestClose={() => onSearchOpenChange?.(false)}
      >
        <Pressable
          onPress={() => onSearchOpenChange?.(false)}
          style={{
            flex: 1,
            backgroundColor: isWide ? "rgba(17,17,16,0.06)" : "rgba(17,17,16,0.45)",
            paddingTop: 64,
            paddingHorizontal: 16,
            alignItems: isWide ? "flex-end" : "center",
          }}
        >
          <Pressable
            onPress={() => undefined}
            style={{
              width: "100%",
              maxWidth: isWide ? 390 : 540,
              maxHeight: "82%",
              backgroundColor: surfaceBg,
              borderRadius: 20,
              borderWidth: 1,
              borderColor: border,
              padding: 16,
              gap: 12,
            }}
          >
            <View className="flex-row items-center gap-2">
              <Text style={{fontFamily:sansFont,fontSize:20,fontWeight:"700",color:ink}}>Search</Text>
              <SearchIcon size={16} color={muted} />
              <TextInput
                value={searchQuery}
                maxLength={256}
                onChangeText={q => {setSearchQuery(q); setSearchOffset(0);}}
                placeholder="Search in this document…"
                placeholderTextColor={muted}
                autoFocus
                style={{
                  flex: 1,
                  fontFamily: sansFont,
                  fontSize: 14,
                  color: ink,
                  paddingVertical: 8,
                }}
              />
              <Pressable
                onPress={() => onSearchOpenChange?.(false)}
                accessibilityRole="button"
                accessibilityLabel="Close search"
                style={{ padding: 6 }}
              >
                <CloseIcon size={16} color={ink} />
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={{ gap: 8 }}>
              {globalSearch && searchFailed && <Text style={{color: muted}}>Document search unavailable. Showing matches in this section.</Text>}
              {globalSearch && searching && <Text style={{color: muted}}>Searching…</Text>}
              {globalSearch && searching && !searchMatches.length ? null : searchMatches.length === 0 ? (
                <View style={{alignItems:"center",gap:12}}>
                  <Spot name="search" width={130}/>
                  <Text style={{fontFamily:bodyFont,fontSize:20,fontWeight:"700",color:ink}}>No results</Text>
                  <Pressable onPress={()=>setSearchQuery("")} accessibilityRole="button" style={{padding:12,borderRadius:22,backgroundColor:colors.forest}}>
                    <Text style={{color:"white",fontWeight:"600"}}>Clear search</Text>
                  </Pressable>
                </View>
              ) : (
                searchMatches.map((blk) => (
                  <Pressable
                    key={blk.block_id}
                    onPress={() => {
                      onSearchOpenChange?.(false);
                      if (onOpenSource) onOpenSource(blk.block_id);
                      else setActiveBlockId(blk.block_id);
                    }}
                    style={{
                      backgroundColor: cardBg,
                      borderRadius: 12,
                      padding: 12,
                      gap: 3,
                      borderWidth: 1,
                      borderColor: border,
                    }}
                  >
                    <Text style={{ fontFamily: sansFont, fontSize: 10, fontWeight: "700", color: isNight ? colors.gold : colors.teal }}>
                      {paper ? "Section" : "Chapter"} {blk.chapter_index+1} · Page {blk.page_number}
                    </Text>
                    <Text numberOfLines={2} style={{ fontFamily: bodyFont, fontSize: 13.5, color: ink }}>
                      {searchQuery.trim()?searchExcerpt(blk.text,searchQuery.trim()):blk.text}
                    </Text>
                  </Pressable>
                ))
              )}
              {globalSearch && !searching && !searchFailed && hasMore && (
                <Pressable accessibilityRole="button" onPress={() => setSearchOffset(results.length)}>
                  <Text style={{color:ink,padding:12}}>Load more results</Text>
                </Pressable>
              )}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Celebrating Akshu Chapter Milestone Sheet */}
      <MilestoneSheet milestone={milestone} onClose={() => setMilestone(null)} />
    </View>
  );
}

function searchExcerpt(text:string,query:string){
  const i=text.toLowerCase().indexOf(query.toLowerCase());
  if(i<0)return text;
  return <>{i>42?"…":""}{text.slice(Math.max(0,i-42),i)}<Text style={{backgroundColor:colors.honeyHighlight,color:colors.ink}}>{text.slice(i,i+query.length)}</Text>{text.slice(i+query.length)}</>
}
