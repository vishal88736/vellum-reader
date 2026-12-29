import { AccountImage } from "@/components/AccountImage";
import {Art,Spot} from "@/components/Forest";
import { useCallback, useEffect, useRef, useState } from "react";
import { AkshuMascot } from "@akshara/akshu";
import type { ComicChapter, ComicJobResponse, ComicPanel, ComicStyle, ContentBlock } from "@akshara/schema";
import { colors, fontFamilies, lineHeights } from "@akshara/tokens";
import {
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
  type ScrollViewInstance,
} from "react-native";
import Svg, { Circle, Line, Path, Polygon, Rect } from "react-native-svg";
import { FallbackChip } from "@/components/FallbackChip";
import { BookOpenIcon, CloseIcon, SparkleIcon } from "@/components/Icons";
import { TranslateLanguagePicker } from "@/components/reader/LanguagePicker";
import {
  absoluteApiUrl,
  buildSampleComicChapter,
  fetchComicJob,
  fetchSourceBlock,
  isSampleDocument,
  translateBlockSelection,
  triggerComicGeneration,
} from "@/lib/api";
import { getTranslateLanguage, normalizeTranslateCode } from "@/lib/languages";
import { useAksharaStore } from "@/lib/store";

interface ComicViewProps {
  documentId: string;
  documentTitle: string;
  paper?: boolean;
  chapterIndex?: number;
  blocks: ContentBlock[];
  onOpenBlockInReadMode: (blockId: string) => void;
}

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

const STYLE_OPTIONS: Array<{ id: ComicStyle; label: string }> = [
  { id: "editorial_ink", label: "Color Sketch" },
  { id: "webtoon", label: "Webtoon" },
  { id: "whiteboard", label: "Whiteboard" },
];

const readingScenes = [[286,609,418,314],[863,612,422,316],[610,524,440,330]] as const;
function SamplePanel({panel,style,index}:{panel:ComicPanel;style:ComicStyle;index:number}){
  const [width,setWidth]=useState(0);
  if(style!=="editorial_ink")return <ProceduralPanelArt panel={panel} style={style} index={index}/>;
  return <View style={{width:"100%",aspectRatio:4/3,overflow:"hidden"}} onLayout={e=>setWidth(e.nativeEvent.layout.width)}>
    {width>0&&<Art sheet="forest" width={width} height={width*.75} rect={readingScenes[index%readingScenes.length]!}/>}
  </View>
}

function ProceduralPanelArt({
  panel,
  style,
  index,
}: {
  panel: ComicPanel;
  style: ComicStyle;
  index: number;
}) {
  const variant = index % 3;
  const bg =
    style === "whiteboard"
      ? colors.surface
      : style === "webtoon"
        ? colors.cardBg
        : colors.parchment;

  return (
    <View style={{ width: "100%", aspectRatio: 4 / 3, backgroundColor: bg, overflow: "hidden" }}>
      <Svg width="100%" height="100%" viewBox="0 0 320 240">
        {style === "webtoon" && (
          <>
            <Rect x={0} y={0} width={320} height={106} fill="#F7F2E8" />
            <Circle cx={240 - variant * 55} cy={52} r={26} fill={colors.gold} stroke={colors.ink} strokeWidth={2} />
            <Rect x={0} y={170} width={320} height={70} fill="#E4DDCE" />
            <Line x1={0} y1={170} x2={320} y2={170} stroke={colors.ink} strokeWidth={2} />
          </>
        )}

        {style === "whiteboard" && (
          <>
            {[40, 88, 136, 184, 232, 280].map((x) =>
              [36, 84, 132, 180].map((y) => (
                <Circle key={`${x}-${y}`} cx={x} cy={y} r={1.8} fill="#DFD6C5" />
              )),
            )}
          </>
        )}

        {/* Radial insight bursts on key-insight / twist panels */}
        {panel.is_twist_or_key_insight &&
          [0, 36, 72, 108, 144, 180, 216, 252, 288, 324].map((deg) => {
            const rad = (deg * Math.PI) / 180;
            const x1 = 160 + Math.cos(rad) * 76;
            const y1 = 104 + Math.sin(rad) * 60;
            const x2 = 160 + Math.cos(rad) * 124;
            const y2 = 104 + Math.sin(rad) * 96;
            return (
              <Line
                key={deg}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke={colors.gold}
                strokeWidth={2.5}
                strokeLinecap="round"
              />
            );
          })}

        {/* Continuity Anchor 1: Reader (teal coat + cream notebook) */}
        <Rect
          x={variant === 2 ? 78 : 58}
          y={114}
          width={44}
          height={68}
          rx={14}
          fill={colors.teal}
          stroke={colors.ink}
          strokeWidth={2.6}
        />
        <Circle
          cx={variant === 2 ? 100 : 80}
          cy={88}
          r={16}
          fill={colors.blush}
          stroke={colors.ink}
          strokeWidth={2.6}
        />
        <Rect
          x={variant === 2 ? 114 : 96}
          y={132}
          width={28}
          height={26}
          rx={4}
          fill={colors.surface}
          stroke={colors.ink}
          strokeWidth={2}
        />
        <Line
          x1={variant === 2 ? 128 : 110}
          y1={132}
          x2={variant === 2 ? 128 : 110}
          y2={158}
          stroke={colors.terracotta}
          strokeWidth={1.6}
        />

        {/* Continuity Anchor 2: Guide or Concept Graph */}
        {variant === 1 ? (
          <>
            <Rect x={182} y={64} width={96} height={86} rx={12} fill={colors.surface} stroke={colors.ink} strokeWidth={2.5} />
            <Path d="M200,124 L228,88 L260,112" stroke={colors.teal} strokeWidth={3} fill="none" strokeLinecap="round" />
            <Circle cx={200} cy={124} r={8} fill={colors.teal} stroke={colors.ink} strokeWidth={2} />
            <Circle cx={228} cy={88} r={8} fill={colors.gold} stroke={colors.ink} strokeWidth={2} />
            <Circle cx={260} cy={112} r={8} fill={colors.terracotta} stroke={colors.ink} strokeWidth={2} />
          </>
        ) : (
          <>
            <Rect x={208} y={116} width={44} height={66} rx={14} fill={colors.terracotta} stroke={colors.ink} strokeWidth={2.6} />
            <Circle cx={230} cy={90} r={15} fill={colors.surface} stroke={colors.ink} strokeWidth={2.6} />
            <Circle cx={223} cy={89} r={5} fill="none" stroke={colors.gold} strokeWidth={2} />
            <Circle cx={237} cy={89} r={5} fill="none" stroke={colors.gold} strokeWidth={2} />
            <Line x1={228} y1={89} x2={232} y2={89} stroke={colors.gold} strokeWidth={1.8} />
          </>
        )}

        {/* Connecting arc + Gold insight diamond motif */}
        <Path
          d="M114,72 Q160,34 206,72"
          stroke={colors.terracotta}
          strokeWidth={2.4}
          strokeDasharray="6,4"
          fill="none"
        />
        <Polygon
          points={panel.is_twist_or_key_insight ? "160,36 173,49 160,62 147,49" : "160,40 169,49 160,58 151,49"}
          fill={colors.gold}
          stroke={colors.ink}
          strokeWidth={2.2}
          strokeLinejoin="round"
        />
      </Svg>
    </View>
  );
}

