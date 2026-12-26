import { Platform, Text, View } from "react-native";
import Svg, { Circle, Line, Path, Polygon, Rect } from "react-native-svg";
import { colors, fontFamilies } from "@akshara/tokens";

const serifFont = Platform.select({
  ios: fontFamilies.serif.native,
  android: fontFamilies.serif.android,
  default: fontFamilies.serif.web,
});

export type EditorialArtVariant =
  | "cells"
  | "sunrise_book"
  | "letter_a"
  | "neural"
  | "botanical"
  | "ribbon_paths"
  | "wave_cards";

/**
 * Flat folk-editorial SVG illustrations inspired by the reference app screenshots.
 * Warm print palette, organic circles/waves, zero external image URLs.
 */
export function EditorialCoverArt({
  variant = "cells",
  width = 112,
  height = 128,
  borderRadius = 14,
  aspectRatio,
}: {
  variant?: EditorialArtVariant;
  width?: number | "100%";
  height?: number;
  borderRadius?: number;
  aspectRatio?: number;
}) {
  return (
    <View
      style={{
        width,
        height,
        aspectRatio,
        borderRadius,
        overflow: "hidden",
        backgroundColor: "#1C4F63",
      }}
    >
      <Svg width="100%" height="100%" viewBox="0 0 160 160" preserveAspectRatio="xMidYMid slice">
        {variant === "cells" && (
          <>
            <Rect width={160} height={160} fill="#1E5268" />
            <Circle cx={26} cy={22} r={22} fill="#88BAC4" opacity={0.45} />
            <Circle cx={126} cy={26} r={18} fill="#DF6D51" opacity={0.88} />
            <Circle cx={126} cy={26} r={9} fill="#FAF6EE" />
            <Circle cx={126} cy={26} r={4} fill="#E8B655" />
            <Circle cx={62} cy={74} r={34} fill="#FAF6EE" />
            <Circle cx={62} cy={74} r={21} fill="#8CC5C7" />
            <Circle cx={62} cy={74} r={10} fill="#1D4D4F" />
            <Circle cx={62} cy={74} r={4} fill="#E8B655" />
            <Circle cx={136} cy={104} r={36} fill="#E78A71" />
            <Circle cx={136} cy={104} r={22} fill="#FAF6EE" />
            <Circle cx={136} cy={104} r={11} fill="#366E7C" />
            <Circle cx={30} cy={136} r={26} fill="#C85A32" />
            <Circle cx={30} cy={136} r={15} fill="#FAF6EE" />
            <Circle cx={30} cy={136} r={6} fill="#E8B655" />
            <Circle cx={92} cy={132} r={11} fill="#E8B655" />
            <Circle cx={92} cy={132} r={5} fill="#1E5268" />
            <Circle cx={30} cy={38} r={4.5} fill="#E8B655" />
            <Circle cx={104} cy={62} r={3.8} fill="#F2B8A2" />
            <Circle cx={102} cy={100} r={3.2} fill="#FAF6EE" />
            <Circle cx={20} cy={88} r={3} fill="#FAF6EE" opacity={0.8} />
          </>
        )}

        {variant === "sunrise_book" && (
          <>
            <Rect width={160} height={160} fill="#F7EAD2" />
            <Circle cx={80} cy={92} r={54} fill="#F2CE84" opacity={0.65} />
            <Circle cx={80} cy={92} r={36} fill="#E8B655" />
            {[0, 22, 44, 66, 90, 114, 136, 158, 180].map((deg) => {
              const rad = (-deg * Math.PI) / 180;
              return (
                <Line
                  key={deg}
                  x1={80 + Math.cos(rad) * 42}
                  y1={92 + Math.sin(rad) * 42}
                  x2={80 + Math.cos(rad) * 62}
                  y2={92 + Math.sin(rad) * 62}
                  stroke="#C85A32"
                  strokeWidth={3.5}
                  strokeLinecap="round"
                />
              );
            })}
            <Path d="M22,94 Q50,86 80,104 Q110,86 138,94 L138,132 Q108,124 80,140 Q52,124 22,132 Z" fill="#1D4D4F" />
            <Path d="M28,90 Q54,84 78,100 L78,126 Q54,112 28,118 Z" fill="#FFFDF9" />
            <Path d="M132,90 Q106,84 82,100 L82,126 Q106,112 132,118 Z" fill="#FFFDF9" />
            <Path d="M36,102 Q54,98 70,106 M90,106 Q106,98 124,102" stroke="#1D4D4F" strokeWidth={2} strokeLinecap="round" fill="none" opacity={0.5} />
          </>
        )}

        {variant === "letter_a" && (
          <>
            <Rect width={160} height={160} fill="#F5E8C8" />
            <Circle cx={128} cy={36} r={46} fill="#E8B655" opacity={0.45} />
            <Circle cx={30} cy={128} r={42} fill="#C85A32" opacity={0.2} />
            <Polygon points="80,26 116,126 44,126" fill="#214E6E" opacity={0.14} />
            <Path d="M40,128 L76,34 L86,34 L122,128" stroke="#1E4B68" strokeWidth={13} strokeLinecap="round" strokeLinejoin="round" fill="none" />
            <Line x1={55} y1={96} x2={106} y2={96} stroke="#C85A32" strokeWidth={10} strokeLinecap="round" />
            <Circle cx={126} cy={38} r={9} fill="#C85A32" />
          </>
        )}

        {variant === "neural" && (
          <>
            <Rect width={160} height={160} fill="#E2A45A" />
            <Rect x={14} y={14} width={132} height={132} rx={18} fill="#F3E5CE" />
            <Circle cx={80} cy={80} r={48} fill="#1E4B68" />
            {[28, 56, 80, 104, 132].map((pos) => (
              <Line key={`v-${pos}`} x1={pos} y1={24} x2={pos} y2={136} stroke="#C85A32" strokeWidth={2.5} opacity={0.5} />
            ))}
            {[36, 80, 124].map((y) => (
              <Line key={`h-${y}`} x1={24} y1={y} x2={136} y2={y} stroke="#1D4D4F" strokeWidth={2.5} opacity={0.45} />
            ))}
            <Rect x={58} y={58} width={44} height={44} rx={8} fill="#C85A32" stroke="#FFFDF9" strokeWidth={4} />
            <Circle cx={80} cy={80} r={9} fill="#E8B655" />
          </>
        )}

        {variant === "botanical" && (
          <>
            <Rect width={160} height={160} fill="#165653" />
            <Circle cx={80} cy={84} r={54} fill="#2A7A73" opacity={0.55} />
            <Path d="M40,124 C40,70 76,34 118,34 C118,84 88,124 40,124 Z" fill="#E88F7B" />
            <Path d="M40,124 C56,92 84,64 118,34" stroke="#FFFDF9" strokeWidth={3.5} strokeLinecap="round" fill="none" />
            <Circle cx={58} cy={52} r={14} fill="#E8B655" />
            <Circle cx={112} cy={112} r={20} fill="#1D4D4F" stroke="#F2B8A2" strokeWidth={3} />
          </>
        )}

        {variant === "ribbon_paths" && (
          <>
            <Rect width={160} height={160} fill="#B84B32" />
            <Path d="M18,0 C40,54 88,60 72,118 C64,142 36,154 22,160 L78,160 C96,138 118,108 106,62 C98,32 76,12 68,0 Z" fill="#2A6E82" />
            <Path d="M98,0 C82,48 118,74 142,116 C152,134 156,148 160,160 L160,72 C142,48 128,26 124,0 Z" fill="#E8B655" />
            <Path d="M48,160 C68,122 86,88 78,44 C74,24 60,10 50,0" stroke="#FFFDF9" strokeWidth={5} strokeLinecap="round" fill="none" />
            <Circle cx={118} cy={44} r={10} fill="#FFFDF9" />
          </>
        )}

        {variant === "wave_cards" && (
          <>
            <Rect width={160} height={160} fill="#F2D7CE" />
            <Path d="M0,78 C38,44 92,102 160,64 L160,160 L0,160 Z" fill="#1D4D4F" />
            <Circle cx={116} cy={42} r={22} fill="#C85A32" />
            <Rect x={26} y={40} width={54} height={70} rx={8} fill="#FFFDF9" transform="rotate(-8 53 75)" />
            <Line x1={38} y1={58} x2={68} y2={54} stroke="#1D4D4F" strokeWidth={3.5} strokeLinecap="round" />
            <Line x1={40} y1={70} x2={64} y2={67} stroke="#E8B655" strokeWidth={3.5} strokeLinecap="round" />
            <Line x1={42} y1={82} x2={70} y2={78} stroke="#C85A32" strokeWidth={3.5} strokeLinecap="round" />
          </>
        )}
      </Svg>
    </View>
  );
}

