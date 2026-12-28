export const surfaceAndInk = {
  parchment: "#FAF6EE",
  surface: "#FFFDF8",
  cardBg: "#F4EFE4",
  ink: "#1D1B18",
  mutedInk: "#6B6559",
  espresso: "#3B2414",
  paperLight: "#FFFFFF",
  borderSoft: "#E3DBC9",
  sageWash: "#DCE9DC",
  honeyHighlight: "#F5DC9B",
} as const;

export const brand = {
  teal: "#1F4A23", // Primary deep forest green from Storybook Forest UI
  tealDark: "#16361A",
  terracotta: "#B6542E",
  gold: "#E8B655",
  blush: "#F4D4C5",
  forest: "#1F4A23",
  forestDark: "#16361A",
  sage: "#DCE9DC",
} as const;

export const nightReader = {
  nightBg: "#141210",
  nightSurface: "#1E1B17",
  nightInk: "#F2EDE2",
} as const;

export const colors = {
  ...surfaceAndInk,
  ...brand,
  ...nightReader,
} as const;

export const palette = {
  surfaceAndInk,
  brand,
  nightReader,
} as const;

export const themes = {
  editorial: {
    background: colors.parchment,
    surface: colors.surface,
    cardBg: colors.cardBg,
    ink: colors.ink,
    mutedInk: colors.mutedInk,
    accent: colors.teal,
    accentDark: colors.tealDark,
    highlight: colors.terracotta,
    gold: colors.gold,
    blush: colors.blush,
  },
  readerNight: {
    background: colors.nightBg,
    surface: colors.nightSurface,
    ink: colors.nightInk,
    mutedInk: "#A8A295",
    accent: colors.gold,
    highlight: colors.terracotta,
  },
} as const;

export const fontFamilies = {
  serif: {
    native: "Georgia",
    android: "serif",
    web: '"Newsreader", "Source Serif 4", "Noto Serif Devanagari", Georgia, Cambria, "Times New Roman", serif',
  },
  sans: {
    native: "System",
    android: "sans-serif",
    web: '"Inter", "Noto Sans Devanagari", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  },
} as const;

export const lineHeights = {
  tight: 1.2,
  heading: 1.3,
  ui: 1.35,
  /** Indic/Devanagari-safe line-height to preserve matras, chandrabindu, and anusvara clearance. */
  indic: 1.75,
  reading: 1.75,
} as const;

const px = (size: number, multiplier: number) => Math.round(size * multiplier);

export const typography = {
  display: {
    role: "serif",
    fontSize: 34,
    lineHeightMultiplier: lineHeights.heading,
    lineHeight: px(34, lineHeights.heading),
    fontWeight: "700",
    letterSpacing: -0.6,
  },
  h1: {
    role: "serif",
    fontSize: 28,
    lineHeightMultiplier: lineHeights.heading,
    lineHeight: px(28, lineHeights.heading),
    fontWeight: "700",
    letterSpacing: -0.4,
  },
  h2: {
    role: "serif",
    fontSize: 22,
    lineHeightMultiplier: lineHeights.heading,
    lineHeight: px(22, lineHeights.heading),
    fontWeight: "600",
    letterSpacing: -0.2,
  },
  reading: {
    role: "serif",
    fontSize: 18,
    lineHeightMultiplier: lineHeights.indic,
    lineHeight: px(18, lineHeights.indic),
    fontWeight: "400",
    letterSpacing: 0,
  },
  readingDevanagari: {
    role: "serif",
    fontSize: 20,
    lineHeightMultiplier: lineHeights.indic,
    lineHeight: px(20, lineHeights.indic),
    fontWeight: "400",
    letterSpacing: 0,
  },
  body: {
    role: "serif",
    fontSize: 16,
    lineHeightMultiplier: lineHeights.indic,
    lineHeight: px(16, lineHeights.indic),
    fontWeight: "400",
    letterSpacing: 0,
  },
  uiLabel: {
    role: "sans",
    fontSize: 14,
    lineHeightMultiplier: lineHeights.ui,
    lineHeight: px(14, lineHeights.ui),
    fontWeight: "600",
    letterSpacing: 0.1,
  },
  tag: {
    role: "sans",
    fontSize: 11,
    lineHeightMultiplier: lineHeights.ui,
    lineHeight: px(11, lineHeights.ui),
    fontWeight: "700",
    letterSpacing: 0.8,
  },
  caption: {
    role: "sans",
    fontSize: 12,
    lineHeightMultiplier: lineHeights.ui,
    lineHeight: px(12, lineHeights.ui),
    fontWeight: "500",
    letterSpacing: 0.2,
  },
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  "2xl": 32,
  "3xl": 48,
} as const;

export const radii = {
  sm: 8,
  md: 12,
  lg: 18,
  xl: 24,
  pill: 999,
} as const;

export const tailwindThemeExtend = {
  colors: {
    parchment: colors.parchment,
    surface: colors.surface,
    cardBg: colors.cardBg,
    ink: colors.ink,
    mutedInk: colors.mutedInk,
    teal: colors.teal,
    tealDark: colors.tealDark,
    terracotta: colors.terracotta,
    gold: colors.gold,
    blush: colors.blush,
    nightBg: colors.nightBg,
    nightSurface: colors.nightSurface,
    nightInk: colors.nightInk,
  },
  fontFamily: {
    serif: [
      "Newsreader",
      "Source Serif 4",
      "Noto Serif Devanagari",
      "Georgia",
      "Cambria",
      "serif",
    ],
    sans: [
      "Inter",
      "Noto Sans Devanagari",
      "system-ui",
      "-apple-system",
      "sans-serif",
    ],
  },
  lineHeight: {
    indic: `${lineHeights.indic}`,
    reading: `${lineHeights.reading}`,
    heading: `${lineHeights.heading}`,
    ui: `${lineHeights.ui}`,
  },
} as const;

export const tokens = {
  colors,
  palette,
  themes,
  fontFamilies,
  lineHeights,
  typography,
  spacing,
  radii,
} as const;

export type AksharaColorToken = keyof typeof colors;
export type AksharaTypographyToken = keyof typeof typography;
