import { useEffect, useMemo } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { router } from "expo-router";

import { Page } from "@/components/layout/Page";
import { MapErrorBoundary } from "@/components/map/MapErrorBoundary";
import { RideMap } from "@/components/map/RideMap";
import { cameraReading, readingTone } from "@/components/media/StreamReading";
import { Monogram } from "@/components/people/Monogram";
import { ApiStatusBanner } from "@/components/system/ApiStatusBanner";
import { StatusChip } from "@/components/system/StatusChip";
import { AppText } from "@/components/ui/AppText";
import { Button } from "@/components/ui/Button";
import { Bell, ChevronRight, Spark } from "@/components/ui/icons";
import { ScoreRing } from "@/components/ui/ScoreRing";
import { ScreenState } from "@/components/ui/ScreenState";
import { rideDate, timeAgo } from "@/constants/format";
import { driverStateLabel, formatSpeed, liveMapGeometry } from "@/constants/liveMap";
import { elevation } from "@/constants/theme";
import { rideDuration } from "@/features/home/people";
import { useLiveApiRefresh } from "@/hooks/useLiveApiRefresh";
import { useTheme } from "@/providers/ThemeProvider";
import { useRideStore } from "@/stores/useRideStore";
import { useSessionStore } from "@/stores/useSessionStore";
import { historyTripKey, type HistoryRide } from "@/types/domain";
import { selectionFeedback } from "@/utils/haptics";

function openRide(trip: HistoryRide) {
  const qs = trip.startedAt != null ? `?startedAt=${encodeURIComponent(String(trip.startedAt))}` : "";
  router.push(`/trip/${trip.id}${qs}`);
}

