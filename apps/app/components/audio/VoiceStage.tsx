import { useCallback, useEffect, useRef, useState } from "react";
import { AkshuMascot } from "@akshara/akshu";
import {
  buildSampleChapterAudio,
  findActiveSentenceIndex,
  formatTimeMs,
  nextPlaybackSpeed,
  useAksharaAudio,
} from "@akshara/audio";
import type { AskAkshuResponse, AudioMode, ChapterAudioResponse, ContentBlock } from "@akshara/schema";
import { colors, fontFamilies, lineHeights } from "@akshara/tokens";
import Slider from "@react-native-community/slider";
import {
  ActivityIndicator,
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
import { CloseIcon, PauseIcon, PlayIcon, SparkleIcon } from "@/components/Icons";
import {
  absoluteApiUrl,
  askAkshuQuestion,
  generateChapterAudio,
  isSampleDocument,
} from "@/lib/api";
import { useAksharaStore } from "@/lib/store";

interface VoiceStageProps {
  documentId: string;
  documentTitle: string;
  chapterIndex?: number;
  blocks: ContentBlock[];
  onCiteBlock?: (blockId: string) => void;
}

const OUTPUT_LANGS = [
  { code: "en", label: "EN" },
  { code: "hi", label: "HI" },
  { code: "sa", label: "SA" },
  { code: "ta", label: "TA" },
  { code: "bn", label: "BN" },
  { code: "te", label: "TE" },
] as const;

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
  documentId,
  documentTitle,
  chapterIndex = 0,
  blocks,
  onCiteBlock,
}: VoiceStageProps) {
  const { width } = useWindowDimensions();
  const isWide = width >= 768;

  const activeBlockId = useAksharaStore((s) => s.activeBlockId);
  const setActiveBlockId = useAksharaStore((s) => s.setActiveBlockId);
  const saveToVault = useAksharaStore((s) => s.saveToVault);
  const typography = useAksharaStore((s) => s.typography);
  const setMiniPlayer = useAksharaStore((s) => s.setMiniPlayer);

  const [mode, setMode] = useState<AudioMode>("verbatim");
  const [language, setLanguage] = useState<string>("en");
  const [codeMix, setCodeMix] = useState<boolean>(false);
  const [track, setTrack] = useState<ChapterAudioResponse | null>(null);
  const [loadingTrack, setLoadingTrack] = useState(false);

  // Ask Akshu interactive state
  const [askOpen, setAskOpen] = useState(false);
  const [question, setQuestion] = useState("");
  const [thinking, setThinking] = useState(false);
  const [listeningMic, setListeningMic] = useState(false);
  const [qaAnswer, setQaAnswer] = useState<AskAkshuResponse | null>(null);
  const wasPlayingBeforeAsk = useRef(false);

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

  const loadChapterTrack = useCallback(
    async (nextMode: AudioMode, nextLang: string, nextMix: boolean) => {
      if (blocks.length === 0) return;
      setLoadingTrack(true);
      try {
        let result: ChapterAudioResponse;
        if (isSampleDocument(documentId)) {
          result = buildSampleChapterAudio({
            documentId,
            documentTitle,
            chapterIndex,
            blocks,
            mode: nextMode,
            language: nextLang,
            codeMix: nextMix,
          });
        } else {
          try {
            result = await generateChapterAudio({
              documentId,
              chapterIndex,
              mode: nextMode,
              language: nextLang,
              codeMix: nextMix,
            });
          } catch {
            result = buildSampleChapterAudio({
              documentId,
              documentTitle,
              chapterIndex,
              blocks,
              mode: nextMode,
              language: nextLang,
              codeMix: nextMix,
            });
          }
        }
        setTrack(result);
        const resolvedUrl = result.audio_url.startsWith("sample://")
          ? result.audio_url
          : absoluteApiUrl(result.audio_url);
        audio.loadTrack(
          {
            url: resolvedUrl,
            title: `${documentTitle} (${nextMode === "podcast" ? "Podcast" : "Verbatim"})`,
            artist: "Akshara",
            durationMs: result.duration_ms,
          },
          false,
        );
      } finally {
        setLoadingTrack(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [blocks, chapterIndex, documentId, documentTitle],
  );

  useEffect(() => {
    void loadChapterTrack(mode, language, codeMix);
  }, [codeMix, language, loadChapterTrack, mode]);

  const activeSentenceIdx = track
    ? findActiveSentenceIndex(track.alignment, audio.positionMs)
    : -1;
  const activeEntry = track && activeSentenceIdx >= 0 ? track.alignment[activeSentenceIdx] : null;

  // Sync shared activeBlockId + scroll transcript when sentence changes
  useEffect(() => {
    if (!activeEntry) return;
    if (audio.isPlaying && activeEntry.block_id !== activeBlockId) {
      setActiveBlockId(activeEntry.block_id);
    }
    const y = sentenceOffsets.current[activeSentenceIdx];
    if (typeof y === "number" && audio.isPlaying) {
      scrollRef.current?.scrollTo({ y: Math.max(0, y - 40), animated: true });
    }
  }, [activeBlockId, activeEntry, activeSentenceIdx, audio.isPlaying, setActiveBlockId]);

  // Publish live state to persistent Mini-Player
  useEffect(() => {
    if (!track) return;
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

  const startAskAkshu = () => {
    wasPlayingBeforeAsk.current = audio.isPlaying;
    audio.pause();
    setAskOpen(true);
    setQaAnswer(null);

    // Optional Web Speech API microphone capture when supported
    if (Platform.OS === "web" && typeof window !== "undefined") {
      const Rec =
        (window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike }).SpeechRecognition ||
        (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognitionLike }).webkitSpeechRecognition;
      if (Rec) {
        try {
          const rec = new Rec();
          rec.lang = language === "hi" ? "hi-IN" : "en-IN";
          rec.interimResults = false;
          setListeningMic(true);
          rec.onresult = (ev) => {
            const transcript = ev.results?.[0]?.[0]?.transcript;
            if (transcript) setQuestion(transcript);
          };
          rec.onerror = () => setListeningMic(false);
          rec.onend = () => setListeningMic(false);
          rec.start();
        } catch {
          setListeningMic(false);
        }
      }
    }
  };

  const submitAskAkshu = async () => {
    const trimmed = question.trim();
    if (!trimmed) return;
    setThinking(true);
    setQaAnswer(null);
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
      const replyUrl = res.audio_url.startsWith("sample://")
        ? res.audio_url
        : absoluteApiUrl(res.audio_url);
      // Play grounded voice reply in speaking state, then smoothly resume chapter playback!
      audio.playOverlayClip(replyUrl, res.duration_ms, () => {
        if (wasPlayingBeforeAsk.current) {
          audio.play();
        }
      });
    } catch {
      setThinking(false);
    }
  };

  const mascotState = thinking
    ? "thinking"
    : audio.isPlaying || audio.isOverlayActive
      ? "speaking"
      : "idle";

  const effectiveAmplitude =
    audio.isPlaying || audio.isOverlayActive ? Math.max(0.18, audio.amplitude) : 0.08;

  return (
    <ScrollView
      ref={scrollRef}
      style={{ flex: 1, backgroundColor: pageBg }}
      contentContainerStyle={{
        paddingHorizontal: isWide ? 32 : 18,
        paddingTop: 18,
        paddingBottom: 120,
        alignItems: "center",
      }}
    >
      <View style={{ width: "100%", maxWidth: 720, gap: 18 }}>
        {/* Mode Toggle (Verbatim vs Paper Podcast) + Language Picker + Code-Mix */}
        <View
          style={{
            backgroundColor: cardBg,
            borderRadius: 18,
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
                  { id: "podcast", label: "Paper Podcast" },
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
              <Text style={{ fontFamily: sansFont, fontSize: 11, fontWeight: "700", color: muted }}>
                Code-Mix
              </Text>
              <Switch
                value={codeMix}
                onValueChange={setCodeMix}
                trackColor={{ false: "#C8C0B2", true: colors.terracotta }}
                thumbColor={colors.surface}
              />
            </View>
          </View>

          <View className="flex-row flex-wrap items-center gap-1.5">
            {OUTPUT_LANGS.map((l) => {
              const active = language === l.code;
              return (
                <Pressable
                  key={l.code}
                  onPress={() => setLanguage(l.code)}
                  style={{
                    paddingHorizontal: 10,
                    paddingVertical: 4,
                    borderRadius: 999,
                    backgroundColor: active ? colors.ink : mutedBg,
                  }}
                >
                  <Text
                    style={{
                      fontFamily: sansFont,
                      fontSize: 11,
                      fontWeight: "700",
                      color: active ? colors.surface : muted,
                    }}
                  >
                    {l.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Centerpiece: 180px Akshu Voice Stage */}
        <View
          style={{
            backgroundColor: cardBg,
            borderRadius: 24,
            borderWidth: 1.5,
            borderColor: isNight ? "#3A3832" : colors.ink,
            paddingVertical: 26,
            paddingHorizontal: 20,
            alignItems: "center",
            gap: 14,
          }}
        >
          <View style={{ height: 190, alignItems: "center", justifyContent: "center" }}>
            <AkshuMascot
              state={mascotState}
              size={180}
              animated
              speakingLevel={effectiveAmplitude}
            />
          </View>

          <View style={{ alignItems: "center", gap: 4 }}>
            <Text style={{ fontFamily: sansFont, fontSize: 10, fontWeight: "800", letterSpacing: 1.1, color: colors.terracotta }}>
              {thinking
                ? "THINKING IN DOCUMENT…"
                : audio.isOverlayActive
                  ? "AKSHU · GROUNDED ANSWER"
                  : mode === "podcast"
                    ? `${activeEntry?.speaker?.toUpperCase() ?? "HOST"} · PAPER PODCAST`
                    : "VERBATIM NARRATION"}
            </Text>
            <Text
              numberOfLines={1}
              style={{ fontFamily: serifFont, fontSize: 20, fontWeight: "700", color: ink }}
            >
              {documentTitle}
            </Text>
          </View>

          {/* Scrubber */}
          <View style={{ width: "100%", gap: 2, overflow: "hidden" }}>
            <Slider
              minimumValue={0}
              maximumValue={Math.max(1000, audio.durationMs || track?.duration_ms || 1000)}
              value={Math.min(audio.positionMs, Math.max(1000, audio.durationMs || 1000))}
              onSlidingComplete={(val) => audio.seekToMs(val)}
              minimumTrackTintColor={colors.terracotta}
              maximumTrackTintColor={isNight ? "#4A473E" : "#D6CCBA"}
              thumbTintColor={colors.teal}
              style={{ width: "100%", minWidth: 0, alignSelf: "stretch", height: 32 }}
            />
            <View className="flex-row items-center justify-between">
              <Text style={{ fontFamily: sansFont, fontSize: 11, color: muted }}>
                {formatTimeMs(audio.positionMs)}
              </Text>
              <Text style={{ fontFamily: sansFont, fontSize: 11, color: muted }}>
                {formatTimeMs(audio.durationMs || track?.duration_ms || 0)}
              </Text>
            </View>
          </View>

          {/* Transport Controls */}
          <View className="flex-row items-center justify-center gap-3">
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
              disabled={loadingTrack}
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

          {/* Hold/Tap "Ask Akshu" Pill */}
          <Pressable
            onPress={startAskAkshu}
            onLongPress={startAskAkshu}
            className="flex-row items-center gap-2"
            style={{
              marginTop: 4,
              paddingHorizontal: 22,
              paddingVertical: 11,
              borderRadius: 999,
              backgroundColor: colors.gold,
              borderWidth: 1.5,
              borderColor: colors.ink,
            }}
          >
            <SparkleIcon size={15} color={colors.ink} />
            <Text style={{ fontFamily: sansFont, fontSize: 13, fontWeight: "800", color: colors.ink }}>
              {listeningMic ? "Listening…" : "Ask Akshu"}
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
            <View className="flex-row items-center justify-between">
              <Text style={{ fontFamily: sansFont, fontSize: 11, fontWeight: "800", color: colors.terracotta, letterSpacing: 0.9 }}>
                ASK AKSHU · DOCUMENT-GROUNDED Q&A
              </Text>
              <Pressable onPress={() => setAskOpen(false)}>
                <CloseIcon size={15} color={muted} />
              </Pressable>
            </View>

            <View className="flex-row items-center gap-2">
              <TextInput
                value={question}
                onChangeText={setQuestion}
                placeholder={
                  listeningMic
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
                        Cite: {bid}
                      </Text>
                    </Pressable>
                  ))}
                  <Pressable
                    onPress={() => {
                      const citedBlock = blocks.find((b) => b.block_id === qaAnswer.cited_block_ids[0]);
                      saveToVault({
                        documentId,
                        documentTitle,
                        chapterIndex: citedBlock?.chapter_index ?? chapterIndex,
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
        <View style={{ gap: 10 }}>
          <Text style={{ fontFamily: sansFont, fontSize: 11, fontWeight: "700", letterSpacing: 1, color: muted }}>
            SYNCED TRANSCRIPT · TAP ANY SENTENCE TO SEEK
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
                      : "#F3EDE2"
                    : cardBg,
                  borderRadius: 12,
                  borderWidth: 1,
                  borderLeftWidth: active ? 4 : 1,
                  borderColor: active ? colors.gold : border,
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
                      {entry.block_id}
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
    </ScrollView>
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
