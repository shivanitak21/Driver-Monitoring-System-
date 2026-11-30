import { View } from "react-native";

import { AppText } from "@/components/ui/AppText";
import { useTheme } from "@/providers/ThemeProvider";

type Tone = "ok" | "warn" | "danger" | "muted";

/** Soft monochrome chips — color only for true danger. */
export function StatusChip({ label, tone = "muted" }: { label: string; tone?: Tone }) {
  const { colors } = useTheme();
  const color =
    tone === "danger"
      ? colors.danger
      : tone === "ok"
        ? colors.lime
        : tone === "warn"
          ? colors.amber
          : colors.inkMuted;
  const background =
    tone === "danger"
      ? "rgba(255,59,48,0.12)"
      : tone === "ok"
        ? colors.limeSoft
        : tone === "warn"
          ? colors.amberSoft
          : colors.bgRaised;

  return (
    <View
      style={{
        alignSelf: "flex-start",
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 6,
        backgroundColor: background,
      }}
    >
      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: color }} />
      <AppText variant="caption" style={{ color, fontSize: 13 }}>
        {label}
      </AppText>
    </View>
  );
}
