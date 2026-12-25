import React, { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import Svg, {
  Circle,
  Ellipse,
  G,
  Line,
  Path,
  Polygon,
  Rect,
  Text as SvgText,
} from "react-native-svg";
import { colors } from "@akshara/tokens";

export const AKSHU_STATES = [
  "idle",
  "reading",
  "thinking",
  "shocked",
  "speaking",
  "celebrating",
] as const;

export type AkshuState = (typeof AKSHU_STATES)[number];

export interface AkshuMascotProps {
  /** Mascot expression state. */
  state?: AkshuState;
  /** Square viewport size in density-independent pixels. */
  size?: number;
  /** Enables ambient and expression motion via Reanimated. */
  animated?: boolean;
  /** Normalized vocal amplitude (0..1) driving speaking acoustic arcs. */
  speakingLevel?: number;
  /** Optional override for screen-reader label. */
  accessibilityLabel?: string;
}

const INK = colors.ink;
const CREAM = colors.parchment;
const SURFACE = colors.surface;
const TEAL = colors.teal;
const TEAL_DARK = colors.tealDark;
const TERRACOTTA = colors.terracotta;
const GOLD = colors.gold;
const BLUSH = colors.blush;

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedG = Animated.createAnimatedComponent(G);
const AnimatedEllipse = Animated.createAnimatedComponent(Ellipse);

const clamp01 = (value: number): number => {
  if (!Number.isFinite(value)) return 0;
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
};

/** Four-point diamond sparkle path centered at (cx, cy). */
function sparklePath(cx: number, cy: number, outer: number, inner: number): string {
  return [
    `M${cx},${cy - outer}`,
    `Q${cx + inner * 0.45},${cy - inner * 0.45} ${cx + outer},${cy}`,
    `Q${cx + inner * 0.45},${cy + inner * 0.45} ${cx},${cy + outer}`,
    `Q${cx - inner * 0.45},${cy + inner * 0.45} ${cx - outer},${cy}`,
    `Q${cx - inner * 0.45},${cy - inner * 0.45} ${cx},${cy - outer}`,
    "Z",
  ].join(" ");
}

/** Five-point rounded star points centered at (cx, cy). */
function starPoints(cx: number, cy: number, outerR: number, innerR: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 10; i += 1) {
    const angle = (-Math.PI / 2) + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? outerR : innerR;
    pts.push(`${(cx + r * Math.cos(angle)).toFixed(2)},${(cy + r * Math.sin(angle)).toFixed(2)}`);
  }
  return pts.join(" ");
}

/** Circular arc path opening to the right, centered at (cx, cy). */
function rightArcPath(cx: number, cy: number, radius: number, halfAngleDeg: number): string {
  const rad = (halfAngleDeg * Math.PI) / 180;
  const x1 = cx + radius * Math.cos(-rad);
  const y1 = cy + radius * Math.sin(-rad);
  const x2 = cx + radius * Math.cos(rad);
  const y2 = cy + radius * Math.sin(rad);
  return `M${x1.toFixed(2)},${y1.toFixed(2)} A${radius},${radius} 0 0 1 ${x2.toFixed(2)},${y2.toFixed(2)}`;
}

