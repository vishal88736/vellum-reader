import { useEffect, useRef, useState } from "react";
import type { ContentBlock } from "@akshara/schema";
import { colors, fontFamilies } from "@akshara/tokens";
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
} from "react-native";
import { FallbackChip } from "@/components/FallbackChip";
import { ExpandIcon, EyeIcon, GlobeIcon, SparkleIcon } from "@/components/Icons";
import { EditorialCoverArt } from "@/components/EditorialArt";
import { MilestoneSheet, type MilestoneData } from "@/components/MilestoneSheet";
import { computeMemoryRestoredPercent } from "@akshara/schema";
import { DecodeFormulaSheet } from "@/components/reader/DecodeFormulaSheet";
import {
  FigurePreviewArt,
  MediaLightboxModal,
  MediaTableGrid,
} from "@/components/reader/MediaLightboxModal";
import { OriginalPagePeek } from "@/components/reader/OriginalPagePeek";
import { TranslatePopover, type SelectionTarget } from "@/components/reader/TranslatePopover";
import { LINE_HEIGHT_MULTIPLIERS, useAksharaStore } from "@/lib/store";

interface ReflowViewProps {
  documentId: string;
  documentTitle: string;
  totalChapters?: number;
  sourceLanguage: string;
  author?: string;
  blocks: ContentBlock[];
  onChromeVisibilityChange?: (visible: boolean) => void;
  peekOpen: boolean;
  onPeekOpenChange: (open: boolean) => void;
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
  totalChapters = 1,
  author,
  blocks,
  onChromeVisibilityChange,
  peekOpen,
  onPeekOpenChange,
}: ReflowViewProps) {
  const { width } = useWindowDimensions();
  const isWide = width >= 768;

  const typography = useAksharaStore((s) => s.typography);
  const activeBlockId = useAksharaStore((s) => s.activeBlockId);
  const setActiveBlockId = useAksharaStore((s) => s.setActiveBlockId);
  const updateProgress = useAksharaStore((s) => s.updateProgress);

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
  const [drawerTab, setDrawerTab] = useState<"peek" | "translate">("peek");
  const [milestone, setMilestone] = useState<MilestoneData | null>(null);
  const incrementStreak = useAksharaStore((s) => s.incrementStreak);

  const scrollRef = useRef<ScrollViewInstance>(null);
  const blockOffsets = useRef<Record<string, number>>({});
  const lastScrollY = useRef(0);

  const isNight = typography.theme === "night";
  const pageBg =
    typography.theme === "night"
      ? colors.nightBg
      : typography.theme === "light"
        ? colors.surface
        : colors.parchment;
  const surfaceBg = isNight ? colors.nightSurface : colors.surface;
  const cardBg = isNight ? "#262420" : colors.cardBg;
  const ink = isNight ? colors.nightInk : colors.ink;
  const muted = isNight ? "#A8A295" : colors.mutedInk;
  const border = isNight ? "#33312C" : "#DFD6C5";

  const bodyFont = resolveFontFamily(typography.fontFamily);
  const lineMult = LINE_HEIGHT_MULTIPLIERS[typography.lineHeightMode];

  // Auto-select first block if none active
  useEffect(() => {
    if (!activeBlockId && blocks[0]) {
      setActiveBlockId(blocks[0].block_id);
    }
  }, [activeBlockId, blocks, setActiveBlockId]);

  // Scroll to active block when entering Read mode or switching blocks from Peek / Vault
  useEffect(() => {
    if (!activeBlockId) return;
    const y = blockOffsets.current[activeBlockId];
    if (typeof y === "number" && scrollRef.current) {
      scrollRef.current.scrollTo({ y: Math.max(0, y - 36), animated: true });
    }
  }, [activeBlockId]);

  const activeBlock = blocks.find((b) => b.block_id === activeBlockId) ?? blocks[0] ?? null;
  const drawerVisible = isWide && (peekOpen || translateTarget !== null);

  const handleSelectBlock = (blk: ContentBlock, idx: number) => {
    setActiveBlockId(blk.block_id);
    updateProgress(documentId, {
      blockId: blk.block_id,
      chapterIndex: blk.chapter_index,
      pageNumber: blk.page_number,
      ratio: blocks.length > 0 ? Math.min(1, (blk.chapter_index + (idx + 1) / blocks.length) / Math.max(1, totalChapters)) : 0,
    });
  };

  const handleScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (isWide || !onChromeVisibilityChange) return;
    const y = e.nativeEvent.contentOffset.y;
    const delta = y - lastScrollY.current;
    if (y < 24) {
      onChromeVisibilityChange(true);
    } else if (delta > 14) {
      onChromeVisibilityChange(false);
    } else if (delta < -14) {
      onChromeVisibilityChange(true);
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
    setActiveBlockId(blk.block_id);
    setTranslateTarget({
      blockId: blk.block_id,
      selection: payload,
      contextSentence: blk.text,
      chapterIndex: blk.chapter_index,
      pageNumber: blk.page_number,
      sourceLanguage,
      truncatedNote,
    });
    setDrawerTab("translate");
  };

  const openPeek = (blk: ContentBlock) => {
    setActiveBlockId(blk.block_id);
    setDrawerTab("peek");
    onPeekOpenChange(true);
  };

  const renderTappableText = (blk: ContentBlock, textStyle: object) => {
    const words = blk.text.split(/(\s+)/);
    return (
      <Text style={textStyle}>
        {words.map((token, i) => {
          if (/^\s+$/.test(token) || token.length === 0) return token;
          return (
            <Text
              key={`${blk.block_id}_w${i}`}
              onPress={() => openTranslate(blk, token)}
              suppressHighlighting={false}
            >
              {token}
            </Text>
          );
        })}
      </Text>
    );
  };

  return (
    <View style={{ flex: 1, flexDirection: "row", backgroundColor: pageBg }}>
      <ScrollView
        ref={scrollRef}
        onScroll={handleScroll}
        scrollEventThrottle={32}
        style={{ flex: 1 }}
        contentContainerStyle={{
          paddingHorizontal: isWide ? 44 : 22,
          paddingTop: 12,
          paddingBottom: 128,
          alignItems: "center",
        }}
      >
        <View style={{ width: "100%", maxWidth: isWide ? 660 : "100%", gap: 20 }}>
          {/* Editorial Hero Artwork + Centered Title Header matching uploaded screenshots */}
          <View style={{ alignItems: "center", gap: 14, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: border }}>
            <EditorialCoverArt
              variant={sourceLanguage === "sa" || sourceLanguage === "hi" ? "sunrise_book" : "cells"}
              width="100%"
              height={isWide ? 210 : 176}
              borderRadius={20}
            />
            <View style={{ alignItems: "center", gap: 6, paddingHorizontal: 8 }}>
              <Text
                style={{
                  fontFamily: sansFont,
                  fontSize: 11.5,
                  fontWeight: "600",
                  color: muted,
                  letterSpacing: 0.8,
                  textTransform: "uppercase",
                }}
              >
                {sourceLanguage === "sa" ? "Sanskrit Digest" : "Akshara Editorial"}
              </Text>
              <Text
                style={{
                  fontFamily: bodyFont,
                  fontSize: Math.round(typography.fontSize * (isWide ? 1.7 : 1.5)),
                  lineHeight: Math.round(typography.fontSize * (isWide ? 1.7 : 1.5) * 1.24),
                  fontWeight: "600",
                  color: ink,
                  textAlign: "center",
                  letterSpacing: -0.5,
                }}
              >
                {documentTitle}
              </Text>
              {author ? (
                <Text
                  style={{
                    fontFamily: bodyFont,
                    fontSize: 14,
                    color: muted,
                    textAlign: "center",
                    marginTop: 2,
                  }}
                >
                  {author}
                </Text>
              ) : null}
              {fallbackUsed && (
                <View style={{ marginTop: 4 }}>
                  <FallbackChip isNight={isNight} />
                </View>
              )}
            </View>
          </View>
          {blocks.map((blk, idx) => {
            const isActive = activeBlock?.block_id === blk.block_id;
            const dimmed = typography.focusBeam && !isActive;
            const prevText = blocks[idx - 1]?.text ?? "";
            const nextText = blocks[idx + 1]?.text ?? "";

            return (
              <View
                key={blk.block_id}
                onLayout={(e) => {
                  blockOffsets.current[blk.block_id] = e.nativeEvent.layout.y;
                }}
                style={{
                  opacity: dimmed ? 0.28 : 1,
                  paddingLeft: isActive && typography.focusBeam ? 12 : 0,
                  borderLeftWidth: isActive && typography.focusBeam ? 3 : 0,
                  borderLeftColor: colors.gold,
                  gap: 8,
                }}
              >
                {blk.type === "heading" && (
                  <Pressable onPress={() => handleSelectBlock(blk, idx)}>
                    <Text
                      style={{
                        fontFamily: bodyFont,
                        fontSize: Math.round(typography.fontSize * 1.45),
                        lineHeight: Math.round(typography.fontSize * 1.45 * 1.32),
                        fontWeight: "700",
                        color: ink,
                      }}
                    >
                      {blk.text}
                    </Text>
                  </Pressable>
                )}

                {blk.type === "paragraph" && (
                  <Pressable onPress={() => handleSelectBlock(blk, idx)}>
                    {renderTappableText(blk, {
                      fontFamily: bodyFont,
                      fontSize: typography.fontSize,
                      lineHeight: Math.round(typography.fontSize * lineMult),
                      color: ink,
                    })}
                  </Pressable>
                )}

                {blk.type === "quote" && (
                  <Pressable
                    onPress={() => handleSelectBlock(blk, idx)}
                    style={{
                      borderLeftWidth: 3.5,
                      borderLeftColor: colors.terracotta,
                      paddingLeft: 16,
                      paddingVertical: 6,
                    }}
                  >
                    {renderTappableText(blk, {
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
                    onPress={() => handleSelectBlock(blk, idx)}
                    style={{
                      borderTopWidth: 1,
                      borderTopColor: border,
                      paddingTop: 10,
                    }}
                  >
                    {renderTappableText(blk, {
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
                      handleSelectBlock(blk, idx);
                      setFormulaTarget({
                        blockId: blk.block_id,
                        equation: blk.text,
                        context: `${prevText} ${nextText}`,
                      });
                    }}
                    style={{
                      backgroundColor: cardBg,
                      borderRadius: 16,
                      borderWidth: 1,
                      borderColor: isActive ? colors.gold : border,
                      padding: 20,
                      alignItems: "center",
                      gap: 10,
                    }}
                  >
                    <Text
                      style={{
                        fontFamily: monoFont,
                        fontSize: Math.max(16, typography.fontSize + 1),
                        fontWeight: "700",
                        color: ink,
                      }}
                    >
                      {blk.text}
                    </Text>
                    <View
                      className="flex-row items-center gap-1.5"
                      style={{
                        paddingHorizontal: 10,
                        paddingVertical: 4,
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
                        Tap to Decode Formula
                      </Text>
                    </View>
                  </Pressable>
                )}

                {blk.type === "table" && (
                  <Pressable
                    onPress={() => {
                      handleSelectBlock(blk, idx);
                      setLightboxBlock(blk);
                    }}
                    style={{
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
                        <ExpandIcon size={13} color={colors.teal} />
                        <Text style={{ fontFamily: sansFont, fontSize: 11, fontWeight: "700", color: colors.teal }}>
                          Expand
                        </Text>
                      </View>
                    </View>
                    <MediaTableGrid markdown={blk.text} isNight={isNight} compact />
                  </Pressable>
                )}

                {blk.type === "figure" && (
                  <Pressable
                    onPress={() => {
                      handleSelectBlock(blk, idx);
                      setLightboxBlock(blk);
                    }}
                    style={{
                      backgroundColor: surfaceBg,
                      borderRadius: 16,
                      borderWidth: 1,
                      borderColor: isActive ? colors.gold : border,
                      padding: 14,
                      gap: 8,
                    }}
                  >
                    <FigurePreviewArt block={blk} height={150} />
                    <View className="flex-row items-center justify-between gap-2">
                      <Text style={{ flex: 1, fontFamily: sansFont, fontSize: 12, color: muted }}>
                        {blk.text}
                      </Text>
                      <ExpandIcon size={14} color={colors.teal} />
                    </View>
                  </Pressable>
                )}

                {/* Compact active block action bar (tucked off headings for calm opening hierarchy) */}
                {isActive && blk.type !== "heading" && (
                  <View className="flex-row flex-wrap items-center gap-2" style={{ marginTop: 2 }}>
                    <Pressable
                      onPress={() => openPeek(blk)}
                      className="flex-row items-center gap-1.5"
                      style={{
                        paddingHorizontal: 10,
                        paddingVertical: 5,
                        borderRadius: 999,
                        backgroundColor: cardBg,
                        borderWidth: 1,
                        borderColor: border,
                      }}
                    >
                      <EyeIcon size={13} color={colors.teal} />
                      <Text style={{ fontFamily: sansFont, fontSize: 11, fontWeight: "700", color: colors.teal }}>
                        Peek Original Page
                      </Text>
                    </Pressable>

                    {blk.type !== "figure" && blk.type !== "table" && (
                      <Pressable
                        onPress={() => openTranslate(blk, blk.text)}
                        className="flex-row items-center gap-1.5"
                        style={{
                          paddingHorizontal: 10,
                          paddingVertical: 5,
                          borderRadius: 999,
                          backgroundColor: cardBg,
                          borderWidth: 1,
                          borderColor: border,
                        }}
                      >
                        <GlobeIcon size={13} color={colors.terracotta} />
                        <Text style={{ fontFamily: sansFont, fontSize: 11, fontWeight: "700", color: colors.terracotta }}>
                          Translate Block
                        </Text>
                      </Pressable>
                    )}

                    <Text style={{ fontFamily: sansFont, fontSize: 10, color: muted }}>
                      {blk.block_id} · p.{blk.page_number}
                    </Text>
                  </View>
                )}

                {/* Inline translation popover on mobile */}
                {!isWide && translateTarget?.blockId === blk.block_id && (
                  <View style={{ marginTop: 6 }}>
                    <TranslatePopover
                      documentId={documentId}
                      documentTitle={documentTitle}
                      target={translateTarget}
                      isNight={isNight}
                      onFallbackChange={setTranslateFallback}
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
      {drawerVisible && (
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

      {/* Zoomable Full-Screen Table / Figure Lightbox */}
      <MediaLightboxModal block={lightboxBlock} onClose={() => setLightboxBlock(null)} />

      {/* Celebrating Akshu Chapter Milestone Sheet */}
      <MilestoneSheet milestone={milestone} onClose={() => setMilestone(null)} />
    </View>
  );
}
