import { Platform, type TextStyle, type ViewStyle } from "react-native";

export type Palette = {
  bg: string;
  bgRaised: string;
  bgSoft: string;
  chip: string;
  ink: string;
  inkMuted: string;
  inkFaint: string;
  line: string;
  lineStrong: string;
  glass: string;
  glassTint: string;
  glassBorder: string;
  lime: string;
  limeInk: string;
  limeSoft: string;
  signal: string;
  amber: string;
  amberSoft: string;
  danger: string;
  dangerSoft: string;
  onDanger: string;
  cyan: string;
  /** One interactive accent: selected tab, links, switches. */
  accent: string;
  accentSoft: string;
  shadow: string;
  mapBg: string;
  scrim: string;
  blurTint: "light" | "dark";
  statusBar: "light" | "dark";
  /** Soft vertical wash for screen shells (top → bottom). */
  gradient: [string, string, string];
  /** Card / glass highlight wash. */
  cardGradient: [string, string];
  /** Primary CTA fill (monochrome, Apple-like). */
  primary: string;
  onPrimary: string;
};

/**
 * Night watch — ink ground, cobalt glass, green only for live and safe.
 */
export const darkPalette: Palette = {
  bg: "#07090C",
  bgRaised: "#141820",
  bgSoft: "#1C222C",
  chip: "#232A36",
  ink: "#F4F6F8",
  inkMuted: "#A3ABB6",
  inkFaint: "#6E7784",
  line: "rgba(255,255,255,0.08)",
  lineStrong: "rgba(255,255,255,0.16)",
  glass: "rgba(16,20,28,0.72)",
  glassTint: "rgba(169,192,255,0.05)",
  glassBorder: "rgba(255,255,255,0.14)",
  lime: "#3DDC84",
  limeInk: "#04140A",
  limeSoft: "rgba(61,220,132,0.16)",
  signal: "#D5DCE6",
  amber: "#FFB020",
  amberSoft: "rgba(255,176,32,0.16)",
  danger: "#FF5A52",
  dangerSoft: "#FF8A84",
  onDanger: "#FFFFFF",
  cyan: "#B7C0CC",
  accent: "#A9C0FF",
  accentSoft: "rgba(169,192,255,0.18)",
  shadow: "#000000",
  mapBg: "#10141C",
  scrim: "rgba(0,0,0,0.62)",
  blurTint: "dark",
  statusBar: "light",
  gradient: ["#1A2436", "#07090C", "#0B1018"],
  cardGradient: ["rgba(169,192,255,0.12)", "rgba(255,255,255,0.03)"],
  primary: "#F4F6F8",
  onPrimary: "#0A0C10",
};

/**
 * Harbor glass — warm paper meeting a cool mist, cobalt for links and focus.
 */
export const lightPalette: Palette = {
  bg: "#E7EDF4",
  bgRaised: "#FFFFFF",
  bgSoft: "#DCE4EE",
  chip: "#FFFFFF",
  ink: "#12161C",
  inkMuted: "#5C6570",
  inkFaint: "#8A929C",
  line: "rgba(18,22,28,0.08)",
  lineStrong: "rgba(18,22,28,0.14)",
  glass: "rgba(255,255,255,0.68)",
  glassTint: "rgba(255,255,255,0.38)",
  glassBorder: "rgba(255,255,255,0.86)",
  lime: "#1B7A45",
  limeInk: "#FFFFFF",
  limeSoft: "rgba(27,122,69,0.12)",
  signal: "#2C3440",
  amber: "#C47B12",
  amberSoft: "rgba(196,123,18,0.14)",
  danger: "#E23B32",
  dangerSoft: "#FF6B64",
  onDanger: "#FFFFFF",
  cyan: "#5C6570",
  accent: "#1F4FD8",
  accentSoft: "rgba(31,79,216,0.12)",
  shadow: "rgba(18,28,48,0.16)",
  mapBg: "#D5DEE8",
  scrim: "rgba(18,22,28,0.28)",
  blurTint: "light",
  statusBar: "dark",
  gradient: ["#F6F2EA", "#E7EEF6", "#D5E2F0"],
  cardGradient: ["rgba(255,255,255,0.94)", "rgba(244,247,252,0.72)"],
  primary: "#12161C",
  onPrimary: "#FFFFFF",
};

/** Dark palette for boot screens that render before the provider. */
export const theme = darkPalette;

export const radius = {
  sm: 12,
  md: 16,
  lg: 22,
  xl: 28,
  xxl: 36,
  pill: 999,
};

export const space = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 28,
  xxxl: 36,
};

export const font = {
  display: "Sora_600SemiBold",
  title: "Sora_500Medium",
  body: "Manrope_400Regular",
  medium: "Manrope_500Medium",
  strong: "Manrope_600SemiBold",
};

export const iosWeight: Record<keyof typeof font, TextStyle["fontWeight"]> = {
  display: "600",
  title: "500",
  body: "400",
  medium: "500",
  strong: "600",
};

export function typeface(key: keyof typeof font): TextStyle {
  if (Platform.OS === "ios") {
    return { fontWeight: iosWeight[key] };
  }
  return { fontFamily: font[key] };
}

export const elevation = {
  float: {
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.28,
    shadowRadius: 28,
    elevation: 14,
  } satisfies ViewStyle,
  card: {
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.12,
    shadowRadius: 16,
    elevation: 5,
  } satisfies ViewStyle,
  soft: {
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  } satisfies ViewStyle,
};

export const motion = {
  fast: 180,
  base: 280,
  slow: 420,
  sheet: 480,
};