function ResearchDiagram({panel,zoom=false}:{panel:ComicPanel;zoom?:boolean}) {
  const palette = ["#215987","#90491E","#624282","#176653","#22465E"];
  const comparison = panel.caption.match(/\bfrom (\d+(?:\.\d+)?) to (\d+(?:\.\d+)?)\b/i);
  const values = comparison?.slice(1) ?? [];
  const maximum = Math.max(0,...values.map(Number));
  return <View style={{backgroundColor:"#F5FAF9",padding:zoom?8:18,paddingTop:zoom?8:44,paddingBottom:zoom?8:36,gap:10}}>
    {(!zoom || !panel.figure_page) && <>
      <Text style={{color:"#163C40",fontSize:19,fontWeight:"700",textAlign:"center"}}>{panel.scene_prompt}</Text>
      <View>{panel.diagram_steps?.map((step,i)=><View key={i}>
        {i>0 && <Text style={{fontSize:20,lineHeight:24,textAlign:"center",color:"#4A6866"}}>↓</Text>}
        <View style={{backgroundColor:palette[i],padding:11,borderRadius:10}}>
          <Text style={{fontSize:15,lineHeight:21,color:"white",fontWeight:"600",textAlign:"center"}}>{step}</Text>
        </View>
      </View>)}</View>
    </>}
    {!zoom && maximum>0 && panel.is_twist_or_key_insight && <View style={{gap:6}}>
      {values.map((value,i)=><View key={i} style={{gap:5}}>
        <Text style={{fontSize:13,fontWeight:"700",color:"#163C40"}}>{i===0?"From":"To"} {value}</Text>
        <View style={{height:12,borderRadius:6,backgroundColor:"#E1ECE9"}}>
          <View style={{height:12,borderRadius:6,width:`${100*Number(value)/maximum}%`,backgroundColor:i===0?"#A85726":"#176653"}}/>
        </View>
      </View>)}
    </View>}
    {!!panel.figure_page && <>
      <Text style={{fontSize:12,fontWeight:"700",color:"#245856"}}>Original figure · Page {panel.figure_page}</Text>
      <AccountImage path={absoluteApiUrl(panel.image_url)} style={{width:"100%",aspectRatio:panel.aspect_ratio??1.6}} resizeMode="contain" accessibilityLabel={panel.scene_prompt}/>
    </>}
  </View>;
}