export function AkshuMascot({
  state = "idle",
  size = 128,
  animated = true,
  speakingLevel = 0.5,
  accessibilityLabel,
}: AkshuMascotProps) {
  const level = clamp01(speakingLevel);

  const bob = useSharedValue(0);
  const pulse = useSharedValue(0);
  const voice = useSharedValue(level);

  useEffect(() => {
    voice.value = animated
      ? withTiming(level, { duration: 110, easing: Easing.out(Easing.quad) })
      : level;
  }, [animated, level, voice]);

  useEffect(() => {
    cancelAnimation(bob);
    cancelAnimation(pulse);

    if (!animated) {
      bob.value = 0;
      pulse.value = 0;
      return;
    }

    const bobDuration =
      state === "celebrating"
        ? 460
        : state === "shocked"
          ? 280
          : state === "speaking"
            ? 520
            : state === "thinking"
              ? 1400
              : 1200;

    bob.value = withRepeat(
      withSequence(
        withTiming(1, { duration: bobDuration, easing: Easing.inOut(Easing.sin) }),
        withTiming(0, { duration: bobDuration, easing: Easing.inOut(Easing.sin) }),
      ),
      -1,
      false,
    );

    const pulseDuration =
      state === "speaking" ? 360 : state === "celebrating" ? 500 : state === "shocked" ? 320 : 900;

    pulse.value = withRepeat(
      withSequence(
        withTiming(1, { duration: pulseDuration, easing: Easing.inOut(Easing.sin) }),
        withTiming(0, { duration: pulseDuration, easing: Easing.inOut(Easing.sin) }),
      ),
      -1,
      false,
    );

    return () => {
      cancelAnimation(bob);
      cancelAnimation(pulse);
    };
  }, [animated, bob, pulse, state]);

  const bodyAnimatedStyle = useAnimatedStyle(() => {
    const unit = size / 160;
    let ty = 0;
    let deg = 0;
    let scale = 1;

    switch (state) {
      case "idle":
        ty = -bob.value * 4 * unit;
        deg = (bob.value - 0.5) * 2;
        break;
      case "reading":
        ty = -bob.value * 2 * unit;
        deg = (bob.value - 0.5) * 1.5;
        break;
      case "thinking":
        ty = -bob.value * 2 * unit;
        deg = -6.5 - bob.value * 2.5;
        break;
      case "shocked":
        ty = (-11 - bob.value * 3.5) * unit;
        deg = (pulse.value - 0.5) * 3;
        scale = 1 + pulse.value * 0.03;
        break;
      case "speaking":
        ty = -bob.value * (1.5 + voice.value * 3) * unit;
        scale = 1 + pulse.value * voice.value * 0.025;
        break;
      case "celebrating":
        ty = (-9 - bob.value * 6) * unit;
        deg = (bob.value - 0.5) * 5;
        scale = 1 + bob.value * 0.025;
        break;
    }

    return {
      transform: [{ translateY: ty }, { rotate: `${deg}deg` }, { scale }],
    };
  }, [size, state]);

  const wave1Props = useAnimatedProps(() => {
    const gate = Math.max(0, Math.min(1, (voice.value - 0.04) / 0.28));
    const shimmer = 0.85 + 0.15 * pulse.value;
    return {
      strokeOpacity: 0.18 + gate * 0.82 * shimmer,
      strokeWidth: 3.4 + gate * 1.3,
    };
  });

  const wave2Props = useAnimatedProps(() => {
    const gate = Math.max(0, Math.min(1, (voice.value - 0.32) / 0.3));
    const shimmer = 0.82 + 0.18 * (1 - pulse.value);
    return {
      strokeOpacity: 0.15 + gate * 0.85 * shimmer,
      strokeWidth: 3.2 + gate * 1.2,
    };
  });

  const wave3Props = useAnimatedProps(() => {
    const gate = Math.max(0, Math.min(1, (voice.value - 0.62) / 0.32));
    const shimmer = 0.8 + 0.2 * pulse.value;
    return {
      strokeOpacity: 0.12 + gate * 0.88 * shimmer,
      strokeWidth: 3.0 + gate * 1.1,
    };
  });

  const speakingMouthProps = useAnimatedProps(() => {
    const amp = voice.value;
    const bounce = animated ? 0.82 + 0.36 * pulse.value : 1;
    return {
      ry: 2.2 + amp * 5.4 * bounce,
      rx: 6.2 + amp * 2.2,
    };
  });

  const accentOpacityProps = useAnimatedProps(() => ({
    opacity: 0.72 + pulse.value * 0.28,
  }));

  const isJumping = state === "shocked" || state === "celebrating";
  const label = accessibilityLabel ?? `Akshu mascot, ${state} state`;

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
      style={[styles.container, { width: size, height: size }]}
    >
      {/* Static ground shadow so jumps read clearly against the baseline */}
      <Svg
        width={size}
        height={size}
        viewBox="0 0 160 160"
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      >
        <Ellipse
          cx={80}
          cy={143}
          rx={isJumping ? 28 : 40}
          ry={isJumping ? 5 : 7}
          fill={INK}
          opacity={isJumping ? 0.1 : 0.14}
        />
      </Svg>

      <Animated.View style={[styles.animatedLayer, bodyAnimatedStyle]}>
        <Svg width={size} height={size} viewBox="0 0 160 160" fill="none">
          {/* === STATE BACK / SIDE ACCENTS === */}
          {state === "idle" && (
            <AnimatedG animatedProps={accentOpacityProps}>
              <Path
                d={sparklePath(22, 32, 9.5, 4)}
                fill={GOLD}
                stroke={INK}
                strokeWidth={2.4}
                strokeLinejoin="round"
              />
              <Path
                d={sparklePath(139, 27, 7.2, 3)}
                fill={GOLD}
                stroke={INK}
                strokeWidth={2.2}
                strokeLinejoin="round"
              />
            </AnimatedG>
          )}

          {state === "shocked" && (
            <AnimatedG animatedProps={accentOpacityProps}>
              {/* Comic burst rays fanning behind Akshu */}
              <Polygon
                points="20,44 33,52 24,62 39,61 28,74 42,68"
                fill={GOLD}
                stroke={INK}
                strokeWidth={2.6}
                strokeLinejoin="round"
              />
              <Polygon
                points="140,42 126,52 136,61 121,62 133,73 119,69"
                fill={GOLD}
                stroke={INK}
                strokeWidth={2.6}
                strokeLinejoin="round"
              />
              {/* Exclamation burst spikes above head */}
              <Path
                d="M48,26 L42,14 M80,17 L80,6 M112,26 L118,14"
                stroke={TERRACOTTA}
                strokeWidth={4.2}
                strokeLinecap="round"
              />
              <Circle cx={42} cy={14} r={2.2} fill={INK} />
              <Circle cx={118} cy={14} r={2.2} fill={INK} />
            </AnimatedG>
          )}

          {state === "celebrating" && (
            <AnimatedG animatedProps={accentOpacityProps}>
              {/* Minimal editorial confetti */}
              <Polygon
                points="22,42 27,48 22,54 17,48"
                fill={GOLD}
                stroke={INK}
                strokeWidth={2}
                strokeLinejoin="round"
              />
              <Circle cx={30} cy={22} r={4} fill={TERRACOTTA} stroke={INK} strokeWidth={2} />
              <Rect
                x={129}
                y={22}
                width={9}
                height={5}
                rx={2.5}
                fill={TEAL}
                stroke={INK}
                strokeWidth={2}
                transform="rotate(-24 133.5 24.5)"
              />
              <Circle cx={140} cy={50} r={4} fill={BLUSH} stroke={INK} strokeWidth={2} />
              <Polygon
                points="126,98 130,103 126,108 122,103"
                fill={GOLD}
                stroke={INK}
                strokeWidth={1.8}
                strokeLinejoin="round"
              />
              <Rect
                x={20}
                y={96}
                width={8}
                height={4.5}
                rx={2}
                fill={TERRACOTTA}
                stroke={INK}
                strokeWidth={1.8}
                transform="rotate(28 24 98.25)"
              />
            </AnimatedG>
          )}

          {/* === HEADPHONES BAND (behind tuft for speaking) === */}
          {state === "speaking" && (
            <G>
              <Path
                d="M32,83 C32,37 128,37 128,83"
                stroke={INK}
                strokeWidth={12}
                strokeLinecap="round"
                fill="none"
              />
              <Path
                d="M32,83 C32,37 128,37 128,83"
                stroke={GOLD}
                strokeWidth={6}
                strokeLinecap="round"
                fill="none"
              />
            </G>
          )}

          {/* === LEGS / FEET === */}
          {isJumping ? (
            <G>
              <Ellipse
                cx={62}
                cy={125}
                rx={10}
                ry={6.5}
                fill={TEAL_DARK}
                stroke={INK}
                strokeWidth={3.8}
                transform="rotate(-18 62 125)"
              />
              <Ellipse
                cx={98}
                cy={125}
                rx={10}
                ry={6.5}
                fill={TEAL_DARK}
                stroke={INK}
                strokeWidth={3.8}
                transform="rotate(18 98 125)"
              />
            </G>
          ) : (
            <G>
              <Rect
                x={54}
                y={120}
                width={18}
                height={14}
                rx={7}
                fill={TEAL_DARK}
                stroke={INK}
                strokeWidth={3.8}
              />
              <Rect
                x={88}
                y={120}
                width={18}
                height={14}
                rx={7}
                fill={TEAL_DARK}
                stroke={INK}
                strokeWidth={3.8}
              />
            </G>
          )}

          {/* === LEFT ARM === */}
          {state === "celebrating" ? (
            <G>
              <Path
                d="M40,86 L20,62"
                stroke={INK}
                strokeWidth={14}
                strokeLinecap="round"
              />
              <Path
                d="M40,86 L20,62"
                stroke={TEAL}
                strokeWidth={7.5}
                strokeLinecap="round"
              />
              <Circle cx={19} cy={60} r={6} fill={BLUSH} stroke={INK} strokeWidth={3} />
            </G>
          ) : state === "shocked" ? (
            <G>
              <Path
                d="M39,89 L18,80"
                stroke={INK}
                strokeWidth={14}
                strokeLinecap="round"
              />
              <Path
                d="M39,89 L18,80"
                stroke={TEAL}
                strokeWidth={7.5}
                strokeLinecap="round"
              />
              <Circle cx={17} cy={79} r={5.8} fill={BLUSH} stroke={INK} strokeWidth={3} />
            </G>
          ) : state !== "reading" ? (
            <G>
              <Path
                d="M38,89 C29,93 27,102 31,108"
                stroke={INK}
                strokeWidth={13}
                strokeLinecap="round"
                fill="none"
              />
              <Path
                d="M38,89 C29,93 27,102 31,108"
                stroke={TEAL}
                strokeWidth={6.8}
                strokeLinecap="round"
                fill="none"
              />
              <Circle cx={31} cy={109} r={5.2} fill={BLUSH} stroke={INK} strokeWidth={2.8} />
            </G>
          ) : null}

          {/* === RIGHT ARM (non-foreground states) === */}
          {state === "idle" && (
            <G>
              <Path
                d="M122,86 C133,78 139,69 138,59"
                stroke={INK}
                strokeWidth={14}
                strokeLinecap="round"
                fill="none"
              />
              <Path
                d="M122,86 C133,78 139,69 138,59"
                stroke={TEAL}
                strokeWidth={7.5}
                strokeLinecap="round"
                fill="none"
              />
              {/* Friendly wave palm + thumb */}
              <Circle cx={138} cy={57} r={6.4} fill={BLUSH} stroke={INK} strokeWidth={3} />
              <Path
                d="M148,51 C151,54 151,58 148,61"
                stroke={TERRACOTTA}
                strokeWidth={2.6}
                strokeLinecap="round"
                fill="none"
              />
            </G>
          )}

          {state === "celebrating" && (
            <G>
              <Path
                d="M120,86 L140,62"
                stroke={INK}
                strokeWidth={14}
                strokeLinecap="round"
              />
              <Path
                d="M120,86 L140,62"
                stroke={TEAL}
                strokeWidth={7.5}
                strokeLinecap="round"
              />
              <Circle cx={141} cy={60} r={6} fill={BLUSH} stroke={INK} strokeWidth={3} />
            </G>
          )}

          {state === "shocked" && (
            <G>
              <Path
                d="M121,89 L142,80"
                stroke={INK}
                strokeWidth={14}
                strokeLinecap="round"
              />
              <Path
                d="M121,89 L142,80"
                stroke={TEAL}
                strokeWidth={7.5}
                strokeLinecap="round"
              />
              <Circle cx={143} cy={79} r={5.8} fill={BLUSH} stroke={INK} strokeWidth={3} />
            </G>
          )}

          {/* === TERRACOTTA SPLIT-RIBBON TUFT === */}
          <G>
            <Path
              d="M78,48 C73,32 61,21 50,26 L56,33 L49,38 C58,42 68,44 75,49 Z"
              fill={TERRACOTTA}
              stroke={INK}
              strokeWidth={3.6}
              strokeLinejoin="round"
            />
            <Path
              d="M82,48 C87,32 99,21 110,26 L104,33 L111,38 C102,42 92,44 85,49 Z"
              fill={TERRACOTTA}
              stroke={INK}
              strokeWidth={3.6}
              strokeLinejoin="round"
            />
            <Ellipse
              cx={80}
              cy={47}
              rx={8.5}
              ry={5.6}
              fill={TERRACOTTA}
              stroke={INK}
              strokeWidth={3.4}
            />
          </G>

          {/* === GOLD STAR ON TUFT (celebrating) === */}
          {state === "celebrating" && (
            <Polygon
              points={starPoints(80, 22, 13, 6)}
              fill={GOLD}
              stroke={INK}
              strokeWidth={3}
              strokeLinejoin="round"
            />
          )}

          {/* === OUTER BODY SHELL === */}
          <Rect
            x={36}
            y={48}
            width={88}
            height={76}
            rx={24}
            fill={TEAL}
            stroke={INK}
            strokeWidth={4.4}
          />
          {/* Flat-vector lower edge depth stripe */}
          <Path
            d="M42,110 C48,118 55,121 66,121 L94,121 C105,121 112,118 118,110"
            stroke={TEAL_DARK}
            strokeWidth={6}
            strokeLinecap="round"
            fill="none"
          />
          <Rect
            x={36}
            y={48}
            width={88}
            height={76}
            rx={24}
            fill="none"
            stroke={INK}
            strokeWidth={4.4}
          />

          {/* === WARM CREAM INNER SCREEN === */}
          <Rect
            x={46}
            y={58}
            width={68}
            height={54}
            rx={16}
            fill={CREAM}
            stroke={INK}
            strokeWidth={3.5}
          />
          {/* Crisp subtle screen highlight pill */}
          <Rect x={53} y={64} width={11} height={4} rx={2} fill={SURFACE} opacity={0.95} />

          {/* === GOLD CORNER DIAMOND ACCENT === */}
          <Polygon
            points="114,47 121.5,56 114,65 106.5,56"
            fill={GOLD}
            stroke={INK}
            strokeWidth={2.9}
            strokeLinejoin="round"
          />

          {/* === BINDI DOT === */}
          <Circle cx={80} cy={67.5} r={3.5} fill={TERRACOTTA} stroke={INK} strokeWidth={1.6} />

          {/* === BLUSH CHEEKS === */}
          <Ellipse cx={59} cy={92} rx={6.4} ry={3.8} fill={BLUSH} opacity={0.92} />
          <Ellipse cx={101} cy={92} rx={6.4} ry={3.8} fill={BLUSH} opacity={0.92} />

          {/* === EYES BY STATE === */}
          {state === "shocked" ? (
            <G>
              {/* Wide concentric eyes */}
              <Circle cx={65} cy={81} r={10.8} fill={SURFACE} stroke={INK} strokeWidth={3.2} />
              <Circle cx={65} cy={81} r={6.6} fill="none" stroke={INK} strokeWidth={1.8} />
              <Circle cx={65} cy={81} r={2.8} fill={INK} />

              <Circle cx={95} cy={81} r={10.8} fill={SURFACE} stroke={INK} strokeWidth={3.2} />
              <Circle cx={95} cy={81} r={6.6} fill="none" stroke={INK} strokeWidth={1.8} />
              <Circle cx={95} cy={81} r={2.8} fill={INK} />
            </G>
          ) : state === "celebrating" ? (
            <G>
              {/* Joyful ^ ^ chevron eyes */}
              <Path
                d="M57,84 Q65,72 73,84"
                stroke={INK}
                strokeWidth={4.2}
                strokeLinecap="round"
                fill="none"
              />
              <Path
                d="M87,84 Q95,72 103,84"
                stroke={INK}
                strokeWidth={4.2}
                strokeLinecap="round"
                fill="none"
              />
            </G>
          ) : state === "thinking" ? (
            <G>
              {/* Eyes glancing up-right toward the thought bubble */}
              <Circle cx={67} cy={79.5} r={5.4} fill={INK} />
              <Circle cx={69} cy={77.5} r={1.8} fill={SURFACE} />
              <Circle cx={97} cy={79.5} r={5.4} fill={INK} />
              <Circle cx={99} cy={77.5} r={1.8} fill={SURFACE} />
              {/* Slight inquisitive eyebrow */}
              <Path
                d="M88,71 Q95,67.5 101,70"
                stroke={INK}
                strokeWidth={2.6}
                strokeLinecap="round"
                fill="none"
              />
            </G>
          ) : state === "reading" ? (
            <G>
              {/* Focused downward eyes behind round gold glasses */}
              <Circle cx={66} cy={83} r={4.2} fill={INK} />
              <Circle cx={67.5} cy={81.5} r={1.4} fill={SURFACE} />
              <Circle cx={94} cy={83} r={4.2} fill={INK} />
              <Circle cx={95.5} cy={81.5} r={1.4} fill={SURFACE} />
            </G>
          ) : (
            <G>
              {/* Warm friendly eyes */}
              <Circle cx={65} cy={81} r={5.2} fill={INK} />
              <Circle cx={66.8} cy={79.1} r={1.8} fill={SURFACE} />
              <Circle cx={95} cy={81} r={5.2} fill={INK} />
              <Circle cx={96.8} cy={79.1} r={1.8} fill={SURFACE} />
            </G>
          )}

          {/* === GOLD ROUND GLASSES (reading) === */}
          {state === "reading" && (
            <G>
              {/* Outer ink halo for crisp editorial contrast on cream */}
              <Circle cx={66} cy={81.5} r={10.2} fill="none" stroke={INK} strokeWidth={5.2} />
              <Circle cx={94} cy={81.5} r={10.2} fill="none" stroke={INK} strokeWidth={5.2} />
              <Line x1={76} y1={81.5} x2={84} y2={81.5} stroke={INK} strokeWidth={4.8} />
              <Line x1={55.8} y1={80.5} x2={48} y2={78.5} stroke={INK} strokeWidth={4.2} />
              <Line x1={104.2} y1={80.5} x2={112} y2={78.5} stroke={INK} strokeWidth={4.2} />

              <Circle cx={66} cy={81.5} r={10.2} fill="none" stroke={GOLD} strokeWidth={2.8} />
              <Circle cx={94} cy={81.5} r={10.2} fill="none" stroke={GOLD} strokeWidth={2.8} />
              <Line x1={76} y1={81.5} x2={84} y2={81.5} stroke={GOLD} strokeWidth={2.6} />
              <Line x1={55.8} y1={80.5} x2={48} y2={78.5} stroke={GOLD} strokeWidth={2.3} />
              <Line x1={104.2} y1={80.5} x2={112} y2={78.5} stroke={GOLD} strokeWidth={2.3} />
            </G>
          )}

          {/* === MOUTH BY STATE === */}
          {state === "shocked" ? (
            <G>
              <Ellipse cx={80} cy={98.5} rx={6.4} ry={7.6} fill={INK} />
              <Ellipse cx={80} cy={101.5} rx={3.6} ry={2.8} fill={TERRACOTTA} />
            </G>
          ) : state === "celebrating" ? (
            <G>
              <Path
                d="M70,94 Q80,108 90,94 Z"
                fill={INK}
                stroke={INK}
                strokeWidth={2}
                strokeLinejoin="round"
              />
              <Path d="M74,99.5 Q80,104.5 86,99.5 Q80,101.5 74,99.5 Z" fill={TERRACOTTA} />
            </G>
          ) : state === "speaking" ? (
            <G>
              <AnimatedEllipse
                cx={80}
                cy={97}
                fill={INK}
                animatedProps={speakingMouthProps}
              />
              <Ellipse cx={80} cy={99.2} rx={3.2} ry={1.4} fill={TERRACOTTA} opacity={0.85} />
            </G>
          ) : state === "thinking" ? (
            <Path
              d="M74,97 Q80,95 85,97"
              stroke={INK}
              strokeWidth={3.1}
              strokeLinecap="round"
              fill="none"
            />
          ) : state === "reading" ? (
            <Path
              d="M75,96.5 Q80,100 85,96.5"
              stroke={INK}
              strokeWidth={2.9}
              strokeLinecap="round"
              fill="none"
            />
          ) : (
            <Path
              d="M72,95 Q80,102.5 88,95"
              stroke={INK}
              strokeWidth={3.4}
              strokeLinecap="round"
              fill="none"
            />
          )}

          {/* === HEADPHONE EARCUPS (speaking foreground) === */}
          {state === "speaking" && (
            <G>
              {/* Left earcup */}
              <Rect
                x={24}
                y={71}
                width={17}
                height={29}
                rx={7.5}
                fill={TERRACOTTA}
                stroke={INK}
                strokeWidth={3.8}
              />
              <Rect x={29} y={77} width={7} height={17} rx={3.5} fill={GOLD} stroke={INK} strokeWidth={2} />

              {/* Right earcup */}
              <Rect
                x={119}
                y={71}
                width={17}
                height={29}
                rx={7.5}
                fill={TERRACOTTA}
                stroke={INK}
                strokeWidth={3.8}
              />
              <Rect x={124} y={77} width={7} height={17} rx={3.5} fill={GOLD} stroke={INK} strokeWidth={2} />
            </G>
          )}

          {/* === 3 CONCENTRIC ACOUSTIC WAVE ARCS (speaking, driven by speakingLevel) === */}
          {state === "speaking" && (
            <G>
              <AnimatedPath
                d={rightArcPath(132, 85.5, 9, 44)}
                stroke={TERRACOTTA}
                strokeLinecap="round"
                fill="none"
                animatedProps={wave1Props}
              />
              <AnimatedPath
                d={rightArcPath(132, 85.5, 16, 48)}
                stroke={GOLD}
                strokeLinecap="round"
                fill="none"
                animatedProps={wave2Props}
              />
              <AnimatedPath
                d={rightArcPath(132, 85.5, 23, 50)}
                stroke={TEAL}
                strokeLinecap="round"
                fill="none"
                animatedProps={wave3Props}
              />
            </G>
          )}

          {/* === OPEN TERRACOTTA MINI-BOOK (reading foreground) === */}
          {state === "reading" && (
            <G>
              {/* Outer terracotta cover */}
              <Path
                d="M46,105 L80,111 L114,105 L112,130 L80,136 L48,130 Z"
                fill={TERRACOTTA}
                stroke={INK}
                strokeWidth={3.6}
                strokeLinejoin="round"
              />
              {/* Left open cream page */}
              <Path
                d="M52,102 L79,108 L79,128 L52,123 Z"
                fill={SURFACE}
                stroke={INK}
                strokeWidth={2.6}
                strokeLinejoin="round"
              />
              {/* Right open cream page */}
              <Path
                d="M81,108 L108,102 L108,123 L81,128 Z"
                fill={SURFACE}
                stroke={INK}
                strokeWidth={2.6}
                strokeLinejoin="round"
              />
              {/* Crisp page line accents */}
              <Path
                d="M57,109 L73,112 M57,115 L73,118 M87,112 L103,109 M87,118 L103,115"
                stroke={INK}
                strokeWidth={1.9}
                strokeLinecap="round"
                opacity={0.75}
              />
              {/* Hands gripping left & right covers */}
              <Circle cx={49} cy={116} r={6} fill={BLUSH} stroke={INK} strokeWidth={3} />
              <Circle cx={111} cy={116} r={6} fill={BLUSH} stroke={INK} strokeWidth={3} />
            </G>
          )}

          {/* === HAND ON CHIN & THOUGHT BUBBLE (thinking foreground) === */}
          {state === "thinking" && (
            <G>
              {/* Arm tucked up to chin */}
              <Path
                d="M122,94 C122,108 109,115 95,112"
                stroke={INK}
                strokeWidth={13}
                strokeLinecap="round"
                fill="none"
              />
              <Path
                d="M122,94 C122,108 109,115 95,112"
                stroke={TEAL}
                strokeWidth={6.8}
                strokeLinecap="round"
                fill="none"
              />
              <Circle cx={92} cy={110} r={6.2} fill={BLUSH} stroke={INK} strokeWidth={3} />

              {/* Trailing thought dots */}
              <Circle cx={112} cy={41} r={3.2} fill={SURFACE} stroke={INK} strokeWidth={2.2} />
              <Circle cx={120} cy={35} r={4.6} fill={SURFACE} stroke={INK} strokeWidth={2.4} />

              {/* Thought cloud holding Devanagari अ and ? */}
              <Rect
                x={111}
                y={6}
                width={44}
                height={28}
                rx={14}
                fill={SURFACE}
                stroke={INK}
                strokeWidth={3}
              />
              <SvgText
                x={125.5}
                y={25.5}
                fill={TEAL}
                fontSize={16}
                fontWeight="700"
                textAnchor="middle"
              >
                अ
              </SvgText>
              <SvgText
                x={143}
                y={25.5}
                fill={TERRACOTTA}
                fontSize={15}
                fontWeight="800"
                textAnchor="middle"
              >
                ?
              </SvgText>
            </G>
          )}
        </Svg>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: "center",
    justifyContent: "center",
    overflow: "visible",
  },
  animatedLayer: {
    width: "100%",
    height: "100%",
  },
});
