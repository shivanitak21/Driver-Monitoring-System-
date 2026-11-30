import { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";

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
import { services } from "@/services/createServices";
import { useRideStore } from "@/stores/useRideStore";
import { useSessionStore } from "@/stores/useSessionStore";
import type { MediaChannel, SafetyAlert } from "@/types/domain";
import { selectionFeedback } from "@/utils/haptics";
import { loadTripAlerts } from "@/utils/tripMedia";
import { readTripScope } from "@/utils/tripScope";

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

function evidenceHref(alert: SafetyAlert, rideKey: string) {
  const q = new URLSearchParams();
  q.set("rideId", rideKey);
  if (alert.clipId) q.set("clipId", alert.clipId);
  q.set("title", alert.title);
  q.set("detail", alert.detail);
  q.set("at", String(alert.at));
  q.set("severity", alert.severity);
  if (alert.channel) q.set("channel", alert.channel);
  return `/evidence/${encodeURIComponent(alert.id)}?${q.toString()}`;
}

export function AlertsScreen() {
  const params = useLocalSearchParams<{
    scope?: string;
    rideId?: string;
    tripId?: string;
    startedAt?: string;
    endedAt?: string;
  }>();
  const scope = readTripScope(params);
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
  const [scopedAlerts, setScopedAlerts] = useState<SafetyAlert[]>([]);
  const [scopedLoading, setScopedLoading] = useState(false);

  const listed = scope.scoped ? scopedAlerts : alerts;
  const openCount = useMemo(() => listed.filter((alert) => !alert.acknowledged).length, [listed]);

  const reloadScoped = useCallback(() => {
    if (!scope.scoped) return;
    setScopedLoading(true);
    setActionError(null);
    void loadTripAlerts(scope.rideId, scope.tripId, scope.startedAt, scope.endedAt)
      .then(setScopedAlerts)
      .catch((error: Error) => {
        setScopedAlerts([]);
        setActionError(error.message || "Could not load this trip");
      })
      .finally(() => setScopedLoading(false));
  }, [scope.endedAt, scope.rideId, scope.scoped, scope.startedAt, scope.tripId]);

  useEffect(() => {
    if (!scope.scoped) return;
    reloadScoped();
  }, [reloadScoped, scope.scoped]);

  useEffect(() => {
    if (!liveMode || scope.scoped) return;
    const id = setInterval(() => {
      void refreshAlerts("all").catch(() => undefined);
    }, 20_000);
    return () => clearInterval(id);
  }, [liveMode, refreshAlerts, scope.scoped]);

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
    if (scope.scoped) {
      reloadScoped();
      return;
    }
    if (!liveMode) return;
    void refreshAlerts("all").catch(() => undefined);
  }, [liveMode, refreshAlerts, reloadScoped, scope.scoped]);

  const acknowledgeOne = (alertId: string) => {
    setActionError(null);
    if (!scope.scoped) {
      void acknowledge(alertId).catch((error: Error) => setActionError(error.message));
      return;
    }
    if (!services.api) return;
    void services.api
      .acknowledgeAlert(alertId)
      .then((alert) => {
        setScopedAlerts((rows) => rows.map((row) => (row.id === alert.id ? alert : row)));
      })
      .catch((error: Error) => setActionError(error.message));
  };

  const acknowledgeListed = () => {
    void selectionFeedback();
    setBusy(true);
    setActionError(null);
    if (!scope.scoped) {
      void acknowledgeAll()
        .catch((error: Error) => setActionError(error.message))
        .finally(() => setBusy(false));
      return;
    }
    if (!services.api) {
      setBusy(false);
      return;
    }
    const open = scopedAlerts.filter((alert) => !alert.acknowledged);
    void (async () => {
      let next = scopedAlerts;
      for (const alert of open) {
        const updated = await services.api!.acknowledgeAlert(alert.id);
        next = next.map((row) => (row.id === updated.id ? updated : row));
      }
      setScopedAlerts(next);
    })()
      .catch((error: Error) => setActionError(error.message))
      .finally(() => setBusy(false));
  };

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
      back={scope.scoped}
      refreshing={scope.scoped ? scopedLoading : refreshing}
      onRefresh={liveMode || scope.scoped ? onRefresh : undefined}
      action={
        canAck ? (
        <Pressable
          onPress={acknowledgeListed}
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
        <ApiStatusBanner onRetry={() => (scope.scoped ? reloadScoped() : void refreshAll())} />
      </View>

      {(actionError || connectionError) && liveMode ? (
        <AppText variant="caption" style={{ color: colors.dangerSoft, marginBottom: 10 }}>
          {actionError || connectionError}
        </AppText>
      ) : null}

      {scope.scoped || passengerName || openCount > 0 ? (
        <View style={styles.who}>
          {!scope.scoped && passengerName ? <Monogram name={passengerName} size={36} /> : null}
          <AppText variant="body" style={{ color: colors.ink, flex: 1 }}>
            {!scope.scoped && passengerName ? `${passengerName} · this ride` : "This ride"}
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
              onAcknowledge={canAck ? () => acknowledgeOne(alert.id) : undefined}
              onEvidence={
                hasAlertClip(alert)
                  ? () =>
                      router.push(
                        scope.scoped && scope.rideId
                          ? evidenceHref(alert, scope.rideId)
                          : `/evidence/${alert.id}`,
                      )
                  : undefined
              }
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
