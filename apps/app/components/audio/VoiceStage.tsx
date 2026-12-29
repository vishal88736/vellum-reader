import { mediaUrl } from "@/lib/account";
import {MediaTableGrid,FigurePreviewArt} from "../reader/MediaLightboxModal";
import {Spot} from "../Forest";
import { useCallback, useEffect, useRef, useState } from "react";
import { AkshuMascot } from "@akshara/akshu";
import {
  findActiveSentenceIndex,
  formatTimeMs,
  nextPlaybackSpeed,
  useAksharaAudio,
} from "@akshara/audio";
import type {
  AskAkshuResponse,
  AudioJobStatus,
  AudioMode,
  ChapterAudioResponse,
  ContentBlock,
} from "@akshara/schema";
import { colors, fontFamilies, lineHeights } from "@akshara/tokens";
import Slider from "@react-native-community/slider";
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
} from "expo-audio";
import {
  ActivityIndicator,
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Switch,
  Text,
  TextInput,
  useWindowDimensions,
  View,
  type ScrollViewInstance,
} from "react-native";
import { STORYBOOK_ASSETS, paperBlendStyle } from "@/components/StorybookArt";
import { FallbackChip } from "@/components/FallbackChip";
import { ChevronDownIcon, CloseIcon, GlobeIcon, PauseIcon, PlayIcon, SearchIcon, SparkleIcon } from "@/components/Icons";
import {
  absoluteApiUrl,
  sourceChapter,
  askAkshuQuestion,
  generateChapterAudio,
  transcribeDocumentAudio,
} from "@/lib/api";
import {
  NATIVE_TTS_LANGUAGES,
  TEXT_ONLY_TTS_LANGUAGES,
  TTS_LANGUAGES,
  getTranslateLanguage,
  normalizeTranslateCode,
  toTtsBcp47,
} from "@/lib/languages";
import { useAksharaStore } from "@/lib/store";
import { useIsOffline } from "@/services/offlineCache";