export function ComicView({
  documentId,
  documentTitle,
  paper = false,
  chapterIndex = 0,
  blocks,
  onOpenBlockInReadMode,
}: ComicViewProps) {
  const { width } = useWindowDimensions();
  const isWide = width >= 768;

  const activeBlockId = useAksharaStore((s) => s.activeBlockId);
  const setActiveBlockId = useAksharaStore((s) => s.setActiveBlockId);
  const targetLanguage = useAksharaStore((s) => s.targetLanguage);
  const setTargetLanguage = useAksharaStore((s) => s.setTargetLanguage);
  const typography = useAksharaStore((s) => s.typography);

  const [style, setStyle] = useState<ComicStyle>("editorial_ink");
  const [comic, setComic] = useState<ComicChapter | null>(null);
  const [generating, setGenerating] = useState(false);
  const [progress, setProgress] = useState({ rendered: 0, total: 0, percent: 0, status: "idle" });
  const [error, setError] = useState<string | null>(null);
  const [selectedPanelId, setSelectedPanelId] = useState<string | null>(null);
  const [proofPanel, setProofPanel] = useState<ComicPanel | null>(null);
  const [zoomPanelIndex, setZoomPanelIndex] = useState<number | null>(null);
  const [panelZoom, setPanelZoom] = useState(1);
  const [panelPan, setPanelPan] = useState({ x: 0, y: 0 });
  const panelDragRef = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);
  const [layoutMode, setLayoutMode] = useState<"strip" | "grid">("grid");
  const [bibleExpanded, setBibleExpanded] = useState(false);
  const [bubbleLang, setBubbleLang] = useState(() => normalizeTranslateCode(targetLanguage));
  const [translatingBubbles, setTranslatingBubbles] = useState(false);
  const [bubbleError, setBubbleError] = useState<string | null>(null);
  const [bubbleFallback, setBubbleFallback] = useState(false);
  const [translatedBubbles, setTranslatedBubbles] = useState<
    Record<string, Record<string, { caption: string; dialogue: Array<{ speaker: string; line: string }> }>>
  >({});
  const bubbleReqRef = useRef(0);

  const panelArea = width - (isWide && proofPanel ? 360 : 0);
  const columns = layoutMode === "strip" || panelArea < 768 ? 1 : panelArea >= 1120 && comic?.panels.length !== 4 ? 3 : 2;

  const generationVersion = useRef(0);

  const scrollRef = useRef<ScrollViewInstance>(null);
  const panelOffsets = useRef<Record<string, number>>({});

  const isNight = typography.theme === "night";
  const pageBg = isNight ? colors.nightBg : colors.parchment;
  const cardBg = isNight ? colors.nightSurface : colors.surface;
  const mutedBg = isNight ? "#262420" : colors.cardBg;
  const ink = isNight ? colors.nightInk : colors.ink;
  const muted = isNight ? "#A8A295" : colors.mutedInk;
  const border = isNight ? "#3A3832" : colors.ink;

  const runGeneration = useCallback(
    async (chosenStyle: ComicStyle, pending?: ComicJobResponse, language = bubbleLang) => {
      if ((generating && !pending) || blocks.length === 0) return;
      const version = ++generationVersion.current;
      setError(null);
      setGenerating(true);
      setProofPanel(null);
      setProgress({ rendered: 0, total: 0, percent: 15, status: "planning_script" });

      try {
        const started = pending ?? await triggerComicGeneration({
          documentId,
          chapterIndex,
          style: chosenStyle,
          targetLanguage: language,
        });
        if (version !== generationVersion.current) return;
        setProgress({
          rendered: started.rendered_panels,
          total: started.total_panels,
          percent: started.progress_percent,
          status: started.status,
        });

        let lastUpdate = started.updated_at;
        let changedAt = Date.now();
        while (Date.now() - changedAt < 15 * 60_000) {
          await new Promise((resolve) => setTimeout(resolve, 750));
          if (version !== generationVersion.current) return;
          const job = await fetchComicJob(documentId, chapterIndex);
          if (version !== generationVersion.current) return;
          if (!job) continue;
          if (job.updated_at !== lastUpdate) {
            lastUpdate = job.updated_at;
            changedAt = Date.now();
          }
          setProgress({
            rendered: job.rendered_panels,
            total: job.total_panels,
            percent: job.progress_percent,
            status: job.status,
          });
          if (job.status === "ready" && job.comic) {
            setComic(job.comic);
            setTranslatedBubbles({});
            setBubbleLang(normalizeTranslateCode(job.comic.target_language));
            setBubbleError(null);
            setBubbleFallback(false);
            setGenerating(false);
            return;
          }
          if (job.status === "failed") {
            setError(job.error || "Comic generation failed.");
            setGenerating(false);
            return;
          }
        }
        setError("Comic generation timed out.");
      } catch {
        if (version !== generationVersion.current) return;
        if (isSampleDocument(documentId)) {
          const preview = buildSampleComicChapter({
            documentId, documentTitle, chapterIndex, blocks, style: chosenStyle, targetLanguage: language,
          });
          setComic({ ...preview, fallback_used: true });
        }
        setError(isSampleDocument(documentId)?"Offline preview with sample artwork.":"Could not reach comic generation. Check your connection and try again.");
      } finally {
        if (version === generationVersion.current) setGenerating(false);
      }
    },
    [blocks, chapterIndex, documentId, documentTitle, bubbleLang, generating],
  );

  // Translate ONLY native-text captions and dialogue bubbles via translate-block (never regenerate comic panels).
  const handleBubbleLanguageChange = useCallback(
    async (nextCode: string) => {
      const normalized = normalizeTranslateCode(nextCode);
      setBubbleLang(normalized);
      setTargetLanguage(normalized);
      setBubbleError(null);
      if (!comic) return;

      const sourceLang = normalizeTranslateCode(comic.target_language);
      if (normalized === sourceLang || translatedBubbles[normalized]) {
        setBubbleFallback(false);
        return;
      }

      const reqId = ++bubbleReqRef.current;
      setTranslatingBubbles(true);
      setBubbleFallback(false);
      try {
        const panelEntries = await Promise.all(
          comic.panels.map(async (panel) => {
            const bid = panel.source_block_ids[0] ?? blocks[0]?.block_id ?? "ch01_p001";
            const [capRes, dlgRes] = await Promise.all([
              translateBlockSelection({
                documentId,
                blockId: bid,
                selection: panel.caption,
                sourceLanguage: sourceLang,
                targetLanguage: normalized,
              }),
              Promise.all(
                panel.dialogue.map(async (line) => {
                  const res = await translateBlockSelection({
                    documentId,
                    blockId: bid,
                    selection: line.line,
                    sourceLanguage: sourceLang,
                    targetLanguage: normalized,
                  });
                  return {
                    speaker: line.speaker,
                    line: res.translated_text,
                    fallback: res.provider === "offline-fallback" || Boolean(res.fallback_used),
                  };
                }),
              ),
            ]);
            const anyFallback =
              capRes.provider === "offline-fallback" ||
              Boolean(capRes.fallback_used) ||
              dlgRes.some((d) => d.fallback);
            return {
              panelId: panel.panel_id,
              caption: capRes.translated_text,
              dialogue: dlgRes.map((d) => ({ speaker: d.speaker, line: d.line })),
              anyFallback,
            };
          }),
        );
        if (reqId !== bubbleReqRef.current) return;
        const map: Record<string, { caption: string; dialogue: Array<{ speaker: string; line: string }> }> = {};
        let usedFallback = false;
        for (const entry of panelEntries) {
          map[entry.panelId] = { caption: entry.caption, dialogue: entry.dialogue };
          if (entry.anyFallback) usedFallback = true;
        }
        setTranslatedBubbles((prev) => ({ ...prev, [normalized]: map }));
        setBubbleFallback(usedFallback);
      } catch (err) {
        if (reqId === bubbleReqRef.current) {
          setBubbleError(err instanceof Error ? err.message : "Could not translate comic bubbles.");
        }
      } finally {
        if (reqId === bubbleReqRef.current) setTranslatingBubbles(false);
      }
    },
    [blocks, comic, documentId, setTargetLanguage, translatedBubbles],
  );

  // Reuse completed WebP panels across any language; switching language translates bubbles in place.
  useEffect(() => {
    let alive = true;
    const initialVersion = ++generationVersion.current;
    setComic(null);
    setTranslatedBubbles({});
    setBubbleError(null);
    setBubbleFallback(false);
    setGenerating(false);
    setError(null);
    setProofPanel(null);
    panelOffsets.current = {};
    const bootstrap = async () => {
      if (blocks.length === 0) return;
      try {
        const existing = await fetchComicJob(documentId, chapterIndex);
        if (!alive || initialVersion !== generationVersion.current || !existing) return;
        if (existing.status !== "ready" && existing.status !== "failed") {
          setStyle(existing.style);
          void runGeneration(existing.style, existing);
          return;
        }
        if (existing.status === "failed") setError(existing.error || "Comic generation failed.");
        if (existing.status === "ready" && existing.comic) {
          setComic(existing.comic);
          setStyle(existing.style);
          setBubbleLang(normalizeTranslateCode(existing.comic.target_language));
          setProgress({
            rendered: existing.rendered_panels,
            total: existing.total_panels,
            percent: 100,
            status: "ready",
          });
        }
      } catch {
        // Wait for user to click Generate when API is offline.
      }
    };
    void bootstrap();
    return () => {
      alive = false;
      generationVersion.current += 1;
      bubbleReqRef.current += 1;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [documentId, chapterIndex, blocks.length]);

  // Sync scroll position & active panel from shared Zustand activeBlockId
  useEffect(() => {
    if (!comic || !activeBlockId) return;
    const match = comic.panels.find((p) => p.source_block_ids.includes(activeBlockId));
    if (!match) return;
    setSelectedPanelId(match.panel_id);
    const y = panelOffsets.current[match.panel_id];
    if (typeof y === "number") {
      scrollRef.current?.scrollTo({ y: Math.max(0, y - 24), animated: true });
    }
  }, [activeBlockId, comic]);

  // Keyboard arrow navigation on Web spreads
  useEffect(() => {
    if (Platform.OS !== "web" || !comic || comic.panels.length === 0) return;
    const handleKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, button, [contenteditable=true]")) return;
      const idx = Math.max(
        0,
        comic.panels.findIndex((p) => p.panel_id === selectedPanelId),
      );
      if (event.key === "ArrowRight" || event.key === "ArrowDown") {
        event.preventDefault();
        const next = comic.panels[Math.min(comic.panels.length - 1, idx + 1)];
        if (next) {
          setSelectedPanelId(next.panel_id);
          setActiveBlockId(next.source_block_ids[0] ?? null);
        }
      } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
        event.preventDefault();
        const prev = comic.panels[Math.max(0, idx - 1)];
        if (prev) {
          setSelectedPanelId(prev.panel_id);
          setActiveBlockId(prev.source_block_ids[0] ?? null);
        }
      } else if (event.key === "Enter" && comic.panels[idx]) {
        setProofPanel(comic.panels[idx]!);
      } else if (event.key === "Escape") {
        setProofPanel(null);
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [comic, selectedPanelId, setActiveBlockId]);

  const selectPanel = (panel: ComicPanel) => {
    setSelectedPanelId(panel.panel_id);
    if (panel.source_block_ids[0]) {
      setActiveBlockId(panel.source_block_ids[0]);
    }
    setProofPanel(panel);
  };

  const openPanelZoom = (index: number) => {
    const panel = comic?.panels[index];
    if (!panel) return;
    setSelectedPanelId(panel.panel_id);
    if (panel.source_block_ids[0]) {
      setActiveBlockId(panel.source_block_ids[0]);
    }
    setPanelZoom(1);
    setPanelPan({ x: 0, y: 0 });
    panelDragRef.current = null;
    setZoomPanelIndex(index);
  };

  const closePanelZoom = () => {
    setPanelZoom(1);
    setPanelPan({ x: 0, y: 0 });
    panelDragRef.current = null;
    setZoomPanelIndex(null);
  };

  const setPanelZoomClamped = (next: number) => {
    const clamped = Math.max(1, Math.min(3, Math.round(next * 10) / 10));
    setPanelZoom(clamped);
    if (clamped === 1) setPanelPan({ x: 0, y: 0 });
  };

  useEffect(() => {
    setPanelZoom(1);
    setPanelPan({ x: 0, y: 0 });
    panelDragRef.current = null;
  }, [zoomPanelIndex]);

  const [externalSources, setExternalSources] = useState<ContentBlock[]>([]);
  const [sourceError, setSourceError] = useState(false);
  const [sourceAttempt, setSourceAttempt] = useState(0);
  useEffect(() => {
    setExternalSources([]);
    setSourceError(false);
    const missing = proofPanel?.source_block_ids.filter(id => !blocks.some(b => b.block_id === id));
    if (!missing?.length) return;
    const controller = new AbortController();
    const { signal } = controller;
    void Promise.allSettled(missing.map(id => fetchSourceBlock(documentId, id, signal))).then(results => {
      if (signal.aborted) return;
      setExternalSources(results.flatMap(r => r.status === "fulfilled" ? [r.value] : []));
      setSourceError(results.some(r => r.status === "rejected"));
    });
    return () => controller.abort();
  }, [documentId, blocks, proofPanel, sourceAttempt]);

  const proofBlocks = (proofPanel?.source_block_ids ?? [])
    .map(id => blocks.find(b => b.block_id === id) ?? externalSources.find(b => b.block_id === id))
    .filter((b): b is ContentBlock => Boolean(b));

  const renderProofDrawerContent = (panel: ComicPanel) => (
    <View style={{ flex: 1, backgroundColor: isNight ? colors.nightSurface : colors.cardBg }}>
      <View
        className="flex-row items-center justify-between"
        style={{
          paddingHorizontal: 16,
          paddingVertical: 14,
          borderBottomWidth: 1,
          borderBottomColor: isNight ? "#3A3832" : "#DED5C5",
        }}
      >
        <View>
          <Text style={{ fontFamily: sansFont, fontSize: 10, fontWeight: "700", color: colors.terracotta, letterSpacing: 1 }}>
            PANEL SOURCES
          </Text>
          <Text style={{ fontFamily: sansFont, fontSize: 14, fontWeight: "700", color: ink }}>
            {panel.source_block_ids.length} source passage{panel.source_block_ids.length === 1 ? "" : "s"}
          </Text>
        </View>
        <Pressable
          onPress={() => setProofPanel(null)}
          accessibilityLabel="Close provenance drawer"
          style={{
            width: 30,
            height: 30,
            borderRadius: 15,
            backgroundColor: cardBg,
            alignItems: "center",
            justifyContent: "center",
            borderWidth: 1,
            borderColor: isNight ? "#3A3832" : "#DED5C5",
          }}
        >
          <CloseIcon size={14} color={ink} />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
        {panel.significance ? (
          <View style={{ gap: 6 }}>
            <Text style={{ fontFamily: sansFont, fontSize: 12, fontWeight: "700", color: muted }}>
              Why this moment matters
            </Text>
            <Text style={{ fontFamily: serifFont, fontSize: 16, lineHeight: 24, color: ink }}>
              {panel.significance}
            </Text>
          </View>
        ) : null}
        {sourceError ? (
          <Pressable accessibilityRole="button" onPress={() => setSourceAttempt(n => n + 1)}>
            <Text style={{color: ink}}>Some sources could not load. Retry</Text>
          </Pressable>
        ) : proofBlocks.length < panel.source_block_ids.length && <Text style={{color: muted}}>Loading sources…</Text>}
        {proofBlocks.map((blk) => (
          <View
            key={blk.block_id}
            style={{
              backgroundColor: cardBg,
              borderRadius: 14,
              borderWidth: 1.5,
              borderColor: colors.gold,
              padding: 14,
              gap: 8,
            }}
          >
            <View className="flex-row items-center justify-between">
              <View style={{ backgroundColor: mutedBg, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 }}>
                <Text style={{ fontFamily: sansFont, fontSize: 10, fontWeight: "700", color: colors.teal }}>
                  {blk.type.toUpperCase()} · {blk.block_id}
                </Text>
              </View>
              <Text style={{ fontFamily: sansFont, fontSize: 11, fontWeight: "700", color: muted }}>
                Page {blk.page_number}
              </Text>
            </View>
            <Text
              selectable
              style={{
                fontFamily: serifFont,
                fontSize: 16,
                lineHeight: Math.round(16 * lineHeights.indic),
                color: ink,
              }}
            >
              {blk.text}
            </Text>
            <Pressable
              onPress={() => {
                setProofPanel(null);
                onOpenBlockInReadMode(blk.block_id);
              }}
              className="flex-row items-center gap-1.5"
              style={{ alignSelf: "flex-start", paddingTop: 2 }}
            >
              <BookOpenIcon size={14} color={colors.terracotta} />
              <Text style={{ fontFamily: sansFont, fontSize: 12, fontWeight: "700", color: colors.terracotta }}>
                {blk.type === "figure" ? "Open figure in reader" : "Open passage in reader"}
              </Text>
            </Pressable>
          </View>
        ))}

        <View style={{ paddingTop: 4, gap: 4 }}>
          <Text style={{ fontFamily: sansFont, fontSize: 10, fontWeight: "700", color: muted, letterSpacing: 0.9 }}>
            {paper ? "DIAGRAM" : "SCENE PROMPT (TEXT-FREE)"}
          </Text>
          <Text style={{ fontFamily: sansFont, fontSize: 12, lineHeight: 18, color: muted }}>
            {panel.scene_prompt}
          </Text>
        </View>
      </ScrollView>
    </View>
  );

  return (
    <View style={{ flex: 1, flexDirection: "row", backgroundColor: pageBg }}>
      <ScrollView
        ref={scrollRef}
        style={{ flex: 1 }}
        contentContainerStyle={{
          paddingHorizontal: isWide ? 28 : 14,
          paddingTop: 16,
          paddingBottom: 88,
          alignItems: "center",
        }}
      >
        <View style={{ width: "100%", maxWidth: columns === 1 ? 620 : columns === 2 ? 940 : 1120, gap: 16 }}>
          {/* Style selector + generate bar */}
          <View className="flex-row flex-wrap items-center justify-between gap-2">
            <View className="flex-row flex-wrap items-center gap-2">
              {paper ? <Text style={{color:ink,fontWeight:"700",fontSize:18}}>Research diagrams</Text> : STYLE_OPTIONS.map((opt) => {
                const active = style === opt.id;
                return (
                  <Pressable
                    key={opt.id}
                    disabled={generating}
                    accessibilityRole="button"
                    accessibilityState={{ disabled: generating, selected: active }}
                    onPress={() => {
                      setStyle(opt.id);
                      void runGeneration(opt.id);
                    }}
                    style={{
                      paddingHorizontal: 12,
                      paddingVertical: 6,
                      borderRadius: 999,
                      backgroundColor: active ? colors.teal : mutedBg,
                      borderWidth: 1,
                      borderColor: active ? colors.teal : isNight ? "#3A3832" : "#D6CCBA",
                    }}
                  >
                    <Text
                      style={{
                        fontFamily: sansFont,
                        fontSize: 12,
                        fontWeight: "700",
                        color: active ? colors.surface : ink,
                      }}
                    >
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View className="flex-row items-center gap-2">
              {comic?.fallback_used && <FallbackChip isNight={isNight} />}
              {isWide && comic && (
                <View className="flex-row items-center" style={{ backgroundColor: mutedBg, borderRadius: 999, padding: 2, borderWidth: 1, borderColor: isNight ? "#3A3832" : "#D6CCBA" }}>
                  {(["strip", "grid"] as const).map((m) => (
                    <Pressable
                      key={m}
                      onPress={() => setLayoutMode(m)}
                      style={{
                        paddingHorizontal: 10,
                        paddingVertical: 4,
                        borderRadius: 999,
                        backgroundColor: layoutMode === m ? colors.forest : "transparent",
                      }}
                    >
                      <Text style={{ fontFamily: sansFont, fontSize: 11, fontWeight: "700", color: layoutMode === m ? "#FFFDF8" : ink }}>
                        {m === "strip" ? "Strip" : "Grid"}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              )}
              <Pressable
                disabled={generating || blocks.length === 0}
                accessibilityRole="button"
                accessibilityState={{ disabled: generating || blocks.length === 0 }}
                onPress={() => void runGeneration(style)}
                style={{
                  paddingHorizontal: 13,
                  paddingVertical: 6,
                  borderRadius: 999,
                  backgroundColor: colors.forest,
                }}
              >
                <Text style={{ fontFamily: sansFont, fontSize: 12, fontWeight: "700", color: "#FFFDF8" }}>
                  {comic ? "Regenerate" : paper ? "Explain with diagrams" : "Generate Comic"}
                </Text>
              </Pressable>
            </View>
          </View>

          {error && comic && <Text accessibilityRole="alert" style={{ color: colors.terracotta }}>{error}</Text>}

          {/* Bubble Language Switcher (translates captions & dialogue in place without regenerating artwork) */}
          {comic && !generating && (
            <View
              style={{
                backgroundColor: cardBg,
                borderRadius: 14,
                borderWidth: 1,
                borderColor: isNight ? "#3A3832" : "#DED5C5",
                paddingHorizontal: 12,
                paddingVertical: 10,
                gap: 8,
              }}
            >
              <View className="flex-row flex-wrap items-center justify-between gap-2">
                <Text style={{ fontFamily: sansFont, fontSize: 10.5, fontWeight: "700", color: muted, letterSpacing: 0.7 }}>
                  {paper ? "Diagram language" : "Dialogue language"}
                </Text>
                <View className="flex-row items-center gap-2">
                  {translatingBubbles && (
                    <Text style={{ fontFamily: sansFont, fontSize: 11, fontWeight: "600", color: colors.teal }}>
                      Translating bubbles…
                    </Text>
                  )}
                  {bubbleFallback && <FallbackChip label="Mock / Offline" isNight={isNight} />}
                </View>
              </View>
              <TranslateLanguagePicker
                value={bubbleLang}
                onChange={(code) => {if(paper) {void runGeneration(style,undefined,code)} else void handleBubbleLanguageChange(code)}}
                isNight={isNight}
                disabled={translatingBubbles}
              />
              {bubbleError && (
                <Text accessibilityRole="alert" style={{ fontFamily: sansFont, fontSize: 11.5, color: colors.terracotta }}>
                  {bubbleError}
                </Text>
              )}
            </View>
          )}

          {/* Empty / Generating state: Akshu thinking with panel-by-panel progress */}
          {(generating || !comic) && (
            <View
              style={{
                backgroundColor: cardBg,
                borderRadius: 22,
                borderWidth: 1.5,
                borderColor: border,
                padding: 32,
                alignItems: "center",
                gap: 14,
              }}
            >
              <Spot name="comic" width={128}/>
              <View style={{ alignItems: "center", gap: 6, width: "100%", maxWidth: 420 }}>
                <Text style={{ fontFamily: serifFont, fontSize: 22, fontWeight: "700", color: ink }}>
                  {paper ? (generating ? "Preparing diagrams…" : "Explore this section visually") : generating ? "Illustrating this chapter…" : "Turn this chapter into a comic"}
                </Text>
                <Text style={{ fontFamily: sansFont, fontSize: 13, color: muted, textAlign: "center" }}>
                  {error
                    ? error
                    : generating
                      ? progress.status === "queued" ? "Waiting for a worker…"
                        : progress.total === 0 ? "Analyzing the chapter and selecting key moments…"
                        : `Drawing panel ${Math.min(progress.total, progress.rendered + 1)} of ${progress.total} · ${progress.percent}%`
                      : paper ? "See how the ideas connect. Select a diagram to check the original passage." : "Follow the chapter as an illustrated story. Select a panel to read its source."}
                </Text>
                {generating && (
                  <View
                    style={{
                      width: "100%",
                      height: 7,
                      borderRadius: 999,
                      backgroundColor: mutedBg,
                      overflow: "hidden",
                      marginTop: 6,
                    }}
                  >
                    <View
                      style={{
                        width: `${Math.max(10, progress.percent)}%`,
                        height: "100%",
                        backgroundColor: colors.teal,
                        borderRadius: 999,
                      }}
                    />
                  </View>
                )}
              </View>
            </View>
          )}

          {/* Dual Layout: Vertical Webtoon strip (< 768px) vs 2–3 panel Editorial Spread (>= 768px) */}
          {comic && !generating && (
            <View
              style={{
                flexDirection: columns === 1 ? "column" : "row",
                flexWrap: columns === 1 ? "nowrap" : "wrap",
                gap: columns === 1 ? 18 : 16,
              }}
            >
              {comic.panels.map((panel, idx) => {
                const isSelected = selectedPanelId === panel.panel_id;
                const isSampleImg = panel.image_url.startsWith("sample://");
                const activeLangMeta = getTranslateLanguage(bubbleLang);
                const translatedPanel =
                  bubbleLang !== normalizeTranslateCode(comic.target_language)
                    ? translatedBubbles[bubbleLang]?.[panel.panel_id]
                    : undefined;
                const displayCaption = translatedPanel?.caption ?? panel.caption;
                const displayDialogue = translatedPanel?.dialogue ?? panel.dialogue;

                return (
                  <Pressable
                    key={panel.panel_id}
                    onLayout={(e) => {
                      panelOffsets.current[panel.panel_id] = e.nativeEvent.layout.y;
                    }}
                    onPress={() => selectPanel(panel)}
                    style={{
                      width:
                        columns === 1
                          ? "100%"
                          : columns === 3
                            ? "31.8%"
                            : "48.6%",
                      backgroundColor: cardBg,
                      borderRadius: style === "webtoon" ? 16 : 20,
                      borderWidth: isSelected ? 2 : 1,
                      borderColor: isSelected ? colors.gold : isNight ? "#33312C" : "#E6DEC9",
                      overflow: "hidden",
                    }}
                  >
                    {/* Panel Image + Key Insight Akshu shocked micro-badge */}
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Zoom comic panel ${idx + 1}`}
                      onPress={(ev) => {
                        ev.stopPropagation?.();
                        openPanelZoom(idx);
                      }}
                      style={{ position: "relative" }}
                    >
                      {panel.diagram_steps?.length ? <ResearchDiagram panel={panel}/> : isSampleImg ? (
                        <SamplePanel panel={panel} style={comic.style} index={idx} />
                      ) : (
                        <AccountImage
                          path={absoluteApiUrl(panel.image_url)}
                          style={{ width: "100%", aspectRatio: panel.aspect_ratio ?? (comic.style === "webtoon" ? 3 / 4 : 4 / 3), backgroundColor: mutedBg }}
                          resizeMode="contain"
                          accessibilityLabel={panel.caption}
                        />
                      )}

                      {/* Panel index pill */}
                      <View
                        style={{
                          position: "absolute",
                          top: 10,
                          left: 10,
                          paddingHorizontal: 8,
                          paddingVertical: 3,
                          borderRadius: 6,
                          backgroundColor: colors.ink,
                        }}
                      >
                        <Text style={{ fontFamily: sansFont, fontSize: 10, fontWeight: "700", color: colors.surface }}>
                          {idx + 1}
                        </Text>
                      </View>

                      {/* Tap-to-zoom pill */}
                      <View
                        style={{
                          position: "absolute",
                          bottom: 8,
                          right: 8,
                          paddingHorizontal: 8,
                          paddingVertical: 3,
                          borderRadius: 999,
                          backgroundColor: "rgba(26,25,22,0.78)",
                        }}
                      >
                        <Text style={{ fontFamily: sansFont, fontSize: 10, fontWeight: "700", color: colors.surface }}>
                          ⤢ Zoom
                        </Text>
                      </View>

                      {/* Key-insight marker with Akshu shocked micro-badge */}
                      {panel.is_twist_or_key_insight && (
                        <View
                          className="flex-row items-center gap-1"
                          style={{
                            position: "absolute",
                            top: 8,
                            right: 8,
                            paddingLeft: 4,
                            paddingRight: 8,
                            paddingVertical: 2,
                            borderRadius: 999,
                            backgroundColor: colors.terracotta,
                            borderWidth: 1.5,
                            borderColor: colors.gold,
                          }}
                        >
                          <AkshuMascot state="shocked" size={26} animated={false} />
                          <Text style={{ fontFamily: sansFont, fontSize: 9, fontWeight: "800", color: colors.surface, letterSpacing: 0.6 }}>
                            KEY
                          </Text>
                        </View>
                      )}
                    </Pressable>

                    {/* Crisp native typography caption box + selectable speech bubbles */}
                    <View style={{ padding: 14, gap: 10 }}>
                      <View
                        style={{
                          backgroundColor: isNight ? colors.nightBg : colors.parchment,
                          borderRadius: 8,
                          borderWidth: 1.25,
                          borderColor: isNight ? "#3D3A33" : colors.ink,
                          paddingHorizontal: 11,
                          paddingVertical: 8,
                        }}
                      >
                        <Text
                          selectable
                          style={{
                            fontFamily: serifFont,
                            fontSize: 14,
                            lineHeight: Math.round(14 * lineHeights.indic),
                            color: ink,
                            writingDirection: activeLangMeta.rtl ? "rtl" : "ltr",
                            textAlign: activeLangMeta.rtl ? "right" : "left",
                          }}
                        >
                          {displayCaption}
                        </Text>
                      </View>

                      {displayDialogue.map((line, dIdx) => (
                        <View
                          key={`${panel.panel_id}_d${dIdx}`}
                          style={{
                            alignSelf: line.speaker.toLowerCase() === "guide" ? "flex-end" : "flex-start",
                            maxWidth: "90%",
                            backgroundColor:
                              line.speaker.toLowerCase() === "guide"
                                ? colors.teal
                                : isNight
                                  ? "#2A2720"
                                  : colors.surface,
                            borderRadius: 14,
                            borderWidth: 1.25,
                            borderColor:
                              line.speaker.toLowerCase() === "guide" ? colors.tealDark : border,
                            paddingHorizontal: 11,
                            paddingVertical: 7,
                            gap: 2,
                          }}
                        >
                          <Text
                            style={{
                              fontFamily: sansFont,
                              fontSize: 9,
                              fontWeight: "800",
                              letterSpacing: 0.8,
                              color:
                                line.speaker.toLowerCase() === "guide"
                                  ? colors.gold
                                  : colors.terracotta,
                            }}
                          >
                            {line.speaker.toUpperCase()}
                          </Text>
                          <Text
                            selectable
                            style={{
                              fontFamily: sansFont,
                              fontSize: 13,
                              lineHeight: Math.round(13 * lineHeights.indic),
                              color: line.speaker.toLowerCase() === "guide" ? colors.surface : ink,
                              writingDirection: activeLangMeta.rtl ? "rtl" : "ltr",
                              textAlign: activeLangMeta.rtl ? "right" : "left",
                            }}
                          >
                            {line.line}
                          </Text>
                        </View>
                      ))}

                      {panel.significance ? (
                        <Text style={{ fontFamily: sansFont, fontSize: 11.5, lineHeight: 16, color: muted }}>
                          <Text style={{ fontWeight: "700", color: isNight ? colors.gold : colors.espresso }}>Significance: </Text>
                          {panel.significance}
                        </Text>
                      ) : null}

                      <Text style={{ fontFamily: sansFont, fontSize: 10.5, fontWeight: "700", color: isNight ? colors.gold : colors.forest }}>
                        Tap panel for verbatim source proof →
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          )}
          {/* Continuity Bible compact bar */}
          {!paper && comic && !generating && (
            <Pressable
              onPress={() => setBibleExpanded((v) => !v)}
              style={{
                backgroundColor: mutedBg,
                borderRadius: 12,
                paddingHorizontal: 14,
                paddingVertical: 10,
                borderWidth: 1,
                borderColor: isNight ? "#3A3832" : "#DED5C5",
                gap: 8,
              }}
            >
              <View className="flex-row flex-wrap items-center justify-between gap-2">
                <View className="flex-row items-center gap-2">
                  <SparkleIcon size={13} color={colors.gold} />
                  <Text style={{ fontFamily: sansFont, fontSize: 11, fontWeight: "700", color: ink, letterSpacing: 0.7 }}>
                    Characters & style
                  </Text>
                </View>
                <View className="flex-row items-center gap-1.5">
                  {comic.continuity_bible.entities.map((ent) => (
                    <View
                      key={ent.name}
                      className="flex-row items-center gap-1"
                      style={{ backgroundColor: cardBg, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 }}
                    >
                      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: ent.palette_hex }} />
                      <Text style={{ fontFamily: sansFont, fontSize: 10, fontWeight: "700", color: ink }}>
                        {ent.name}
                      </Text>
                    </View>
                  ))}
                </View>
              </View>
              {bibleExpanded && (
                <Text style={{ fontFamily: sansFont, fontSize: 12, color: muted }}>
                  {comic.continuity_bible.summary}
                </Text>
              )}
            </Pressable>
          )}

        </View>
      </ScrollView>

      {/* Web / Tablet Right-Side Provenance Drawer */}
      {isWide && proofPanel && (
        <View
          style={{
            width: 360,
            borderLeftWidth: 1,
            borderLeftColor: isNight ? "#3A3832" : "#DED5C5",
          }}
        >
          {renderProofDrawerContent(proofPanel)}
        </View>
      )}

      {/* Mobile Bottom-Sheet Provenance Modal */}
      {!isWide && (
        <Modal
          visible={proofPanel !== null}
          transparent
          animationType="slide"
          onRequestClose={() => setProofPanel(null)}
        >
          <View style={{ flex: 1, backgroundColor: "rgba(26,25,22,0.45)", justifyContent: "flex-end" }}>
            <View
              style={{
                height: "70%",
                borderTopLeftRadius: 24,
                borderTopRightRadius: 24,
                overflow: "hidden",
              }}
            >
              {proofPanel && renderProofDrawerContent(proofPanel)}
            </View>
          </View>
        </Modal>
      )}

      {/* Full-screen Comic Panel Zoom / Pan Modal (resets to 1.0x on close or panel change) */}
      {comic && zoomPanelIndex !== null && comic.panels[zoomPanelIndex] && (() => {
        const zPanel = comic.panels[zoomPanelIndex]!;
        const isSampleImg = zPanel.image_url.startsWith("sample://");
        const activeLangMeta = getTranslateLanguage(bubbleLang);
        const translatedPanel =
          bubbleLang !== normalizeTranslateCode(comic.target_language)
            ? translatedBubbles[bubbleLang]?.[zPanel.panel_id]
            : undefined;
        const zCaption = translatedPanel?.caption ?? zPanel.caption;
        const zDialogue = translatedPanel?.dialogue ?? zPanel.dialogue;
        const canPrev = zoomPanelIndex > 0;
        const canNext = zoomPanelIndex < comic.panels.length - 1;
        const webPanProps =
          Platform.OS === "web"
            ? ({
                onWheel: (e: { preventDefault: () => void; deltaY: number }) => {
                  e.preventDefault();
                  setPanelZoomClamped(panelZoom + (e.deltaY < 0 ? 0.25 : -0.25));
                },
                onMouseDown: (e: { clientX: number; clientY: number }) => {
                  if (panelZoom <= 1) return;
                  panelDragRef.current = { x: e.clientX, y: e.clientY, ox: panelPan.x, oy: panelPan.y };
                },
                onMouseMove: (e: { clientX: number; clientY: number }) => {
                  if (!panelDragRef.current) return;
                  setPanelPan({
                    x: panelDragRef.current.ox + (e.clientX - panelDragRef.current.x),
                    y: panelDragRef.current.oy + (e.clientY - panelDragRef.current.y),
                  });
                },
                onMouseUp: () => {
                  panelDragRef.current = null;
                },
                onMouseLeave: () => {
                  panelDragRef.current = null;
                },
              } as Record<string, unknown>)
            : {};

        const artwork = (
          <View
            style={{
              width: "100%",
              maxWidth: 680,
              transform:
                Platform.OS === "web"
                  ? [{ translateX: panelPan.x }, { translateY: panelPan.y }, { scale: panelZoom }]
                  : [{ scale: panelZoom }],
              borderRadius: 14,
              overflow: "hidden",
              backgroundColor: mutedBg,
              borderWidth: 1,
              borderColor: "#3A3A34",
            }}
          >
            {zPanel.diagram_steps?.length ? <ResearchDiagram panel={zPanel} zoom/> : isSampleImg ? (
              <SamplePanel panel={zPanel} style={comic.style} index={zoomPanelIndex} />
            ) : (
              <AccountImage
                path={absoluteApiUrl(zPanel.image_url)}
                style={{ width: "100%", aspectRatio: zPanel.aspect_ratio ?? (comic.style === "webtoon" ? 3 / 4 : 4 / 3), backgroundColor: mutedBg }}
                resizeMode="contain"
                accessibilityLabel={zCaption}
              />
            )}
          </View>
        );

        return (
          <Modal visible transparent={false} animationType="none" onRequestClose={closePanelZoom}>
            <View
              style={{
                flex: 1,
                backgroundColor: "#111110",
                paddingTop: Platform.OS === "web" ? 16 : 48,
                paddingBottom: 18,
                paddingHorizontal: 14,
                gap: 12,
              }}
            >
              <View
                className="flex-row flex-wrap items-center justify-between gap-2"
                style={{ borderBottomWidth: 1, borderBottomColor: "#292925", paddingBottom: 10 }}
              >
                <View style={{ gap: 2 }}>
                  <Text style={{ fontFamily: sansFont, fontSize: 10.5, fontWeight: "700", color: colors.gold, letterSpacing: 1 }}>
                    PANEL {zoomPanelIndex + 1} OF {comic.panels.length} · {zPanel.panel_id}
                  </Text>
                  <Text style={{ fontFamily: sansFont, fontSize: 12.5, fontWeight: "600", color: "#F2EFE9" }}>
                    Zoom: {panelZoom.toFixed(1)}×{Platform.OS === "web" && panelZoom > 1 ? " · Drag to pan" : ""}
                  </Text>
                </View>

                <View className="flex-row items-center gap-1.5">
                  {[1, 1.5, 2, 3].map((level) => (
                    <Pressable
                      key={level}
                      onPress={() => setPanelZoomClamped(level)}
                      accessibilityRole="button"
                      accessibilityLabel={`Panel zoom ${level}x`}
                      style={{
                        paddingHorizontal: 8,
                        paddingVertical: 5,
                        borderRadius: 999,
                        backgroundColor: Math.abs(panelZoom - level) < 0.05 ? colors.teal : "#242421",
                        borderWidth: 1,
                        borderColor: Math.abs(panelZoom - level) < 0.05 ? colors.teal : "#3F3D36",
                      }}
                    >
                      <Text style={{ fontFamily: sansFont, fontSize: 11, fontWeight: "700", color: "#F2EFE9" }}>
                        {level}×
                      </Text>
                    </Pressable>
                  ))}
                  <Pressable
                    onPress={closePanelZoom}
                    accessibilityRole="button"
                    accessibilityLabel="Close panel zoom"
                    style={{
                      width: 32,
                      height: 32,
                      borderRadius: 16,
                      backgroundColor: "#242421",
                      borderWidth: 1,
                      borderColor: "#3F3D36",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <CloseIcon size={15} color="#F2EFE9" />
                  </Pressable>
                </View>
              </View>

              {Platform.OS === "web" ? (
                <View
                  {...webPanProps}
                  style={{ flex: 1, overflow: "hidden", alignItems: "center", justifyContent: "center" }}
                >
                  {artwork}
                </View>
              ) : (
                <ScrollView
                  style={{ flex: 1 }}
                  maximumZoomScale={4}
                  minimumZoomScale={1}
                  contentContainerStyle={{ flexGrow: 1, alignItems: "center", justifyContent: "center" }}
                >
                  {artwork}
                </ScrollView>
              )}

              {/* Crisp native-text caption + dialogue bubbles inside zoom view (zero horizontal overflow) */}
              <View
                style={{
                  backgroundColor: "#1B1A17",
                  borderRadius: 14,
                  borderWidth: 1,
                  borderColor: "#32302A",
                  padding: 12,
                  gap: 6,
                  maxWidth: "100%",
                }}
              >
                <Text
                  style={{
                    fontFamily: serifFont,
                    fontSize: 13.5,
                    lineHeight: Math.round(13.5 * lineHeights.indic),
                    color: "#F2EFE9",
                    writingDirection: activeLangMeta.rtl ? "rtl" : "ltr",
                    textAlign: activeLangMeta.rtl ? "right" : "left",
                    flexShrink: 1,
                  }}
                >
                  {zCaption}
                </Text>
                {zDialogue.slice(0, 2).map((line, dIdx) => (
                  <Text
                    key={`${zPanel.panel_id}_zd${dIdx}`}
                    style={{
                      fontFamily: sansFont,
                      fontSize: 12,
                      lineHeight: Math.round(12 * lineHeights.indic),
                      color: "#D3CEC2",
                      writingDirection: activeLangMeta.rtl ? "rtl" : "ltr",
                      textAlign: activeLangMeta.rtl ? "right" : "left",
                      flexShrink: 1,
                    }}
                  >
                    <Text style={{ fontWeight: "700", color: colors.gold }}>{line.speaker}: </Text>
                    {line.line}
                  </Text>
                ))}
              </View>

              <View className="flex-row items-center justify-between gap-2">
                <Pressable
                  disabled={!canPrev}
                  accessibilityRole="button"
                  accessibilityLabel="Previous panel"
                  onPress={() => openPanelZoom(zoomPanelIndex - 1)}
                  style={{
                    paddingHorizontal: 14,
                    paddingVertical: 8,
                    borderRadius: 999,
                    backgroundColor: canPrev ? "#242421" : "#181816",
                    borderWidth: 1,
                    borderColor: "#3F3D36",
                    opacity: canPrev ? 1 : 0.45,
                  }}
                >
                  <Text style={{ fontFamily: sansFont, fontSize: 12, fontWeight: "700", color: "#F2EFE9" }}>
                    ← Prev
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Open source proof from zoom"
                  onPress={() => {
                    closePanelZoom();
                    setProofPanel(zPanel);
                  }}
                  style={{
                    paddingHorizontal: 14,
                    paddingVertical: 8,
                    borderRadius: 999,
                    backgroundColor: colors.terracotta,
                  }}
                >
                  <Text style={{ fontFamily: sansFont, fontSize: 12, fontWeight: "700", color: colors.surface }}>
                    Source Proof
                  </Text>
                </Pressable>
                <Pressable
                  disabled={!canNext}
                  accessibilityRole="button"
                  accessibilityLabel="Next panel"
                  onPress={() => openPanelZoom(zoomPanelIndex + 1)}
                  style={{
                    paddingHorizontal: 14,
                    paddingVertical: 8,
                    borderRadius: 999,
                    backgroundColor: canNext ? "#242421" : "#181816",
                    borderWidth: 1,
                    borderColor: "#3F3D36",
                    opacity: canNext ? 1 : 0.45,
                  }}
                >
                  <Text style={{ fontFamily: sansFont, fontSize: 12, fontWeight: "700", color: "#F2EFE9" }}>
                    Next →
                  </Text>
                </Pressable>
              </View>
            </View>
          </Modal>
        );
      })()}
    </View>
  );
}