/** Circular serif monogram badge mirroring the `Your journals` horizontal shelf. */
export function MonogramCircle({
  label,
  bg,
  fg = colors.surface,
  size = 56,
  sunrise = false,
}: {
  label: string;
  bg: string;
  fg?: string;
  size?: number;
  sunrise?: boolean;
}) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: bg,
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
      }}
    >
      {sunrise ? (
        <Svg width={size * 0.72} height={size * 0.72} viewBox="0 0 40 40">
          <Circle cx={20} cy={22} r={9} fill="#E8B655" />
          {[0, 36, 72, 108, 144, 180].map((deg) => {
            const rad = (-deg * Math.PI) / 180;
            return (
              <Line
                key={deg}
                x1={20 + Math.cos(rad) * 11.5}
                y1={22 + Math.sin(rad) * 11.5}
                x2={20 + Math.cos(rad) * 15}
                y2={22 + Math.sin(rad) * 15}
                stroke="#C85A32"
                strokeWidth={2}
                strokeLinecap="round"
              />
            );
          })}
          <Path d="M6,23 Q13,20 20,25 Q27,20 34,23 L34,31 Q27,28 20,33 Q13,28 6,31 Z" fill="#1D4D4F" />
          <Path d="M9,22 Q14,20 19,24 L19,29 Q14,26 9,28 Z" fill="#FFFDF9" />
          <Path d="M31,22 Q26,20 21,24 L21,29 Q26,26 31,28 Z" fill="#FFFDF9" />
        </Svg>
      ) : (
        <Text
          style={{
            fontFamily: serifFont,
            fontSize: label.length <= 2 ? size * 0.31 : size * 0.24,
            fontWeight: "700",
            fontStyle: label.length <= 3 ? "italic" : "normal",
            color: fg,
            textAlign: "center",
          }}
        >
          {label}
        </Text>
      )}
    </View>
  );
}
