import { StyleSheet, View } from "react-native";

import { Glass } from "@/components/ui/Glass";
import { AppText } from "@/components/ui/AppText";
import { Eye, Spark, Users } from "@/components/ui/icons";
import { clock } from "@/constants/format";
import { cameraReading, readingTone, type ReadingTone } from "@/components/media/StreamReading";
import { useTheme } from "@/providers/ThemeProvider";
import { useRideStore } from "@/stores/useRideStore";
import type { AnalysisSide } from "@/types/domain";

function observationLines(observations: Record<string, unknown> | undefined) {
  if (!observations) return [];
  const lines: string[] = [];
  for (const [key, value] of Object.entries(observations)) {
    if (value == null || value === "") continue;
    if (typeof value !== "string" && typeof value !== "number" && typeof value !== "boolean") continue;
    const label = key
      .replace(/_/g, " ")
      .replace(/([a-z])([A-Z])/g, "$1 $2")
      .replace(/\b\w/g, (letter) => letter.toUpperCase());
    lines.push(`${label}: ${String(value)}`);
  }
  return lines.slice(0, 3);
}

function toneColor(tone: ReadingTone, colors: ReturnType<typeof useTheme>["colors"]) {
  if (tone === "danger") return colors.danger;
  if (tone === "caution") return colors.amber;
  if (tone === "ok") return colors.lime;
  return colors.accent;
}

function Side({
  title,
  side,
  icon,
  compact,
}: {
  title: string;
  side: AnalysisSide | null | undefined;
  icon: "driver" | "cabin";
  compact?: boolean;
}) {
  const { colors } = useTheme();
  const text = cameraReading(side);
  const hazards = (side?.hazards ?? []).map((item) => item.trim()).filter(Boolean);
  const notes = observationLines(side?.observations);
  if (!side || (!text && hazards.length === 0 && notes.length === 0)) {
    return (
      <View style={styles.side}>
        <Well icon={icon} tone="plain" />
        <View style={styles.copy}>
          <AppText variant="strong">{title}</AppText>
          <AppText variant="caption">No reading yet.</AppText>
        </View>
      </View>
    );
  }
  const tone = readingTone(side);
  const color = toneColor(tone, colors);
  const meta = [
    Number.isFinite(side.confidence) && side.confidence > 0 ? `${Math.round(side.confidence * 100)}%` : null,
    side.at ? clock(side.at) : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <View style={styles.side}>
      <Well icon={icon} tone={tone} />
      <View style={styles.copy}>
        <AppText variant="caption" style={{ color }}>
          {title}
        </AppText>
        <AppText variant="body" style={{ color: colors.ink, fontSize: 15, lineHeight: 21 }}>
          {text || hazards.join(", ")}
        </AppText>
        {meta ? <AppText variant="caption">{meta}</AppText> : null}
        {!compact && hazards.length > 0 && text ? (
          <View style={styles.hazards}>
            {hazards.slice(0, 3).map((hazard) => (
              <View key={hazard} style={[styles.hazard, { backgroundColor: colors.amberSoft }]}>
                <AppText variant="caption" style={{ color: colors.amber, fontSize: 12 }}>
                  {hazard}
                </AppText>
              </View>
            ))}
          </View>
        ) : null}
        {!compact && notes.length > 0 ? (
          <AppText variant="caption" style={{ color: colors.inkFaint }}>
            {notes.join(" · ")}
          </AppText>
        ) : null}
      </View>
    </View>
  );
}

function Well({ icon, tone }: { icon: "driver" | "cabin"; tone: ReadingTone }) {
  const { colors } = useTheme();
  const color = toneColor(tone, colors);
  const Icon = icon === "driver" ? Eye : Users;
  return (
    <View style={[styles.well, { backgroundColor: tone === "plain" ? colors.bgSoft : `${color}22` }]}>
      <Icon size={16} color={color} strokeWidth={1.8} />
    </View>
  );
}

/** Vision-model reading for the open ride. Same payload the live socket and analysis endpoint send. */
export function ScenePanel({ compact = false }: { compact?: boolean }) {
  const { colors } = useTheme();
  const analysis = useRideStore((state) => state.analysis);
  const analysisError = useRideStore((state) => state.analysisError);
  const ended = useRideStore((state) => state.rideStatus) === "ended";

  return (
    <View style={styles.block}>
      <View style={styles.head}>
        <AppText variant="label">Scene</AppText>
        <View style={styles.live}>
          <Spark size={12} color={ended ? colors.inkFaint : colors.accent} strokeWidth={1.8} />
          <AppText variant="caption" style={{ color: ended ? colors.inkFaint : colors.accent }}>
            {ended ? "Last reading" : "Live analysis"}
          </AppText>
        </View>
      </View>
      <Glass radius={22}>
        <View style={styles.body}>
          {analysisError ? (
            <AppText variant="caption" style={{ color: colors.danger }}>
              {analysisError}
            </AppText>
          ) : null}
          <Side title="Driver" side={analysis?.dms} icon="driver" compact={compact} />
          <View style={[styles.rule, { backgroundColor: colors.line }]} />
          <Side title="Cabin" side={analysis?.cms} icon="cabin" compact={compact} />
        </View>
      </Glass>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: 8 },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 4 },
  live: { flexDirection: "row", alignItems: "center", gap: 4 },
  body: { paddingHorizontal: 14, paddingVertical: 12, gap: 12 },
  side: { flexDirection: "row", gap: 12, alignItems: "flex-start" },
  copy: { flex: 1, gap: 3 },
  well: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 2,
  },
  hazards: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 2 },
  hazard: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 },
  rule: { height: StyleSheet.hairlineWidth },
});