export function GuardianHome() {
  useLiveApiRefresh("all");
  const { colors } = useTheme();
  const firstName = (useSessionStore((state) => state.session?.name) || "there").split(" ")[0];
  const passengers = useRideStore((state) => state.passengers);
  const history = useRideStore((state) => state.history);
  const tripId = useRideStore((state) => state.tripId);
  const rideId = useRideStore((state) => state.rideId);
  const openTrip = useRideStore((state) => state.openTrip);
  const refreshAll = useRideStore((state) => state.refreshAll);
  const refreshing = useRideStore((state) => state.refreshing);
  const booting = useRideStore((state) => state.booting);
  const deviceState = useRideStore((state) => state.deviceState);
  const safetyStatus = useRideStore((state) => state.safetyStatus);
  const driverState = useRideStore((state) => state.driverState);
  const rideStatus = useRideStore((state) => state.rideStatus);
  const startedAt = useRideStore((state) => state.startedAt);
  const position = useRideStore((state) => state.position);
  const positionFromApi = useRideStore((state) => state.positionFromApi);
  const heading = useRideStore((state) => state.heading);
  const trail = useRideStore((state) => state.trail);
  const route = useRideStore((state) => state.route);
  const speedKmh = useRideStore((state) => state.speedKmh);
  const alerts = useRideStore((state) => state.alerts);
  const analysis = useRideStore((state) => state.analysis);

  const active = useMemo(
    () => history.find((trip) => trip.status === "active") ?? null,
    [history],
  );
  const past = useMemo(
    () => history.filter((trip) => trip.status !== "active"),
    [history],
  );
  const watching = Boolean(
    active &&
      (active.id === tripId || active.id === rideId || active.rideId === rideId || active.rideId === tripId),
  );

  useEffect(() => {
    if (!active || active.id === tripId) return;
    void openTrip(active.id).catch(() => undefined);
  }, [active, openTrip, tripId]);

  const mapPosition =
    watching && positionFromApi && Number.isFinite(position.latitude) && Number.isFinite(position.longitude)
      ? position
      : null;
  const geo = mapPosition ? liveMapGeometry(mapPosition, route.length > 1 ? route : trail) : null;
  const live = watching && rideStatus !== "ended" && deviceState === "online";
  const safety = watching ? safetyStatus : active?.safetyStatus ?? "safe";
  const openAlerts = useMemo(
    () => alerts.filter((alert) => !alert.acknowledged).sort((a, b) => b.at - a.at),
    [alerts],
  );
  const sceneLine = useMemo(() => {
    const sides = [
      { text: cameraReading(analysis?.dms), tone: readingTone(analysis?.dms), where: "Driver" },
      { text: cameraReading(analysis?.cms), tone: readingTone(analysis?.cms), where: "Cabin" },
    ].filter((side): side is { text: string; tone: ReturnType<typeof readingTone>; where: string } => Boolean(side.text));
    const rank = { danger: 3, caution: 2, ok: 1, plain: 0 };
    sides.sort((a, b) => rank[b.tone] - rank[a.tone]);
    const lead = sides[0];
    return lead ? `${lead.where}: ${lead.text}` : null;
  }, [analysis]);

  return (
    <Page
      title="Home"
      subtitle={firstName}
      refreshing={refreshing}
      onRefresh={() => void refreshAll().catch(() => undefined)}
    >
      <ApiStatusBanner onRetry={() => void refreshAll().catch(() => undefined)} />

      {passengers.length > 0 ? (
        <Pressable
          onPress={() => {
            void selectionFeedback();
            router.push("/guardians");
          }}
          style={[styles.banner, { backgroundColor: colors.accentSoft }]}
        >
          <AppText variant="caption" style={{ color: colors.accent, flex: 1 }}>
            Linked to {passengers.length} {passengers.length === 1 ? "passenger" : "passengers"} by your phone number.
          </AppText>
          <ChevronRight size={16} color={colors.accent} strokeWidth={2} />
        </Pressable>
      ) : null}

      {booting && history.length === 0 ? <ScreenState kind="loading" title="Loading rides" /> : null}

      {!booting && history.length === 0 ? (
        <ScreenState
          kind="empty"
          title="No trips yet"
          body="Ask your passenger to add this number in their app."
        />
      ) : null}

      {active ? (
        <View style={styles.block}>
          <AppText variant="label" style={[styles.kicker, { color: colors.inkFaint }]}>
            Now
          </AppText>
          <View style={[styles.now, elevation.card, { backgroundColor: colors.bgRaised, shadowColor: colors.shadow }]}>
            {geo && mapPosition ? (
              <View style={[styles.map, { backgroundColor: colors.mapBg }]}>
                <MapErrorBoundary>
                  <RideMap
                    route={geo.route}
                    trail={geo.trail}
                    position={mapPosition}
                    heading={heading}
                    destination={geo.destination}
                    origin={geo.origin}
                    follow={false}
                    deviceFix={null}
                    onPan={() => undefined}
                    onPressVehicle={() => openRide(active)}
                  />
                </MapErrorBoundary>
              </View>
            ) : null}
            <View style={styles.nowBody}>
              <View style={styles.person}>
                <Monogram name={active.passenger || "Passenger"} size={46} />
                <View style={styles.flex}>
                  <AppText variant="strong">{active.passenger || "Passenger"}</AppText>
                  <AppText variant="caption" style={{ color: colors.inkMuted }}>
                    On a ride · {rideDuration(watching ? startedAt : active.startedAt, null)} so far
                    {watching && speedKmh != null ? ` · ${formatSpeed(speedKmh)}` : ""}
                  </AppText>
                </View>
                <StatusChip label={live ? "Live" : "On ride"} tone={safety === "emergency" ? "danger" : "ok"} />
              </View>
              <View style={styles.chips}>
                <StatusChip
                  label={safety === "safe" ? "Safe" : safety === "caution" ? "Caution" : "Emergency"}
                  tone={safety === "emergency" ? "danger" : safety === "caution" ? "warn" : "ok"}
                />
                {watching ? (
                  <StatusChip
                    label={driverStateLabel(driverState)}
                    tone={driverState === "attentive" ? "ok" : driverState === "unavailable" ? "muted" : "warn"}
                  />
                ) : null}
                <StatusChip
                  label={watching && deviceState === "online" ? "Online" : "Offline"}
                  tone={watching && deviceState === "online" ? "ok" : "muted"}
                />
              </View>
              {watching && sceneLine ? (
                <View style={[styles.scene, { backgroundColor: colors.bgSoft }]}>
                  <Spark size={14} color={colors.accent} strokeWidth={1.8} />
                  <AppText variant="caption" style={{ color: colors.ink, flex: 1 }}>
                    {sceneLine}
                  </AppText>
                </View>
              ) : null}
              {watching && openAlerts[0] ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    void selectionFeedback();
                    router.push("/alerts");
                  }}
                  style={[styles.alertRow, { backgroundColor: "rgba(226,59,50,0.08)" }]}
                >
                  <Bell size={16} color={colors.danger} strokeWidth={1.8} />
                  <View style={styles.flex}>
                    <AppText variant="strong" numberOfLines={1}>
                      {openAlerts[0].title}
                    </AppText>
                    <AppText variant="caption">
                      {openAlerts.length} open · {timeAgo(openAlerts[0].at)}
                    </AppText>
                  </View>
                  <ChevronRight size={16} color={colors.danger} strokeWidth={2} />
                </Pressable>
              ) : null}
              <Button label="Open ride" onPress={() => openRide(active)} />
            </View>
          </View>
        </View>
      ) : null}

      {past.length > 0 ? (
        <View style={styles.block}>
          <AppText variant="label" style={[styles.kicker, { color: colors.inkFaint }]}>
            Rides
          </AppText>
          <View style={[styles.list, { backgroundColor: colors.bgRaised }]}>
            {past.map((trip, index) => (
              <Pressable
                key={historyTripKey(trip)}
                onPress={() => {
                  void selectionFeedback();
                  openRide(trip);
                }}
                style={[
                  styles.row,
                  index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
                ]}
              >
                <Monogram name={trip.passenger || "Passenger"} size={40} />
                <View style={styles.flex}>
                  <AppText variant="strong">{trip.passenger || "Passenger"}</AppText>
                  <AppText variant="caption" style={{ color: colors.inkMuted }}>
                    {trip.startedAt ? rideDate(trip.startedAt) : "Ride"} · ended
                  </AppText>
                  <View style={styles.chips}>
                    <StatusChip
                      label={trip.safetyStatus === "safe" ? "Safe" : trip.safetyStatus === "caution" ? "Caution" : "Emergency"}
                      tone={trip.safetyStatus === "emergency" ? "danger" : trip.safetyStatus === "caution" ? "warn" : "ok"}
                    />
                    <AppText variant="caption" style={{ color: colors.inkMuted }}>
                      {trip.alertCount} {trip.alertCount === 1 ? "alert" : "alerts"}
                    </AppText>
                  </View>
                </View>
                <ScoreRing index={trip.score} status={trip.safetyStatus} size={44} />
                <ChevronRight size={16} color={colors.inkFaint} strokeWidth={2} />
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}
    </Page>
  );
}

const styles = StyleSheet.create({
  banner: {
    minHeight: 44,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 18,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  block: { marginBottom: 22, gap: 8 },
  kicker: { marginLeft: 4, letterSpacing: 0.4, textTransform: "uppercase", fontSize: 12 },
  now: { borderRadius: 22, overflow: "hidden" },
  map: { height: 168 },
  nowBody: { padding: 14, gap: 12 },
  person: { flexDirection: "row", alignItems: "center", gap: 12 },
  flex: { flex: 1, gap: 3 },
  chips: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  scene: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  alertRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  list: { borderRadius: 22, overflow: "hidden" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    minHeight: 76,
  },
});
