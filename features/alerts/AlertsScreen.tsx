import { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { router } from "expo-router";

import { AlertTimelineItem } from "@/components/alerts/AlertTimelineItem";
import { Page } from "@/components/layout/Page";
import { Monogram } from "@/components/people/Monogram";
import { ApiStatusBanner } from "@/components/system/ApiStatusBanner";
import { AppText } from "@/components/ui/AppText";
import { Glass } from "@/components/ui/Glass";
import { ScreenState } from "@/components/ui/ScreenState";
import { Segmented } from "@/components/ui/Segmented";
import { useOffline } from "@/components/system/OfflineBanner";
import { timeAgo } from "@/constants/format";
import { hasAlertClip } from "@/utils/alerts";
import type { AlertStatusFilter } from "@/services/api/types";
import { useLiveApiRefresh } from "@/hooks/useLiveApiRefresh";
import { useTheme } from "@/providers/ThemeProvider";
import { useRideStore } from "@/stores/useRideStore";
import { useSessionStore } from "@/stores/useSessionStore";
import type { MediaChannel } from "@/types/domain";
import { selectionFeedback } from "@/utils/haptics";

const statusFilters = [
  { id: "all", label: "All" },
  { id: "open", label: "Open" },
  { id: "caution", label: "Caution" },
  { id: "emergency", label: "Emergency" },
];

const channelFilters = [
  { id: "all", label: "Both" },
  { id: "dms", label: "Driver" },
  { id: "cms", label: "Cabin" },
];

export function AlertsScreen() {
  useLiveApiRefresh("alerts");
  const alerts = useRideStore((state) => state.alerts);
  const passengerName = useRideStore((state) => state.passengerName);
  const acknowledge = useRideStore((state) => state.acknowledge);
  const acknowledgeAll = useRideStore((state) => state.acknowledgeAll);
  const liveMode = useRideStore((state) => state.liveMode);
  const refreshing = useRideStore((state) => state.refreshing);
  const refreshAlerts = useRideStore((state) => state.refreshAlerts);
  const refreshAll = useRideStore((state) => state.refreshAll);
  const connectionError = useRideStore((state) => state.connectionError);
  const offline = useOffline();
  const { colors } = useTheme();
  const role = useSessionStore((state) => state.session?.role);
  const canAck = role === "guardian";
  const [filter, setFilter] = useState<AlertStatusFilter | "open">(liveMode ? "all" : "open");
  const [channel, setChannel] = useState<"all" | MediaChannel>("all");
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const listed = alerts;
  const openCount = useMemo(() => listed.filter((alert) => !alert.acknowledged).length, [listed]);

  useEffect(() => {
    if (!liveMode) return;
    const id = setInterval(() => {
      void refreshAlerts("all").catch(() => undefined);
    }, 20_000);
    return () => clearInterval(id);
  }, [liveMode, refreshAlerts]);

  const visible = useMemo(() => {
    const filtered = listed.filter((alert) => {
      if (channel !== "all" && alert.channel !== channel) return false;
      if (filter === "open") return !alert.acknowledged;
      if (filter === "caution") return alert.severity === "medium" || alert.severity === "low" || alert.severity === "info";
      if (filter === "emergency") return alert.severity === "high" || alert.severity === "critical";
      return true;
    });
    return [...filtered].sort((a, b) => b.at - a.at);
  }, [channel, filter, listed]);

  const onRefresh = useCallback(() => {
    if (!liveMode) return;
    void refreshAlerts("all").catch(() => undefined);
  }, [liveMode, refreshAlerts]);

  const onFilterChange = (id: string) => {
    setFilter(id as AlertStatusFilter | "open");
  };

  const onChannelChange = (id: string) => {
    setChannel(id as "all" | MediaChannel);
  };

  return (
    <Page
      title="Alerts"
      subtitle={listed.length > 0 ? "This ride" : "Nothing waiting"}
      refreshing={refreshing}
      onRefresh={liveMode ? onRefresh : undefined}
      action={
        canAck ? (
        <Pressable
          onPress={() => {
            void selectionFeedback();
            setBusy(true);
            setActionError(null);
            void acknowledgeAll()
              .catch((error: Error) => setActionError(error.message))
              .finally(() => setBusy(false));
          }}
          accessibilityRole="button"
          hitSlop={8}
          disabled={busy || openCount === 0}
            style={[
            styles.clear,
            {
              backgroundColor: colors.bgSoft,
              opacity: busy || openCount === 0 ? 0.55 : 1,
            },
          ]}
        >
          <AppText variant="caption" style={{ color: openCount === 0 ? colors.inkFaint : colors.ink }}>
            Clear
          </AppText>
        </Pressable>
        ) : null
      }
    >
      {offline ? (
        <View style={styles.offline}>
          <ScreenState kind="offline" title="Alerts are on this phone" body="The list stays available without a connection." />
        </View>
      ) : null}

      <View style={styles.banner}>
        <ApiStatusBanner onRetry={() => void refreshAll()} />
      </View>

      {(actionError || connectionError) && liveMode ? (
        <AppText variant="caption" style={{ color: colors.dangerSoft, marginBottom: 10 }}>
          {actionError || connectionError}
        </AppText>
      ) : null}

      {passengerName || openCount > 0 ? (
        <View style={styles.who}>
          {passengerName ? <Monogram name={passengerName} size={36} /> : null}
          <AppText variant="body" style={{ color: colors.ink, flex: 1 }}>
            {passengerName ? `${passengerName} · this ride` : "This ride"}
          </AppText>
          {openCount > 0 ? (
            <AppText variant="strong" style={{ color: colors.danger }}>
              {openCount} open
            </AppText>
          ) : (
            <AppText variant="caption">{listed.length} logged</AppText>
          )}
        </View>
      ) : null}

      <Glass variant="card" radius={20} style={{ marginBottom: 12 }}>
        <View style={styles.filterBlock}>
          <Segmented items={statusFilters} value={filter} onChange={onFilterChange} />
          <View style={{ height: 10 }} />
          <Segmented items={channelFilters} value={channel} onChange={onChannelChange} />
        </View>
      </Glass>

      {visible.length === 0 ? (
        <ScreenState
          kind="empty"
          title={liveMode ? "No alerts from the API" : "Nothing here"}
          body={
            liveMode
              ? filter === "all" && channel === "all"
                ? "Safety events for this ride show up here. A clip can take about half a minute."
                : "Nothing matches these filters."
              : "Open events show up as the ride continues."
          }
          actionLabel={filter === "all" && channel === "all" ? undefined : "Show all"}
          onAction={
            filter === "all" && channel === "all"
              ? undefined
              : () => {
                  onFilterChange("all");
                  onChannelChange("all");
                }
          }
        />
      ) : (
        <View style={styles.list}>
          {visible.map((alert, index) => (
            <AlertTimelineItem
              key={alert.id}
              alert={alert}
              timeLabel={timeAgo(alert.at)}
              showLine={index < visible.length - 1}
              onAcknowledge={
                canAck
                  ? () => {
                      setActionError(null);
                      void acknowledge(alert.id).catch((error: Error) => setActionError(error.message));
                    }
                  : undefined
              }
              onEvidence={hasAlertClip(alert) ? () => router.push(`/evidence/${alert.id}`) : undefined}
            />
          ))}
        </View>
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  offline: { marginBottom: 8 },
  banner: { marginBottom: 10 },
  who: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 14,
  },
  filterBlock: { padding: 10 },
  list: { gap: 10 },
  clear: {
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
});
