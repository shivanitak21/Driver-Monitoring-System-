import { useEffect, useMemo, useRef, useState } from "react";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { router } from "expo-router";
import { Navigation } from "@/components/ui/icons";

import { Page } from "@/components/layout/Page";
import { MapErrorBoundary } from "@/components/map/MapErrorBoundary";
import { RideMap } from "@/components/map/RideMap";
import { LiveStill } from "@/components/media/LiveStill";
import { PassengerStrip } from "@/components/people/PassengerStrip";
import { ApiStatusBanner } from "@/components/system/ApiStatusBanner";
import { StatusChip } from "@/components/system/StatusChip";
import { AppText } from "@/components/ui/AppText";
import { Button } from "@/components/ui/Button";
import { ScreenState } from "@/components/ui/ScreenState";
import { clock } from "@/constants/format";
import { formatSpeed, liveMapGeometry } from "@/constants/liveMap";
import { useLiveApiRefresh } from "@/hooks/useLiveApiRefresh";
import { useTheme } from "@/providers/ThemeProvider";
import { useRideStore } from "@/stores/useRideStore";
import { alertDescription } from "@/utils/alerts";
import { familyPeople, presenceOf, presenceTone, rideDuration, type FamilyPerson } from "@/features/home/people";

export function GuardianHome() {
  useLiveApiRefresh("all");
  const { colors } = useTheme();
  const { height: windowHeight } = useWindowDimensions();
  const mapHeight = Math.min(560, Math.max(420, Math.round(windowHeight * 0.52)));
  const passengers = useRideStore((state) => state.passengers);
  const history = useRideStore((state) => state.history);
  const tripId = useRideStore((state) => state.tripId);
  const rideId = useRideStore((state) => state.rideId);
  const openTrip = useRideStore((state) => state.openTrip);
  const refreshAll = useRideStore((state) => state.refreshAll);
  const refreshing = useRideStore((state) => state.refreshing);
  const booting = useRideStore((state) => state.booting);
  const publisherOnline = useRideStore((state) => state.publisherOnline);
  const deviceState = useRideStore((state) => state.deviceState);
  const safetyStatus = useRideStore((state) => state.safetyStatus);
  const rideStatus = useRideStore((state) => state.rideStatus);
  const startedAt = useRideStore((state) => state.startedAt);
  const driverName = useRideStore((state) => state.driverName);
  const position = useRideStore((state) => state.position);
  const positionFromApi = useRideStore((state) => state.positionFromApi);
  const heading = useRideStore((state) => state.heading);
  const trail = useRideStore((state) => state.trail);
  const route = useRideStore((state) => state.route);
  const frameCms = useRideStore((state) => state.frameCms);
  const frameDms = useRideStore((state) => state.frameDms);
  const refreshFrames = useRideStore((state) => state.refreshFrames);
  const refreshAlerts = useRideStore((state) => state.refreshAlerts);
  const alerts = useRideStore((state) => state.alerts);
  const speedKmh = useRideStore((state) => state.speedKmh);
  const deviceId = useRideStore((state) => state.deviceId);
  const passengerName = useRideStore((state) => state.passengerName);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [follow, setFollow] = useState(true);
  const [rideOpen, setRideOpen] = useState(false);
  const [pageScroll, setPageScroll] = useState(true);
  const pickedByHand = useRef(false);

  const people = useMemo(() => familyPeople(passengers, history), [passengers, history]);
  const selected = people.find((person) => person.id === selectedId) ?? people[0] ?? null;
  const watching = Boolean(
    selected?.trip &&
      (selected.trip.id === tripId ||
        selected.trip.id === rideId ||
        selected.trip.rideId === rideId ||
        selected.trip.rideId === tripId),
  );
  const presence = presenceOf(selected, {
    tripId: watching ? selected?.trip?.id ?? tripId : null,
    publisherOnline,
    deviceState,
    safetyStatus,
    rideEnded: selected?.trip?.status === "ended" || (watching && rideStatus === "ended"),
  });
  const safety = watching ? safetyStatus : selected?.trip?.safetyStatus ?? null;
  const active = watching && rideStatus !== "ended" && selected?.trip?.status === "active";
  const live = presence === "Live";

  useEffect(() => {
    if (people.length === 0 || pickedByHand.current) return;
    const activePerson = people.find((person) => person.trip?.status === "active") ?? people[0];
    if (!activePerson || activePerson.id === selectedId) return;
    setSelectedId(activePerson.id);
    if (activePerson.trip?.status === "active" && activePerson.trip.id !== tripId) {
      void openTrip(activePerson.trip.id).catch(() => undefined);
    }
  }, [people, selectedId, tripId, openTrip]);

  useEffect(() => {
    if (!watching || rideStatus === "ended") return;
    void refreshAlerts("all").catch(() => undefined);
    const id = setInterval(() => {
      void refreshAlerts("all").catch(() => undefined);
    }, 4000);
    return () => clearInterval(id);
  }, [refreshAlerts, rideStatus, watching]);

  useEffect(() => {
    if (!active) return;
    void refreshFrames();
    const id = setInterval(() => {
      void refreshFrames();
    }, 4000);
    return () => clearInterval(id);
  }, [active, refreshFrames]);

  const choose = (person: FamilyPerson) => {
    pickedByHand.current = true;
    setSelectedId(person.id);
    if (person.trip && person.trip.id !== tripId) void openTrip(person.trip.id).catch(() => undefined);
  };

  const mapPosition =
    watching && positionFromApi && Number.isFinite(position.latitude) && Number.isFinite(position.longitude)
      ? position
      : null;
  const geo = mapPosition ? liveMapGeometry(mapPosition, route.length > 1 ? route : trail) : null;
  const duration = rideDuration(
    watching ? startedAt : selected?.trip?.startedAt ?? null,
    watching && rideStatus === "ended" ? Date.now() : selected?.trip?.endedAt ?? null,
  );

  return (
    <Page
      title="Home"
      subtitle={selected ? selected.name : "Family rides"}
      refreshing={refreshing}
      onRefresh={() => void refreshAll().catch(() => undefined)}
      scrollEnabled={pageScroll}
    >
      <ApiStatusBanner onRetry={() => void refreshAll().catch(() => undefined)} />
      {booting && people.length === 0 ? <ScreenState kind="loading" title="Loading your family" /> : null}
      {!booting && people.length === 0 ? (
        <ScreenState
          kind="empty"
          title="No one to follow yet"
          body="Ask your passenger to add this number in their app."
        />
      ) : null}

      <PassengerStrip people={people} selectedId={selected?.id ?? null} onSelect={choose} />

      {selected ? (
        <View style={styles.stack}>
          <View style={[styles.card, cardShadow(colors.shadow), { backgroundColor: colors.bgRaised }]}>
            <View style={styles.row}>
              <StatusChip label={presence} tone={presenceTone(presence, safety)} />
              {safety === "emergency" ? <StatusChip label="Needs attention" tone="danger" /> : null}
              {safety === "caution" ? <StatusChip label="Check in" tone="warn" /> : null}
            </View>
            <AppText variant="title" style={{ fontSize: 22, lineHeight: 28 }}>
              {active ? "On a ride" : selected.trip ? "Last ride" : "No ride yet"}
            </AppText>
            <AppText variant="body" style={{ color: colors.inkMuted }}>
              {duration === "—" ? "Duration appears when a ride starts." : active ? `${duration} so far` : duration}
              {driverName ? ` · ${driverName}` : ""}
            </AppText>
            {live ? (
              <AppText variant="caption" style={{ color: colors.lime }}>
                Cabin camera is live.
              </AppText>
            ) : null}
          </View>

          {active ? (
            <View style={[styles.still, { backgroundColor: colors.bgRaised }]}>
              <LiveStill frame={frameCms ?? frameDms} label={frameCms ? "Cabin" : "Driver"} height={220} reloadToken={frameCms?.at ?? frameDms?.at} />
              <View style={styles.stillAction}>
                <Button label="Live monitor" onPress={() => router.push("/cabin")} />
              </View>
            </View>
          ) : null}

          {mapPosition && geo ? (
            <View
              style={[styles.map, cardShadow(colors.shadow), { backgroundColor: colors.mapBg, height: mapHeight }]}
              onTouchStart={() => setPageScroll(false)}
              onTouchEnd={() => setPageScroll(true)}
              onTouchCancel={() => setPageScroll(true)}
            >
              <View style={styles.mapFill}>
                <MapErrorBoundary>
                  <RideMap
                    route={geo.route}
                    trail={geo.trail}
                    position={mapPosition}
                    heading={heading}
                    follow={follow}
                    deviceFix={null}
                    onPan={() => setFollow(false)}
                    onPressVehicle={() => setRideOpen(true)}
                  />
                </MapErrorBoundary>
              </View>
            </View>
          ) : (
            <View style={[styles.quiet, { backgroundColor: colors.bgRaised }]}>
              <AppText variant="strong">Location</AppText>
              <AppText variant="body" style={{ color: colors.inkMuted }}>
                {active ? "Waiting for the first location from this ride." : "Location shows while they are on a ride."}
              </AppText>
            </View>
          )}

          {watching ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Ride and vehicle details"
              onPress={() => setRideOpen((open) => !open)}
              style={[styles.navRow, { backgroundColor: colors.bgRaised }]}
            >
              <Navigation size={18} color={colors.ink} strokeWidth={1.75} />
              <AppText variant="strong">Ride and vehicle</AppText>
            </Pressable>
          ) : null}

          {rideOpen && watching ? (
            <View style={[styles.card, { backgroundColor: colors.bgRaised }]}>
              <View style={styles.row}>
                <AppText variant="strong">Ride and vehicle</AppText>
                <Pressable onPress={() => setRideOpen(false)} hitSlop={8}>
                  <AppText variant="caption">Close</AppText>
                </Pressable>
              </View>
              <AppText variant="title" style={{ fontSize: 22, lineHeight: 28 }}>
                {passengerName || selected?.name || "Passenger"}
              </AppText>
              <AppText variant="body" style={{ color: colors.inkMuted }}>
                {active ? "On a ride" : "Last ride"}
                {duration !== "—" ? ` · ${duration}` : ""}
                {driverName ? ` · ${driverName}` : ""}
              </AppText>
              <AppText variant="body" style={{ color: colors.inkMuted }}>
                {formatSpeed(speedKmh)}
                {deviceState ? ` · ${deviceState === "online" ? "Online" : deviceState}` : ""}
                {deviceId ? ` · ${deviceId}` : ""}
              </AppText>
              {deviceId ? (
                <Button label="Vehicle details" tone="ghost" onPress={() => router.push(`/vehicle/${deviceId}`)} />
              ) : null}
            </View>
          ) : null}

          <View style={[styles.card, { backgroundColor: colors.bgRaised }]}>
            <View style={styles.row}>
              <AppText variant="strong">Safety</AppText>
              <Pressable onPress={() => router.push("/alerts")}>
                <AppText variant="caption" style={{ color: colors.ink }}>
                  See all
                </AppText>
              </Pressable>
            </View>
            {alerts.length > 0 ? (
              alerts.slice(0, 3).map((alert) => (
                <Pressable key={alert.id} onPress={() => router.push(`/evidence/${alert.id}`)} style={styles.alert}>
                  <View style={[styles.dot, { backgroundColor: alert.severity === "critical" || alert.severity === "high" ? colors.danger : alert.severity === "medium" ? colors.amber : colors.lime }]} />
                  <View style={styles.flex}>
                    <AppText variant="strong" numberOfLines={2}>
                      {alertDescription(alert)}
                    </AppText>
                    <AppText variant="caption">{clock(alert.at)}</AppText>
                  </View>
                </Pressable>
              ))
            ) : (
              <AppText variant="body" style={{ color: colors.inkMuted }}>
                {active ? "No safety alerts on this ride." : "Alerts appear when someone is on a ride."}
              </AppText>
            )}
          </View>

        </View>
      ) : null}
    </Page>
  );
}

function cardShadow(color: string) {
  return {
    shadowColor: color,
    shadowOpacity: 0.12,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 3,
  };
}

const styles = StyleSheet.create({
  stack: { gap: 14, marginTop: 8 },
  card: { borderRadius: 22, padding: 16, gap: 8 },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  map: { borderRadius: 22, overflow: "hidden" },
  mapFill: { flex: 1 },
  quiet: { borderRadius: 22, padding: 16, gap: 6 },
  still: { borderRadius: 22, overflow: "hidden" },
  stillAction: { padding: 12 },
  navRow: {
    minHeight: 52,
    borderRadius: 22,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  alert: { flexDirection: "row", gap: 10, alignItems: "flex-start", paddingVertical: 6 },
  dot: { width: 8, height: 8, borderRadius: 4, marginTop: 7 },
  flex: { flex: 1, gap: 2 },
});
