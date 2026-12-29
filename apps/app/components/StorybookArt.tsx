import { Art, storyArt } from "./Forest";
import { stories } from "@/lib/stories";
import type { DocumentSummary } from "@akshara/schema";
import { colors, fontFamilies, lineHeights } from "@akshara/tokens";
import { Image, Platform, Pressable, Text, View, type ImageSourcePropType } from "react-native";
import Svg, { Path } from "react-native-svg";
import { BookmarkIcon } from "@/components/Icons";

export const STORYBOOK_ASSETS = {
  heroMeadow: require("../assets/ui/hero_meadow.jpg") as ImageSourcePropType,
  libraryFoxBanner: require("../assets/ui/library_fox_banner.jpg") as ImageSourcePropType,
  akshuBear: require("../assets/ui/akshu_bear.jpg") as ImageSourcePropType,
  hostFox: require("../assets/ui/host_fox.jpg") as ImageSourcePropType,
  hostBear: require("../assets/ui/host_bear.jpg") as ImageSourcePropType,
  logoBook: require("../assets/ui/logo_book.jpg") as ImageSourcePropType,
  coverGarden: require("../assets/ui/cover_garden.jpg") as ImageSourcePropType,
  coverMidnightResearch: require("../assets/ui/cover_midnight_research.jpg") as ImageSourcePropType,
  coverClassical: require("../assets/ui/cover_classical.jpg") as ImageSourcePropType,
  emptyLibrary: require("../assets/ui/empty_library.jpg") as ImageSourcePropType,
  chapterVignette: require("../assets/ui/chapter_vignette.jpg") as ImageSourcePropType,
} as const;

export const serifFont = Platform.select({
  ios: fontFamilies.serif.native,
  android: fontFamilies.serif.android,
  default: fontFamilies.serif.web,
});

export const sansFont = Platform.select({
  ios: fontFamilies.sans.native,
  android: fontFamilies.sans.android,
  default: fontFamilies.sans.web,
});

export const scriptFont = Platform.select({
  ios: "Snell Roundhand",
  android: "cursive",
  default: '"Dancing Script", "Snell Roundhand", Georgia, cursive',
});

/** Blend cream-backed watercolor illustrations seamlessly into `#FAF6EE` / `#FFFDF8` paper on web. */
export const paperBlendStyle = Platform.OS === "web" ? ({ mixBlendMode: "multiply" } as Record<string, unknown>) : {};

const INDIC_CLASSICAL_LANGS = new Set([
  "sa",
  "hi",
  "mr",
  "ne",
  "mai",
  "kok",
  "doi",
  "brx",
  "bn",
  "as",
  "or",
  "od",
  "ta",
  "te",
  "kn",
  "ml",
  "gu",
  "pa",
  "ur",
  "ks",
  "sd",
  "mni",
  "sat",
]);

export type DynamicCoverTheme = "research" | "classical" | "garden";

export function resolveBookCoverTheme(
  doc: Pick<DocumentSummary, "id" | "source_type" | "detected_language" | "title">,
): DynamicCoverTheme {
  const lang = (doc.detected_language || "").toLowerCase().split("-")[0] ?? "";
  if (lang === "sa" || (INDIC_CLASSICAL_LANGS.has(lang) && doc.source_type !== "pdf")) {
    return "classical";
  }
  if (
    doc.source_type === "pdf" ||
    /\b(attention|transformer|neural|model|paper|learning|algorithm|equation|study|memory|research)\b/i.test(doc.title)
  ) {
    return "research";
  }
  if (INDIC_CLASSICAL_LANGS.has(lang)) {
    return "classical";
  }
  return "garden";
}

export function BotanicalSprig({
  size = 18,
  color = colors.forest,
  flip = false,
}: {
  size?: number;
  color?: string;
  flip?: boolean;
}) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      style={flip ? { transform: [{ scaleX: -1 }] } : undefined}
    >
      <Path d="M4 20c3-7 8-12 16-15" stroke={color} strokeWidth={1.6} strokeLinecap="round" />
      <Path d="M9.5 13.5C7 10 8.5 6.5 12 6c.4 3.4-0.6 6.2-2.5 7.5Z" fill="#A4C488" stroke={color} strokeWidth={1.2} />
      <Path d="M12.5 11.5c3.5.5 6 3 6.5 6-3.2.8-5.7-.4-6.5-6Z" fill="#82AF6B" stroke={color} strokeWidth={1.2} />
      <Path d="M15.5 7.2c-.8-2.2.8-4 2.8-4.2.5 2-.8 3.8-2.8 4.2Z" fill="#B8D49B" stroke={color} strokeWidth={1.1} />
    </Svg>
  );
}

export function AksharaBrand({ size = "md", light = false }: { size?: "sm" | "md" | "hero"; light?: boolean }) {
  const iconSize = size === "hero" ? 0 : size === "sm" ? 28 : 34;
  const fontSize = size === "hero" ? 72 : size === "sm" ? 24 : 28;
  const textColor = light ? "#FFFDF8" : colors.espresso;

  return (
    <View className="flex-row items-center gap-2" style={{ alignSelf: size === "hero" ? "center" : "flex-start" }}>
      {iconSize > 0 && (
        <Image
          source={STORYBOOK_ASSETS.logoBook}
          style={[
            { width: iconSize, height: iconSize, borderRadius: 6 },
            light ? { backgroundColor: "#FFFDF8", padding: 2 } : (paperBlendStyle as object),
          ]}
          resizeMode="contain"
        />
      )}
      <View className="flex-row items-start">
        <Text
          className="akshara-script"
          style={{
            fontFamily: scriptFont,
            fontSize,
            lineHeight: Math.round(fontSize * 1.12),
            fontWeight: "700",
            color: textColor,
            letterSpacing: size === "hero" ? -1 : -0.3,
          }}
        >
          Akshara
        </Text>
        <View style={{ marginLeft: size === "hero" ? -10 : -2, marginTop: size === "hero" ? 4 : -1 }}>
          <BotanicalSprig size={size === "hero" ? 30 : 14} color={light ? "#CFE3C4" : colors.forest} />
        </View>
      </View>
    </View>
  );
}

