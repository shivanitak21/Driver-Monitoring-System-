import type { ComponentType } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { AppText } from "@/components/ui/AppText";
import {
  Bell,
  Car,
  Check,
  Eye,
  Phone,
  Play,
  Route,
  Spark,
  Users,
  type IconProps,
} from "@/components/ui/icons";
import { elevation } from "@/constants/theme";
import { useTheme } from "@/providers/ThemeProvider";
import type { AlertKind, SafetyAlert, Severity } from "@/types/domain";
import { alertDescription, cameraLabel, hasAlertClip } from "@/utils/alerts";
import { selectionFeedback } from "@/utils/haptics";

type Props = {
  alert: SafetyAlert;
  timeLabel: string;
  showLine: boolean;
  onAcknowledge?: () => void;
  onEvidence?: () => void;
};

const KIND_ICON: Record<AlertKind, ComponentType<IconProps>> = {
  distraction: Phone,
  drowsiness: Eye,
  sos: Bell,
  seat_occupancy: Users,
  suspicious_activity: Spark,
  harsh_braking: Car,
  route_deviation: Route,
};

function severityWord(severity: Severity) {
  return severity.charAt(0).toUpperCase() + severity.slice(1);
}

export function AlertTimelineItem({ alert, timeLabel, showLine: _showLine, onAcknowledge, onEvidence }: Props) {
  const { colors } = useTheme();
  const urgent = alert.severity === "critical" || alert.severity === "high";
  const caution = alert.severity === "medium";
  const tone = urgent ? colors.danger : caution ? colors.amber : colors.inkMuted;
  const well = urgent ? "rgba(226,59,50,0.12)" : caution ? colors.amberSoft : colors.bgSoft;
  const Icon = KIND_ICON[alert.kind] ?? Bell;
  const channel = cameraLabel(alert.channel);
  const description = alertDescription(alert);
  const clipReady = hasAlertClip(alert);

  return (
    <View
      testID={`alert-${alert.kind}`}
      style={[
        styles.card,
        elevation.soft,
        { backgroundColor: colors.bgRaised, shadowColor: colors.shadow, opacity: alert.acknowledged ? 0.78 : 1 },
      ]}
    >
      <View style={styles.head}>
        <View style={[styles.well, { backgroundColor: well }]}>
          <Icon size={18} color={tone} strokeWidth={1.8} />
        </View>
        <View style={styles.titleBlock}>
          <AppText variant="strong" numberOfLines={2}>
            {alert.title}
          </AppText>
          <AppText variant="caption">
            {timeLabel}
            {channel ? ` · ${channel}` : ""}
          </AppText>
        </View>
      </View>

      <AppText variant="body" style={{ color: colors.ink }}>
        {description}
      </AppText>

      <View style={styles.chips}>
        <Chip label={severityWord(alert.severity)} color={tone} background={well} />
        <Chip
          label={alert.acknowledged ? "Acknowledged" : "Open"}
          color={alert.acknowledged ? colors.lime : colors.ink}
          background={alert.acknowledged ? colors.limeSoft : colors.bgSoft}
        />
        <Chip
          label={clipReady ? "Clip ready" : "Clip on the way"}
          color={clipReady ? colors.accent : colors.inkMuted}
          background={clipReady ? colors.accentSoft : colors.bgSoft}
        />
      </View>

      {alert.confidence != null && Number.isFinite(alert.confidence) ? (
        <AppText variant="caption">
          Model confidence {Math.round(alert.confidence * 100)}%
        </AppText>
      ) : null}

      {!alert.acknowledged && onAcknowledge ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Acknowledge"
          onPress={() => {
            void selectionFeedback();
            onAcknowledge();
          }}
          style={[styles.primary, { backgroundColor: colors.primary }]}
        >
          <Check size={16} color={colors.onPrimary} strokeWidth={2.2} />
          <AppText variant="strong" style={{ color: colors.onPrimary }}>
            Acknowledge
          </AppText>
        </Pressable>
      ) : null}

      {onEvidence ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Play clip"
          onPress={() => {
            void selectionFeedback();
            onEvidence();
          }}
          style={[styles.secondary, { backgroundColor: colors.accentSoft }]}
        >
          <Play size={14} color={colors.accent} strokeWidth={1.8} />
          <AppText variant="strong" style={{ color: colors.accent }}>
            Play clip
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

function Chip({ label, color, background }: { label: string; color: string; background: string }) {
  return (
    <View style={[styles.chip, { backgroundColor: background }]}>
      <AppText variant="caption" style={{ color, fontSize: 12 }}>
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 22,
    paddingHorizontal: 14,
    paddingVertical: 14,
    gap: 10,
  },
  head: { flexDirection: "row", alignItems: "center", gap: 12 },
  well: {
    width: 40,
    height: 40,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  titleBlock: { flex: 1, gap: 2 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 4 },
  primary: {
    minHeight: 46,
    borderRadius: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  secondary: {
    minHeight: 44,
    borderRadius: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
});