interface VoiceStageProps {
  paper?: boolean;
  initialMode?:AudioMode;
  documentId: string;
  documentTitle: string;
  chapterIndex?: number;
  blocks: ContentBlock[];
  onCiteBlock?: (blockId: string) => void;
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

export function VoiceStage({
  paper = false,
  initialMode="verbatim",
  documentId,
  documentTitle,
  chapterIndex = 0,
  blocks,
  onCiteBlock,
}: VoiceStageProps) {
  const { width } = useWindowDimensions();
  const isWide = width >= 768;
  const split = width>=940;
  const passageRef = useRef<ScrollViewInstance>(null);
  const passageOffsets=useRef<Record<string,number>>({});
  const transcriptTop=useRef(0);
  const isOffline = useIsOffline();

  const activeBlockId = useAksharaStore((s) => s.activeBlockId);
  const setActiveBlockId = useAksharaStore((s) => s.setActiveBlockId);
  const saveToVault = useAksharaStore((s) => s.saveToVault);
  const recordActivity = useAksharaStore((s) => s.recordActivity);
  const typography = useAksharaStore((s) => s.typography);
  const setMiniPlayer = useAksharaStore((s) => s.setMiniPlayer);

  const [mode, setMode] = useState<AudioMode>(initialMode);
  const language = useAksharaStore(s=>s.targetLanguage);
  const setLanguage = useAksharaStore(s=>s.setTargetLanguage);
  const [codeMix, setCodeMix] = useState<boolean>(false);
  const [track, setTrack] = useState<ChapterAudioResponse | null>(null);
  const [retry, setRetry] = useState(0);
  const [loadingTrack, setLoadingTrack] = useState(false);
  const [jobProgress, setJobProgress] = useState<{ status: AudioJobStatus; progress: number }>({
    status: "queued",
    progress: 0,
  });

  // Ask Akshu interactive state
  const [askOpen, setAskOpen] = useState(false);
  const [question, setQuestion] = useState("");
  const [thinking, setThinking] = useState(false);
  const [recordingMic, setRecordingMic] = useState(false);
  const [transcribingMic, setTranscribingMic] = useState(false);
  const [micStatusNote, setMicStatusNote] = useState<string | null>(null);
  const [qaAnswer, setQaAnswer] = useState<AskAkshuResponse | null>(null);
  const [sttFallbackUsed, setSttFallbackUsed] = useState(false);
  const [trackError, setTrackError] = useState<string | null>(null);
  const [trackErrorKind, setTrackErrorKind] = useState<"mock" | "fallback" | "error" | null>(null);
  const [langPickerOpen, setLangPickerOpen] = useState(false);
  const [langQuery, setLangQuery] = useState("");
  const [pendingLang, setPendingLang] = useState("en");

  const wasPlayingBeforeAsk = useRef(false);
  const loggedListenRef = useRef<string | null>(null);
  const webRecorderRef = useRef<MediaRecorder | null>(null);
  const webChunksRef = useRef<Blob[]>([]);
  const webStreamRef = useRef<MediaStream | null>(null);

  const nativeRecorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const audio = useAksharaAudio();
  const scrollRef = useRef<ScrollViewInstance>(null);
  const sentenceOffsets = useRef<Record<number, number>>({});

  const isNight = typography.theme === "night";
  const pageBg = isNight ? colors.nightBg : colors.parchment;
  const cardBg = isNight ? colors.nightSurface : colors.surface;
  const mutedBg = isNight ? "#262420" : colors.cardBg;
  const ink = isNight ? colors.nightInk : colors.ink;
  const muted = isNight ? "#A8A295" : colors.mutedInk;
  const border = isNight ? "#3A3832" : "#DFD6C5";

  useEffect(() => {
    if (!blocks.length) return;
    const controller = new AbortController();
    const { signal } = controller;
    audio.pause();
    setTrack(null);
    setMiniPlayer(null);
    setLoadingTrack(true);
    setTrackError(null);
    setTrackErrorKind(null);
    setJobProgress({ status: "queued", progress: 0 });
    const load = async () => {
      try {
        if (isOffline) throw new Error("Connect to the internet to load narration.");
        const result = await generateChapterAudio({
          documentId, chapterIndex, mode, language, codeMix, signal,
          onProgress: (job) => {
            if (!signal.aborted) setJobProgress({ status: job.status, progress: job.progress });
          },
        });
        if (signal.aborted) return;
        if (result.provider.startsWith("mock-")) {
          setTrackErrorKind("mock");
          throw new Error("Backend is in mock mode — live speech requires AKSHARA_PROVIDER_MODE=live.");
        }
        if (result.fallback_used || result.provider === "fallback-synth") {
          setTrackErrorKind("fallback");
          throw new Error("Speech fell back to a placeholder tone — live synthesis is currently unavailable.");
        }
        if (normalizeTranslateCode(result.language) !== normalizeTranslateCode(language) || result.mode !== mode || result.code_mix !== codeMix) {
          setTrackErrorKind("error");
          throw new Error("The audio track does not match your selection. Please retry.");
        }
        const url = await mediaUrl(absoluteApiUrl(result.audio_url));
        if (signal.aborted) return;
        audio.loadTrack({
          url,
          title: `${documentTitle} (${mode === "podcast" ? "Podcast" : "Verbatim"})`,
          artist: "Akshara",
          durationMs: result.duration_ms,
        }, false);
        setTrack(result);
      } catch (err) {
        if (!signal.aborted) {
          setTrackErrorKind((prev) => prev ?? "error");
          setTrackError(err instanceof Error && !/failed to fetch|network request failed/i.test(err.message) ? err.message : "Audio is unavailable. Check your connection and retry.");
        }
      } finally {
        if (!signal.aborted) setLoadingTrack(false);
      }
    };
    // Avoid starting a paid synthesis for every tap when switching quickly.
    const timer = setTimeout(() => void load(), 350);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
    // Playback state updates must not trigger a fresh synthesis.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blocks.length, chapterIndex, documentId, documentTitle, isOffline, language, mode, codeMix, retry]);

  // Cleanup any open Web microphone stream on unmount
  useEffect(() => {
    return () => {
      try {
        if (webRecorderRef.current && webRecorderRef.current.state !== "inactive") {
          webRecorderRef.current.stop();
        }
        webStreamRef.current?.getTracks().forEach((t) => t.stop());
      } catch {
        // ignore cleanup errors
      }
    };
  }, []);

  // Auto-record listen activity once per document per mount when playback runs
  useEffect(() => {
    if (!audio.isPlaying || loggedListenRef.current === documentId) return;
    loggedListenRef.current = documentId;
    recordActivity("listen", { docTitle: documentTitle });
  }, [audio.isPlaying, documentId, documentTitle, recordActivity]);

  const activeSentenceIdx = track
    ? findActiveSentenceIndex(track.alignment, audio.positionMs)
    : -1;
  const activeEntry = track && activeSentenceIdx >= 0 ? track.alignment[activeSentenceIdx] : null;

  useEffect(() => {
    if (!activeEntry) return;
    if (audio.isPlaying && activeEntry.block_id !== activeBlockId) {
      setActiveBlockId(activeEntry.block_id);
    }
    const passageY=passageOffsets.current[activeEntry.block_id];
    if(split && audio.isPlaying && passageY!==undefined)passageRef.current?.scrollTo({y:Math.max(0,passageY-110),animated:true});
    const y = sentenceOffsets.current[activeSentenceIdx];
    if (typeof y === "number" && audio.isPlaying) {
      scrollRef.current?.scrollTo({ y: Math.max(0,transcriptTop.current + y - 128), animated: true });
    }
  }, [split,activeBlockId, activeEntry, activeSentenceIdx, audio.isPlaying, setActiveBlockId]);

  useEffect(() => {
    if (!track || track.language !== language || track.mode !== mode || track.code_mix !== codeMix) return;
    setMiniPlayer({
      documentId,
      documentTitle,
      mode,
      language,
      codeMix,
      isPlaying: audio.isPlaying || audio.isOverlayActive,
      positionMs: audio.positionMs,
      durationMs: audio.durationMs || track.duration_ms,
      playbackRate: audio.playbackRate,
      amplitude: audio.amplitude,
      activeLine: activeEntry?.text ?? "",
      controls: {
        toggle: audio.toggle,
        skipBy: audio.skipBy,
        cycleRate: () => audio.setRate(nextPlaybackSpeed(audio.playbackRate)),
      },
    });
  }, [
    activeEntry?.text,
    audio.amplitude,
    audio.durationMs,
    audio.isOverlayActive,
    audio.isPlaying,
    audio.playbackRate,
    audio.positionMs,
    audio.setRate,
    audio.skipBy,
    audio.toggle,
    codeMix,
    documentId,
    documentTitle,
    language,
    mode,
    setMiniPlayer,
    track,
  ]);

  const submitAskAkshu = useCallback(
    async (explicitQuestion?: string) => {
      const trimmed = (explicitQuestion ?? question).trim();
      if (!trimmed) return;
      setQuestion(trimmed);
      setThinking(true);
      setQaAnswer(null);
      setMicStatusNote(null);
      try {
        const res = await askAkshuQuestion({
          documentId,
          question: trimmed,
          activeBlockId: activeEntry?.block_id ?? activeBlockId,
          blocks,
          documentTitle,
          language,
          codeMix,
        });
        setQaAnswer(res);
        setThinking(false);
        if (!res.audio_url) {
          setMicStatusNote("Speech unavailable. Read Akshu’s answer below.");
          return;
        }
        const replyUrl = res.audio_url.startsWith("sample://")
          ? res.audio_url
          : await mediaUrl(absoluteApiUrl(res.audio_url));
        audio.playOverlayClip(replyUrl, res.duration_ms, () => {
          if (wasPlayingBeforeAsk.current) {
            audio.play();
          }
        });
      } catch {
        setMicStatusNote("Akshu couldn’t finish the request. Please try again.");
        setThinking(false);
      }
    },
    [activeBlockId, activeEntry?.block_id, audio, blocks, codeMix, documentId, documentTitle, language, question],
  );

  const startWebSpeechFallback = useCallback(() => {
    if (Platform.OS !== "web" || typeof window === "undefined") return false;
    const Rec =
      (window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognitionLike }).webkitSpeechRecognition;
    if (!Rec) return false;
    try {
      const rec = new Rec();
      rec.lang = `${language}-IN`;
      rec.interimResults = false;
      setRecordingMic(true);
      setMicStatusNote("Offline browser dictation fallback");
      rec.onresult = (ev) => {
        const transcript = ev.results?.[0]?.[0]?.transcript;
        if (transcript) {
          setQuestion(transcript);
          void submitAskAkshu(transcript);
        }
      };
      rec.onerror = () => setRecordingMic(false);
      rec.onend = () => setRecordingMic(false);
      rec.start();
      return true;
    } catch {
      setRecordingMic(false);
      return false;
    }
  }, [language, submitAskAkshu]);

  const stopMicAndTranscribe = useCallback(async () => {
    const langHint = codeMix && (language === "hi" || language === "en") ? "hi-en" : language;

    if (Platform.OS === "web") {
      const recorder = webRecorderRef.current;
      if (!recorder || recorder.state === "inactive") {
        setRecordingMic(false);
        return;
      }
      setRecordingMic(false);
      setTranscribingMic(true);
      setThinking(true);
      setMicStatusNote("Transcribing via Saaras v4…");

      await new Promise<void>((resolve) => {
        recorder.onstop = () => resolve();
        recorder.stop();
      });
      webStreamRef.current?.getTracks().forEach((t) => t.stop());
      webStreamRef.current = null;
      webRecorderRef.current = null;

      const mimeType = recorder.mimeType || "audio/webm";
      const blob = new Blob(webChunksRef.current, { type: mimeType });
      webChunksRef.current = [];

      if (blob.size === 0) {
        setTranscribingMic(false);
        setThinking(false);
        setMicStatusNote("No audio captured — type or try again.");
        return;
      }

      try {
        const res = await transcribeDocumentAudio(documentId, blob, langHint);
        setSttFallbackUsed(Boolean(res.fallback_used));
        setTranscribingMic(false);
        if (res.transcript.trim()) {
          await submitAskAkshu(res.transcript.trim());
        } else {
          setThinking(false);
          setMicStatusNote("Could not hear a question clearly — type below or retry.");
        }
      } catch {
        setTranscribingMic(false);
        setThinking(false);
        setSttFallbackUsed(true);
        setMicStatusNote("Transcription unavailable — type your question below.");
      }
      return;
    }

    // Native iOS / Android via expo-audio recorder
    setRecordingMic(false);
    setTranscribingMic(true);
    setThinking(true);
    setMicStatusNote("Transcribing via Saaras v4…");
    try {
      await nativeRecorder.stop();
      const uri = nativeRecorder.uri;
      if (!uri) {
        setTranscribingMic(false);
        setThinking(false);
        setMicStatusNote("No audio captured — type your question below.");
        return;
      }
      const res = await transcribeDocumentAudio(
        documentId,
        { uri, name: "ask.m4a", type: "audio/m4a" },
        langHint,
      );
      setSttFallbackUsed(Boolean(res.fallback_used));
      setTranscribingMic(false);
      if (res.transcript.trim()) {
        await submitAskAkshu(res.transcript.trim());
      } else {
        setThinking(false);
        setMicStatusNote("No speech detected — type below or try again.");
      }
    } catch {
      setTranscribingMic(false);
      setThinking(false);
      setSttFallbackUsed(true);
      setMicStatusNote("Transcription unavailable — type your question below.");
    }
  }, [codeMix, documentId, language, nativeRecorder, submitAskAkshu]);

  const handleAskAkshuPress = useCallback(async () => {
    if (recordingMic) {
      await stopMicAndTranscribe();
      return;
    }

    wasPlayingBeforeAsk.current = audio.isPlaying;
    audio.pause();
    setAskOpen(true);
    setQaAnswer(null);
    setMicStatusNote(null);

    // Offline falls back to Web SpeechRecognition / typing; online (including sample_attention) hits live /transcribe.
    if (isOffline) {
      startWebSpeechFallback();
      return;
    }

    if (Platform.OS === "web") {
      if (typeof navigator !== "undefined" && navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== "undefined") {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          webStreamRef.current = stream;
          webChunksRef.current = [];
          const preferredMime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
            ? "audio/webm;codecs=opus"
            : MediaRecorder.isTypeSupported("audio/webm")
              ? "audio/webm"
              : "";
          const recorder = preferredMime
            ? new MediaRecorder(stream, { mimeType: preferredMime })
            : new MediaRecorder(stream);
          recorder.ondataavailable = (ev) => {
            if (ev.data && ev.data.size > 0) {
              webChunksRef.current.push(ev.data);
            }
          };
          webRecorderRef.current = recorder;
          recorder.start();
          setRecordingMic(true);
          setMicStatusNote("Recording · tap Stop & Send when done");
          return;
        } catch {
          // Permission denied or unsupported codec -> try SpeechRecognition fallback
          startWebSpeechFallback();
          return;
        }
      }
      startWebSpeechFallback();
      return;
    }

    // Native iOS / Android microphone recording via expo-audio
    try {
      const perm = await requestRecordingPermissionsAsync();
      if (!perm.granted) {
        setMicStatusNote("Microphone permission denied — type your question below.");
        return;
      }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await nativeRecorder.prepareToRecordAsync();
      nativeRecorder.record();
      setRecordingMic(true);
      setMicStatusNote("Recording · tap Stop & Send when done");
    } catch {
      setMicStatusNote("Could not start mic — type your question below.");
    }
  }, [audio, isOffline, nativeRecorder, recordingMic, startWebSpeechFallback, stopMicAndTranscribe]);

  const anyFallbackUsed = Boolean(
    track?.fallback_used || qaAnswer?.fallback_used || sttFallbackUsed,
  );

  const mascotState = loadingTrack || thinking || transcribingMic
    ? "thinking"
    : audio.isPlaying || audio.isOverlayActive
      ? "speaking"
      : "idle";

  const effectiveAmplitude =
    audio.isPlaying || audio.isOverlayActive ? Math.max(0.18, audio.amplitude) : 0.08;

  return (
    <View style={{flex:1,alignSelf:"center",width:"100%",maxWidth:1320,flexDirection:"row",backgroundColor:pageBg}}>
    {split&&<ScrollView ref={passageRef} style={{flex:1}} contentContainerStyle={{alignItems:"center",padding:32,gap:14}}>
      {!paper && <Image source={STORYBOOK_ASSETS.chapterVignette} resizeMode="contain" style={{width:250,height:82}}/>}
      <Text style={{fontFamily:serifFont,fontStyle:"italic",fontSize:18,color:ink}}>{paper ? "Section" : "Chapter"} {chapterIndex+1}</Text>
      <Text style={{fontFamily:serifFont,fontWeight:"700",fontSize:paper?23:32,textAlign:"center",color:ink}}>{documentTitle}</Text>
      {blocks.map(block=>{
        const selected=block.block_id===activeEntry?.block_id;
        const cue=track?.alignment.find(entry=>entry.block_id===block.block_id);
        return <Pressable key={block.block_id} accessibilityRole="button"
          accessibilityLabel={(cue?"Seek to ":"Read ")+block.text}
          onLayout={e=>passageOffsets.current[block.block_id]=e.nativeEvent.layout.y}
          onPress={()=>{if(cue){audio.seekToMs(cue.start_ms);setActiveBlockId(block.block_id)}else onCiteBlock?.(block.block_id)}}
          style={{width:"100%",maxWidth:680,borderRadius:10,padding:8,backgroundColor:selected?(isNight?"#383126":"#fff0c4"):"transparent"}}>
          {block.type==="table"?<MediaTableGrid compact markdown={block.text} isNight={isNight}/>:block.type==="figure"?<FigurePreviewArt block={block} height={160}/>:<Text style={{fontFamily:serifFont,fontWeight:block.type==="heading"?"700":"400",fontSize:typography.fontSize,lineHeight:typography.fontSize*1.55,color:ink}}>{block.text}</Text>}
        </Pressable>
      })}
    </ScrollView>}
    <View style={{width:split?Math.min(424,width*0.4):"100%",borderLeftWidth:split?1:0,borderColor:border}}>
    <ScrollView
      ref={scrollRef}
      style={{ flex: 1, backgroundColor: pageBg }}
      contentContainerStyle={{
        paddingHorizontal: width<370?9:14,
        paddingTop: 18,
        paddingBottom: 120,
        alignItems: "center",
      }}
    >
      <View style={{ width: "100%", maxWidth: 540, gap: 12 }}>
        <Text style={{fontFamily:serifFont,fontSize:25,fontWeight:"700",color:ink}}>{mode==="podcast"?"Podcast":"Listen"}</Text>
        {/* Mode Toggle (Verbatim vs Paper Podcast) + Language Picker + Code-Mix */}
        <View
          style={{
            backgroundColor: isNight?cardBg:colors.surface,
            borderRadius: 14,
            borderWidth: 1,
            borderColor: border,
            padding: 14,
            gap: 12,
          }}
        >
          <View className="flex-row flex-wrap items-center justify-between gap-2">
            <View
              className="flex-row"
              style={{
                backgroundColor: mutedBg,
                borderRadius: 999,
                padding: 3,
              }}
            >
              {(
                [
                  { id: "verbatim", label: "Verbatim" },
                  { id: "podcast", label: "Podcast" },
                ] as const
              ).map((opt) => {
                const active = mode === opt.id;
                return (
                  <Pressable
                    key={opt.id}
                    onPress={() => setMode(opt.id)}
                    style={{
                      paddingHorizontal: 14,
                      paddingVertical: 6,
                      borderRadius: 999,
                      backgroundColor: active ? colors.teal : "transparent",
                    }}
                  >
                    <Text
                      style={{
                        fontFamily: sansFont,
                        fontSize: 12,
                        fontWeight: "700",
                        color: active ? colors.surface : muted,
                      }}
                    >
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View className="flex-row items-center gap-2">
              {anyFallbackUsed && <FallbackChip isNight={isNight} />}
              <Text style={{ fontFamily: sansFont, fontSize: 11, fontWeight: "700", color: muted }}>
                Code-Mix
              </Text>
              <Switch
                disabled={language !== "en" && language !== "hi"}
                value={codeMix}
                onValueChange={setCodeMix}
                trackColor={{ false: "#C8C0B2", true: colors.terracotta }}
                thumbColor={colors.surface}
              />
            </View>
          </View>

          <View className="flex-row flex-wrap items-center justify-between gap-2">
            <View className="flex-row flex-wrap items-center gap-1.5">
              {TTS_LANGUAGES.slice(0, 4).map((l) => {
                const active = normalizeTranslateCode(language) === l.code;
                return (
                  <Pressable
                    key={l.code}
                    accessibilityRole="button"
                    accessibilityLabel={`Audio language ${l.label}`}
                    accessibilityState={{ selected: active }}
                    onPress={() => {
                      if (l.code !== "en" && l.code !== "hi") setCodeMix(false);
                      setLanguage(l.code);
                    }}
                    style={{
                      paddingHorizontal: 10,
                      paddingVertical: 4,
                      borderRadius: 999,
                      backgroundColor: active ? colors.forest : mutedBg,
                      borderWidth: 1,
                      borderColor: active ? colors.forestDark : border,
                    }}
                  >
                    <Text
                      style={{
                        fontFamily: sansFont,
                        fontSize: 11,
                        fontWeight: "700",
                        color: active ? "#FFFDF8" : muted,
                      }}
                    >
                      {l.shortLabel}
                    </Text>
                  </Pressable>
                );
              })}

              {!TTS_LANGUAGES.slice(0, 4).some((l) => l.code === normalizeTranslateCode(language)) && (() => {
                const meta = getTranslateLanguage(language);
                return (
                  <View
                    style={{
                      paddingHorizontal: 10,
                      paddingVertical: 4,
                      borderRadius: 999,
                      backgroundColor: meta.code === "sa" ? "#F5DC9B" : colors.forest,
                      borderWidth: 1,
                      borderColor: meta.code === "sa" ? colors.gold : colors.forestDark,
                    }}
                  >
                    <Text style={{ fontFamily: sansFont, fontSize: 11, fontWeight: "700", color: meta.code === "sa" ? colors.espresso : "#FFFDF8" }}>
                      {meta.shortLabel}
                    </Text>
                  </View>
                );
              })()}
            </View>

            <Pressable
              onPress={() => {
                setPendingLang(normalizeTranslateCode(language));
                setLangQuery("");
                setLangPickerOpen(true);
              }}
              accessibilityRole="button"
              accessibilityLabel="Open audio language picker"
              className="flex-row items-center gap-1.5"
              style={{
                paddingHorizontal: 11,
                paddingVertical: 5,
                borderRadius: 999,
                backgroundColor: isNight ? "#24221D" : colors.sageWash,
                borderWidth: 1,
                borderColor: isNight ? colors.gold : "#B7D0B5",
              }}
            >
              <GlobeIcon size={13} color={isNight ? colors.gold : colors.forest} />
              <Text style={{ fontFamily: sansFont, fontSize: 11.5, fontWeight: "700", color: isNight ? colors.gold : colors.forest }}>
                Languages
              </Text>
              <ChevronDownIcon size={12} color={isNight ? colors.gold : colors.forest} />
            </Pressable>
          </View>
          {normalizeTranslateCode(language) === "sa" && (
            <View
              style={{
                backgroundColor: isNight ? "#3A311A" : "#FDF2CE",
                borderRadius: 10,
                borderWidth: 1,
                borderColor: colors.gold,
                paddingHorizontal: 10,
                paddingVertical: 6,
              }}
            >
              <Text style={{ fontFamily: sansFont, fontSize: 11, fontWeight: "600", color: isNight ? colors.gold : colors.espresso }}>
                Sanskrit audio uses the Devanagari Hindi voice fallback (hi-IN).
              </Text>
            </View>
          )}
        </View>

        {/* Centerpiece: Storybook Watercolor Host Avatars (Podcast) / Akshu Companion (Verbatim) */}
        <View
          style={{
            backgroundColor: isNight ? colors.nightSurface : colors.surface,
            borderRadius: 24,
            borderWidth: 1,
            borderColor: isNight ? "#33312C" : "#E3DBC9",
            paddingVertical: 14,
            paddingHorizontal: width<375?10:16,
            alignItems: "center",
            gap: 14,
          }}
        >
          {mode === "podcast" ? (
            <View className="flex-row items-center justify-center gap-6" style={{ paddingVertical: 8 }}>
              <View style={{ alignItems: "center", gap: 6 }}>
                <Image
                  source={STORYBOOK_ASSETS.hostFox}
                  style={[
                    {
                      width: width<380?68:90,
                      height: width<380?68:90,
                      borderRadius: 48,
                      borderWidth: 2,
                      borderColor: isNight ? colors.gold : colors.forest,
                    },
                    isNight ? {} : (paperBlendStyle as object),
                  ]}
                  resizeMode="cover"
                />
                <Text style={{ fontFamily: sansFont, fontSize: 12, fontWeight: "700", color: ink }}>
                  Host A
                </Text>
              </View>
              <View className="flex-row items-center gap-1" style={{ height: 42 }}>
                {[12, 24, 34, 20, 38, 16, 26].map((h, i) => (
                  <View
                    key={i}
                    style={{
                      width: 4,
                      height: Math.max(8, Math.round(h * (audio.isPlaying ? 0.65 + effectiveAmplitude * 0.6 : 0.45))),
                      borderRadius: 2,
                      backgroundColor: isNight ? colors.gold : colors.forest,
                    }}
                  />
                ))}
              </View>
              <View style={{ alignItems: "center", gap: 6 }}>
                <Image
                  source={STORYBOOK_ASSETS.hostBear}
                  style={[
                    {
                      width: width<380?68:90,
                      height: width<380?68:90,
                      borderRadius: 48,
                      borderWidth: 2,
                      borderColor: isNight ? colors.gold : colors.forest,
                    },
                    isNight ? {} : (paperBlendStyle as object),
                  ]}
                  resizeMode="cover"
                />
                <Text style={{ fontFamily: sansFont, fontSize: 12, fontWeight: "700", color: ink }}>
                  Host B
                </Text>
              </View>
            </View>
          ) : (
            <View style={{ height: 150, alignItems: "center", justifyContent: "center" }}>
              <Image
                source={STORYBOOK_ASSETS.akshuBear}
                style={[{ width: 140, height: 140, borderRadius: 70 }, isNight ? {} : (paperBlendStyle as object)]}
                resizeMode="contain"
              />
            </View>
          )}

          <View style={{ alignItems: "center", gap: 4, width: "100%" }}>
            <Text style={{ fontFamily: sansFont, fontSize: 10, fontWeight: "800", letterSpacing: 1.1, color: colors.terracotta }}>
              {loadingTrack
                ? `${language.toUpperCase()} · ${jobProgress.status.toUpperCase()} · ${jobProgress.progress}%`
                : transcribingMic
                  ? "TRANSCRIBING WITH SAARAS V4…"
                  : thinking
                    ? "THINKING IN DOCUMENT…"
                    : audio.isOverlayActive
                      ? "AKSHU · GROUNDED ANSWER"
                      : mode === "podcast"
                        ? `${activeEntry?.speaker?.toUpperCase() ?? "HOST"} · ${paper ? "PAPER PODCAST" : "PODCAST"}`
                        : "VERBATIM NARRATION"}
            </Text>
            <Text
              numberOfLines={1}
              style={{ fontFamily: serifFont, fontSize: 20, fontWeight: "700", color: ink }}
            >
              {documentTitle}
            </Text>

            {loadingTrack && (
              <View style={{ width: "80%", maxWidth: 320, gap: 4, marginTop: 6 }}>
                <View style={{ height: 6, borderRadius: 999, backgroundColor: isNight ? "#3B3831" : "#E1D9C8", overflow: "hidden" }}>
                  <View
                    style={{
                      width: `${Math.max(8, jobProgress.progress)}%`,
                      height: "100%",
                      backgroundColor: colors.teal,
                      borderRadius: 999,
                    }}
                  />
                </View>
              </View>
            )}

            {trackError && (
              <View style={{ alignItems: "center", gap: 6 }}>
                {(trackErrorKind === "mock" || trackError.includes("mock mode")) && (
                  <FallbackChip label="Mock mode" isNight={isNight} />
                )}
                {trackErrorKind === "fallback" && (
                  <FallbackChip label="Fallback mode" isNight={isNight} />
                )}
                <Text
                  accessibilityRole="alert"
                  accessibilityLabel="Audio error message"
                  style={{ fontFamily: sansFont, fontSize: 11.5, color: colors.terracotta, textAlign: "center" }}
                >
                  {trackError}{" "}
                  <Text
                    accessibilityRole="button"
                    style={{ fontWeight: "700", textDecorationLine: "underline" }}
                    onPress={() => setRetry((n) => n + 1)}
                  >
                    Retry
                  </Text>
                </Text>
              </View>
            )}
          </View>

          {/* Scrubber */}
          <View style={{ width: "100%", gap: 2, overflow: "hidden" }}>
            <Slider
              disabled={!track}
              minimumValue={0}
              maximumValue={Math.max(1000, audio.durationMs || track?.duration_ms || 1000)}
              value={Math.min(audio.positionMs, Math.max(1000, audio.durationMs || 1000))}
              onSlidingComplete={(val) => audio.seekToMs(val)}
              minimumTrackTintColor={colors.forest}
              maximumTrackTintColor={isNight ? "#4A473E" : "#D6CCBA"}
              thumbTintColor={colors.teal}
              style={{ width: "100%", minWidth: 0, alignSelf: "stretch", height: 32 }}
            />
            <View className="flex-row items-center justify-between">
              <Text style={{ fontFamily: sansFont, fontSize: 11, color: muted }}>
                {formatTimeMs(track ? audio.positionMs : 0)}
              </Text>
              <Text style={{ fontFamily: sansFont, fontSize: 11, color: muted }}>
                {formatTimeMs(track ? audio.durationMs || track.duration_ms : 0)}
              </Text>
            </View>
          </View>

          {/* Transport Controls */}
          <View className="flex-row items-center justify-center" style={{gap:width<380?5:12}}>
            <Pressable
              onPress={() => audio.setRate(nextPlaybackSpeed(audio.playbackRate))}
              style={{
                paddingHorizontal: 12,
                paddingVertical: 9,
                borderRadius: 999,
                backgroundColor: mutedBg,
              }}
            >
              <Text style={{ fontFamily: sansFont, fontSize: 12, fontWeight: "700", color: ink }}>
                {audio.playbackRate}×
              </Text>
            </Pressable>

            <Pressable
              onPress={() => audio.skipBy(-15000)}
              style={{
                paddingHorizontal: 14,
                paddingVertical: 9,
                borderRadius: 999,
                backgroundColor: mutedBg,
              }}
            >
              <Text style={{ fontFamily: sansFont, fontSize: 12, fontWeight: "700", color: ink }}>
                −15s
              </Text>
            </Pressable>

            <Pressable
              onPress={audio.toggle}
              disabled={loadingTrack || !track}
              style={{
                width: 58,
                height: 58,
                borderRadius: 29,
                backgroundColor: colors.teal,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              {loadingTrack ? (
                <ActivityIndicator color={colors.surface} />
              ) : audio.isPlaying ? (
                <PauseIcon size={24} />
              ) : (
                <PlayIcon size={24} />
              )}
            </Pressable>

            <Pressable
              onPress={() => audio.skipBy(15000)}
              style={{
                paddingHorizontal: 14,
                paddingVertical: 9,
                borderRadius: 999,
                backgroundColor: mutedBg,
              }}
            >
              <Text style={{ fontFamily: sansFont, fontSize: 12, fontWeight: "700", color: ink }}>
                +15s
              </Text>
            </Pressable>
          </View>

          {/* Tap "Ask Akshu" Mic Pill (records real audio -> /transcribe -> /ask) */}
          <Pressable
            onPress={() => void handleAskAkshuPress()}
            disabled={transcribingMic}
            className="flex-row items-center gap-2"
            style={{
              marginTop: 4,
              paddingHorizontal: 24,
              paddingVertical: 12,
              borderRadius: 999,
              backgroundColor: recordingMic ? colors.terracotta : colors.ink,
            }}
          >
            <SparkleIcon size={15} color={colors.gold} />
            <Text style={{ fontFamily: sansFont, fontSize: 13.5, fontWeight: "700", color: colors.surface }}>
              {recordingMic
                ? "Stop & Send"
                : transcribingMic
                  ? "Transcribing…"
                  : "Ask Akshu"}
            </Text>
          </Pressable>
        </View>

        {/* Inline Ask Akshu Drawer + Grounded Voice Answer */}
        {askOpen && (
          <View
            style={{
              backgroundColor: cardBg,
              borderRadius: 18,
              borderWidth: 1.5,
              borderColor: colors.gold,
              padding: 16,
              gap: 12,
            }}
          >
            <View className="flex-row items-center justify-between gap-2">
              <View className="flex-row items-center gap-2">
                <Text style={{ fontFamily: sansFont, fontSize: 11, fontWeight: "800", color: colors.terracotta, letterSpacing: 0.9 }}>
                  ASK AKSHU · DOCUMENT-GROUNDED Q&A
                </Text>
                {(qaAnswer?.fallback_used || sttFallbackUsed) && <FallbackChip isNight={isNight} />}
              </View>
              <Pressable onPress={() => setAskOpen(false)}>
                <CloseIcon size={15} color={muted} />
              </Pressable>
            </View>

            {micStatusNote && (
              <Text style={{ fontFamily: sansFont, fontSize: 11.5, color: recordingMic ? colors.terracotta : muted }}>
                {micStatusNote}
              </Text>
            )}

            <View className="flex-row items-center gap-2">
              <TextInput
                value={question}
                onChangeText={setQuestion}
                placeholder={
                  recordingMic
                    ? "Listening to your voice…"
                    : "Ask anything about this book or paper…"
                }
                placeholderTextColor={muted}
                onSubmitEditing={() => void submitAskAkshu()}
                style={{
                  flex: 1,
                  backgroundColor: mutedBg,
                  borderRadius: 12,
                  paddingHorizontal: 12,
                  paddingVertical: 10,
                  color: ink,
                  fontFamily: sansFont,
                  fontSize: 13,
                }}
              />
              <Pressable
                onPress={() => void submitAskAkshu()}
                disabled={thinking || !question.trim()}
                style={{
                  backgroundColor: colors.teal,
                  paddingHorizontal: 16,
                  paddingVertical: 10,
                  borderRadius: 12,
                }}
              >
                <Text style={{ fontFamily: sansFont, fontSize: 12, fontWeight: "700", color: colors.surface }}>
                  {thinking ? "…" : "Ask"}
                </Text>
              </Pressable>
            </View>

            {qaAnswer && (
              <View style={{ backgroundColor: mutedBg, borderRadius: 12, padding: 12, gap: 8 }}>
                <Text
                  selectable
                  style={{
                    fontFamily: serifFont,
                    fontSize: 15,
                    lineHeight: Math.round(15 * lineHeights.indic),
                    color: ink,
                  }}
                >
                  {qaAnswer.answer_text}
                </Text>
                <View className="flex-row flex-wrap items-center gap-1.5">
                  {qaAnswer.cited_block_ids.map((bid) => (
                    <Pressable
                      key={bid}
                      onPress={() => {
                        setActiveBlockId(bid);
                        onCiteBlock?.(bid);
                      }}
                      style={{
                        paddingHorizontal: 9,
                        paddingVertical: 3,
                        borderRadius: 999,
                        backgroundColor: colors.teal,
                      }}
                    >
                      <Text style={{ fontFamily: sansFont, fontSize: 10, fontWeight: "700", color: colors.surface }}>
                        {qaAnswer.sources?.find(s => s.block_id === bid)?.page_number ? `Page ${qaAnswer.sources.find(s => s.block_id === bid)?.page_number}` : bid}
                      </Text>
                    </Pressable>
                  ))}
                  <Pressable
                    onPress={() => {
                      const citedBlock = blocks.find((b) => b.block_id === qaAnswer.cited_block_ids[0]) ?? qaAnswer.sources?.find(s => s.block_id === qaAnswer.cited_block_ids[0]);
                      saveToVault({
                        documentId,
                        documentTitle,
                        chapterIndex: sourceChapter(citedBlock?.block_id ?? "") ?? chapterIndex,
                        pageNumber: citedBlock?.page_number ?? 1,
                        blockId: qaAnswer.cited_block_ids[0] ?? activeEntry?.block_id ?? "ch01_p001",
                        kind: "qa",
                        sourceText: qaAnswer.question,
                        translatedText: qaAnswer.answer_text,
                        contextSentence: citedBlock?.text ?? qaAnswer.answer_text,
                        sourceLanguage: language,
                        targetLanguage: language,
                      });
                    }}
                    style={{
                      paddingHorizontal: 9,
                      paddingVertical: 3,
                      borderRadius: 999,
                      backgroundColor: colors.terracotta,
                    }}
                  >
                    <Text style={{ fontFamily: sansFont, fontSize: 10, fontWeight: "700", color: colors.surface }}>
                      Save to Vault
                    </Text>
                  </Pressable>
                  <Text style={{ fontFamily: sansFont, fontSize: 10, color: muted }}>
                    Resumes chapter when voice finishes
                  </Text>
                </View>
              </View>
            )}
          </View>
        )}

        {/* Synced Live Transcript (tap any sentence to seek immediately) */}
        <View onLayout={event=>transcriptTop.current=event.nativeEvent.layout.y} style={{ gap: 10 }}>
          <Text style={{ fontFamily: serifFont, fontSize: 20, fontWeight: "700",color:ink }}>
            {track?"Transcript":""}
          </Text>

          {track?.alignment.map((entry, idx) => {
            const active = idx === activeSentenceIdx;
            return (
              <Pressable
                key={`${entry.block_id}_${entry.sentence_index}_${idx}`}
                onLayout={(e) => {
                  sentenceOffsets.current[idx] = e.nativeEvent.layout.y;
                }}
                onPress={() => {
                  setActiveBlockId(entry.block_id);
                  audio.seekToMs(entry.start_ms);
                  if (!audio.isPlaying) audio.play();
                }}
                style={{
                  backgroundColor: active
                    ? isNight
                      ? "#2B271F"
                      : "#e5f2de"
                    : cardBg,
                  borderRadius: 12,
                  borderWidth: 1,
                  borderLeftWidth: active ? 4 : 1,
                  borderColor: active ? colors.forest : border,
                  paddingHorizontal: 14,
                  paddingVertical: 11,
                  gap: 4,
                }}
              >
                <View className="flex-row items-center justify-between">
                  <View className="flex-row items-center gap-2">
                    <Text
                      style={{
                        fontFamily: sansFont,
                        fontSize: 10,
                        fontWeight: "800",
                        color:
                          entry.speaker === "Explainer"
                            ? colors.terracotta
                            : colors.teal,
                        letterSpacing: 0.6,
                      }}
                    >
                      {entry.speaker.toUpperCase()}
                    </Text>
                    <Text style={{ fontFamily: sansFont, fontSize: 10, color: muted }}>
                      {paper ? `Page ${blocks.find(b=>b.block_id===entry.block_id)?.page_number ?? "–"}` : entry.block_id}
                    </Text>
                  </View>
                  <Text style={{ fontFamily: sansFont, fontSize: 10, color: muted }}>
                    {formatTimeMs(entry.start_ms)}
                  </Text>
                </View>

                <Text
                  style={{
                    fontFamily: serifFont,
                    fontSize: 16,
                    lineHeight: Math.round(16 * lineHeights.indic),
                    fontWeight: active ? "600" : "400",
                    color: ink,
                    opacity: active ? 1 : 0.8,
                  }}
                >
                  {entry.text}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Storybook Forest Audio Language Picker Modal (matches Audio language picker with Sanskrit highlight-9.png) */}
      <Modal
        visible={langPickerOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setLangPickerOpen(false)}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: "rgba(20,18,16,0.52)",
            justifyContent: isWide ? "center" : "flex-end",
            alignItems: "center",
            padding: isWide ? 24 : 0,
          }}
        >
          <View
            style={{
              width: "100%",
              maxWidth: 640,
              maxHeight: isWide ? "84%" : "86%",
              backgroundColor: isNight ? colors.nightSurface : colors.surface,
              borderRadius: isWide ? 22 : 0,
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              borderWidth: 1,
              borderColor: border,
              padding: 20,
              gap: 14,
            }}
          >
            <View className="flex-row items-center justify-between">
              <Spot name="headphones" width={44}/>
              <Text style={{ fontFamily: sansFont, fontSize: 22, fontWeight: "700", color: isNight ? colors.nightInk : colors.espresso }}>
                Audio language
              </Text>
              <Pressable
                onPress={() => setLangPickerOpen(false)}
                accessibilityRole="button"
                accessibilityLabel="Close audio language picker"
                style={{ padding: 6 }}
              >
                <CloseIcon size={18} color={ink} />
              </Pressable>
            </View>

            <View
              className="flex-row items-center gap-2"
              style={{
                backgroundColor: mutedBg,
                borderRadius: 999,
                borderWidth: 1,
                borderColor: border,
                paddingHorizontal: 14,
                paddingVertical: Platform.OS === "ios" ? 10 : 4,
              }}
            >
              <SearchIcon size={15} color={muted} />
              <TextInput
                value={langQuery}
                onChangeText={setLangQuery}
                placeholder="Search language…"
                placeholderTextColor={muted}
                style={{
                  flex: 1,
                  fontFamily: sansFont,
                  fontSize: 13.5,
                  color: ink,
                  paddingVertical: Platform.OS === "ios" ? 0 : 7,
                }}
              />
            </View>

            <ScrollView contentContainerStyle={{ gap: 12 }}>
              <Text style={{ fontFamily: sansFont, fontSize: 11.5, fontWeight: "700", color: muted, letterSpacing: 0.6 }}>
                Native voices ({NATIVE_TTS_LANGUAGES.length})
              </Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {NATIVE_TTS_LANGUAGES.filter((l) => {
                  const q = langQuery.trim().toLowerCase();
                  return !q || l.label.toLowerCase().includes(q) || l.code.includes(q) || l.nativeLabel.toLowerCase().includes(q);
                }).map((lang) => {
                  const active = pendingLang === lang.code;
                  const ttsCode = toTtsBcp47(lang.code);
                  return (
                    <Pressable
                      key={lang.code}
                      onPress={() => setPendingLang(lang.code)}
                      accessibilityRole="radio"
                      accessibilityLabel={`Select voice ${lang.label} (${ttsCode})`}
                      accessibilityState={{ selected: active }}
                      className="flex-row items-center justify-between gap-2"
                      style={{
                        width: isWide ? "48.6%" : "100%",
                        paddingHorizontal: 12,
                        paddingVertical: 10,
                        borderRadius: 12,
                        backgroundColor: active ? (isNight ? "#243927" : colors.sageWash) : cardBg,
                        borderWidth: active ? 1.8 : 1,
                        borderColor: active ? colors.forest : border,
                      }}
                    >
                      <View className="flex-row items-center gap-2.5" style={{ flex: 1, minWidth: 0 }}>
                        <View
                          style={{
                            width: 18,
                            height: 18,
                            borderRadius: 9,
                            borderWidth: 1.8,
                            borderColor: active ? colors.forest : muted,
                            backgroundColor: active ? colors.forest : "transparent",
                            alignItems: "center",
                            justifyContent: "center",
                          }}
                        >
                          {active && <Text style={{ color: "#FFFDF8", fontSize: 10, fontWeight: "800" }}>✓</Text>}
                        </View>
                        <Text numberOfLines={1} style={{ fontFamily: sansFont, fontSize: 13.5, fontWeight: active ? "700" : "600", color: ink }}>
                          {lang.label}
                        </Text>
                        <Text numberOfLines={1} style={{ fontFamily: sansFont, fontSize: 12.5, color: muted }}>
                          {lang.nativeLabel}
                        </Text>
                      </View>
                      <Text style={{ fontFamily: sansFont, fontSize: 10.5, fontWeight: "600", color: muted }}>
                        {ttsCode}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {/* Highlighted Sanskrit fallback card */}
              {(!langQuery.trim() || "sanskrit sa संस्कृतम्".includes(langQuery.trim().toLowerCase())) && (
                <Pressable
                  onPress={() => setPendingLang("sa")}
                  accessibilityRole="radio"
                  accessibilityLabel="Select voice Sanskrit (Uses the Devanagari Hindi voice)"
                  accessibilityState={{ selected: pendingLang === "sa" }}
                  className="flex-row items-center gap-3"
                  style={{
                    paddingHorizontal: 14,
                    paddingVertical: 12,
                    borderRadius: 14,
                    backgroundColor: isNight ? "#3A311A" : "#FDF2CE",
                    borderWidth: pendingLang === "sa" ? 2 : 1.3,
                    borderColor: colors.gold,
                  }}
                >
                  <View
                    style={{
                      width: 20,
                      height: 20,
                      borderRadius: 10,
                      borderWidth: 1.8,
                      borderColor: pendingLang === "sa" ? colors.forest : "#9C7B24",
                      backgroundColor: pendingLang === "sa" ? colors.forest : "transparent",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    {pendingLang === "sa" && <Text style={{ color: "#FFFDF8", fontSize: 11, fontWeight: "800" }}>✓</Text>}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontFamily: sansFont, fontSize: 14, fontWeight: "700", color: isNight ? colors.gold : colors.espresso }}>
                      Sanskrit · संस्कृतम्
                    </Text>
                    <Text style={{ fontFamily: sansFont, fontSize: 11.5, color: isNight ? "#E5C97B" : "#6B5723" }}>
                      Uses the Devanagari Hindi voice (hi-IN)
                    </Text>
                  </View>
                </Pressable>
              )}

              {/* Text-only disabled section (ur, as, and other non-TTS locales) */}
              <Text style={{ fontFamily: sansFont, fontSize: 11.5, fontWeight: "700", color: muted, letterSpacing: 0.6, marginTop: 4 }}>
                Text-only · Audio unavailable ({TEXT_ONLY_TTS_LANGUAGES.length})
              </Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {TEXT_ONLY_TTS_LANGUAGES.filter((l) => {
                  const q = langQuery.trim().toLowerCase();
                  return !q || l.label.toLowerCase().includes(q) || l.code.includes(q) || l.nativeLabel.toLowerCase().includes(q);
                }).map((lang) => (
                  <View
                    key={lang.code}
                    accessibilityRole="text"
                    accessibilityState={{ disabled: true }}
                    accessibilityLabel={`${lang.label} — Text only, audio unavailable`}
                    className="flex-row items-center justify-between gap-2"
                    style={{
                      width: isWide ? "48.6%" : "100%",
                      paddingHorizontal: 12,
                      paddingVertical: 10,
                      borderRadius: 12,
                      backgroundColor: mutedBg,
                      borderWidth: 1,
                      borderColor: border,
                      opacity: 0.62,
                    }}
                  >
                    <View className="flex-row items-center gap-2" style={{ flex: 1, minWidth: 0 }}>
                      <Text numberOfLines={1} style={{ fontFamily: sansFont, fontSize: 13, fontWeight: "600", color: muted }}>
                        {lang.label}
                      </Text>
                      <Text numberOfLines={1} style={{ fontFamily: sansFont, fontSize: 12, color: muted }}>
                        {lang.nativeLabel}
                      </Text>
                    </View>
                    <Text style={{ fontFamily: sansFont, fontSize: 10, fontWeight: "700", color: muted }}>
                      Text only
                    </Text>
                  </View>
                ))}
              </View>
            </ScrollView>

            <Pressable
              onPress={() => {
                if (pendingLang !== "en" && pendingLang !== "hi") setCodeMix(false);
                setLanguage(pendingLang);
                setLangPickerOpen(false);
              }}
              accessibilityRole="button"
              accessibilityLabel="Confirm audio language"
              style={{
                backgroundColor: colors.forest,
                paddingVertical: 13,
                borderRadius: 999,
                alignItems: "center",
              }}
            >
              <Text style={{ fontFamily: sansFont, fontSize: 14, fontWeight: "700", color: "#FFFDF8" }}>
                Confirm ({getTranslateLanguage(pendingLang).label})
              </Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </ScrollView>
    </View></View>
  );
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  onresult: ((ev: { results?: ArrayLike<ArrayLike<{ transcript?: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
}