/** Dynamic hardcover book cover driven purely by each document's title, language, and source type. */
export function DynamicBookCover({
  doc,
  width = 140,
  height = 186,
  showBookmark = false,
  isBookmarked = false,
  onBookmarkPress,
}: {
  doc: Pick<DocumentSummary, "id" | "title" | "author" | "source_type" | "detected_language">;
  width?: number;
  height?: number;
  showBookmark?: boolean;
  isBookmarked?: boolean;
  onBookmarkPress?: () => void;
}) {
  const illustration = storyArt[stories.findIndex((story) => story.id === doc.id)];
  const theme = resolveBookCoverTheme(doc);
  const src =
    theme === "research"
      ? STORYBOOK_ASSETS.coverMidnightResearch
      : theme === "classical"
        ? STORYBOOK_ASSETS.coverClassical
        : STORYBOOK_ASSETS.coverGarden;

  const isDark = theme === "research";
  const sampleArt =
    doc.id === "sample_attention"
      ? ([97, 636, 198, 111] as const)
      : doc.id === "sample_akshara_sanskrit"
        ? ([361, 618, 194, 128] as const)
        : undefined;
  const mini = width < 64;
  const titleFontSize =
    illustration || sampleArt
      ? Math.min(21, width * (illustration ? 0.119 : 0.096))
      : mini
        ? 7
        : width >= 150
          ? doc.title.length > 36
            ? 14
            : 16.5
          : doc.title.length > 32
            ? 11.5
            : 13.5;

  return (
    <View
      style={{
        width,
        height,
        borderRadius: mini ? 6 : 12,
        overflow: "hidden",
        backgroundColor: isDark ? "#1C2942" : sampleArt ? "#ffd77c" : "#fff0ce",
        borderWidth: 1,
        borderColor: isDark ? "rgba(232,182,85,0.4)" : "#D2C4A8",
        position: "relative",
        ...(Platform.OS === "web" && !mini
          ? ({ boxShadow: "0 10px 22px rgba(59,36,20,0.16), inset 5px 0 10px rgba(0,0,0,0.14)" } as Record<
              string,
              unknown
            >)
          : {}),
      }}
    >
      {sampleArt ? (
        <View style={{ position: "absolute", bottom: 0 }}>
          <Art sheet="shelf" rect={sampleArt} width={width} height={height * (isDark ? 0.48 : 0.53)} />
        </View>
      ) : illustration ? (
        <View
          style={{
            position: "absolute",
            bottom: 0,
            width,
            height: height * 0.58,
            overflow: "hidden",
            alignItems: "center",
          }}
        >
          <Art sheet="stories" rect={illustration} width={height * 1.12} height={height * 0.58} />
        </View>
      ) : (
        <Image
          source={src}
          style={{ width: "100%", height: "100%", position: "absolute", top: 0, left: 0 }}
          resizeMode="cover"
        />
      )}

      {/* Spine crease highlight */}
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          top: 0,
          bottom: 0,
          left: 0,
          width: mini ? 4 : 8,
          backgroundColor: "rgba(255,255,255,0.18)",
          borderRightWidth: 1,
          borderRightColor: "rgba(0,0,0,0.14)",
        }}
      />

      {/* Dynamic Title Overlay positioned cleanly in each cover's upper plaque / wash */}
      {!mini && (
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            left: theme === "garden" ? "16%" : "12%",
            right: theme === "garden" ? "16%" : "12%",
            top: sampleArt || illustration ? "6%" : theme === "garden" ? "14%" : theme === "classical" ? "15%" : "22%",
            height: sampleArt ? "40%" : illustration ? "35%" : undefined,
            maxHeight: sampleArt ? "40%" : illustration ? "35%" : theme === "garden" ? "26%" : "36%",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Text
            numberOfLines={3}
            style={{
              fontFamily: serifFont,
              fontSize: titleFontSize,
              fontStyle: illustration || isDark ? "italic" : "normal",
              lineHeight: Math.round(
                titleFontSize *
                  (sampleArt
                    ? 1.31
                    : doc.detected_language === "sa" || doc.detected_language === "hi"
                      ? lineHeights.indic
                      : 1.18),
              ),
              fontWeight: "700",
              textAlign: "center",
              color: isDark ? "#FFF9E8" : colors.espresso,
            }}
          >
            {doc.title}
          </Text>
        </View>
      )}

      {/* Optional top-right bookmark ribbon matching Library mockup */}
      {showBookmark && !mini && (
        <Pressable
          onPress={(e) => {
            e.stopPropagation?.();
            onBookmarkPress?.();
          }}
          accessibilityRole="button"
          accessibilityLabel={isBookmarked ? "Remove offline bookmark" : "Save offline bookmark"}
          style={{
            position: "absolute",
            top: 0,
            right: 4,
            width: Math.min(26, width * 0.14),
            height: Math.min(32, width * 0.17),
            borderRadius: 6,
            backgroundColor: isBookmarked ? colors.forest : "rgba(255,253,248,0.92)",
            borderWidth: 1,
            borderColor: isBookmarked ? colors.forestDark : "#D6CBB4",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <BookmarkIcon
            size={Math.min(16, width * 0.1)}
            color={isBookmarked ? "#FFFDF8" : colors.forest}
            strokeWidth={isBookmarked ? 2.2 : 1.8}
          />
        </Pressable>
      )}
    </View>
  );
}
