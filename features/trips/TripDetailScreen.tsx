import { useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";

import { Page } from "@/components/layout/Page";
import { RideMap } from "@/components/map/RideMap";
import { StatusChip } from "@/components/system/StatusChip";
import { AppText } from "@/components/ui/AppText";
import { Glass } from "@/components/ui/Glass";
import { ScreenState } from "@/components/ui/ScreenState";
import { StatusPill } from "@/components/ui/ScoreRing";
import { clock, rideDate } from "@/constants/format";
import { pastTrips } from "@/data/fleet";
import { RideScreen } from "@/features/rides/RideScreen";
import { authedImageSource } from "@/services/api/media";
import { useTheme } from "@/providers/ThemeProvider";
import { services } from "@/services/createServices";
import { useRideStore } from "@/stores/useRideStore";
import { useSessionStore } from "@/stores/useSessionStore";
import type { RideDto } from "@/services/api/types";
import type { Coordinate, GuardianRecording, GuardianSnapshot, TripOccupant } from "@/types/domain";
import { selectionFeedback } from "@/utils/haptics";
import { loadTripRecordings, loadTripSnapshots } from "@/utils/tripMedia";
import { tripMediaQuery, windowEnd } from "@/utils/tripScope";

function usableRoute(points: Coordinate[] | null | undefined): Coordinate[] {
  if (!points?.length) return [];
  return points.filter(
    (point) =>
      point &&
      typeof point.latitude === "number" &&
      typeof point.longitude === "number" &&
      Number.isFinite(point.latitude) &&
      Number.isFinite(point.longitude),
  ) as Coordinate[];
}

/**
 * History trip map, plus that trip's snaps and recordings.
 * Alerts open on the Alerts page. The open journey stays on RideScreen.
 */
export function TripDetailScreen() {
  const { id, startedAt: startedAtParam } = useLocalSearchParams<{ id: string; startedAt?: string }>();
  const startedAtMs = startedAtParam && startedAtParam !== "" ? Number(startedAtParam) : null;
  const liveMode = useRideStore((state) => state.liveMode);
  const rideId = useRideStore((state) => state.rideId);
  const tripId = useRideStore((state) => state.tripId);
  const storeStartedAt = useRideStore((state) => state.startedAt);
  const openTrip = useRideStore((state) => state.openTrip);
  const connection = useRideStore((state) => state.connection);
  const connectionError = useRideStore((state) => state.connectionError);
  const history = useRideStore((state) => state.history);
  const guardian = useSessionStore((state) => state.session?.role) === "guardian";
  const { colors } = useTheme();

  const focusedStart = startedAtMs != null && Number.isFinite(startedAtMs) ? startedAtMs : null;
  const sameJourney =
    focusedStart == null || storeStartedAt == null || Math.abs(focusedStart - storeStartedAt) < 1500;
  const isLiveOpen = (id === tripId || id === rideId) && sameJourney;
  const endedOther = history.some((trip) => trip.id === id && trip.status === "ended" && trip.id !== tripId);
  const past = !liveMode ? pastTrips.find((trip) => trip.id === id) : undefined;
  const historyRide = liveMode
    ? history.find((trip) => {
        if (trip.id !== id) return false;
        if (startedAtMs != null && Number.isFinite(startedAtMs)) return trip.startedAt === startedAtMs;
        return trip.status === "active" || trip.endedAt == null;
      })
    : undefined;

  const [historyRideDetail, setHistoryRideDetail] = useState<RideDto | null>(null);
  const [occupants, setOccupants] = useState<TripOccupant[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [tripSnaps, setTripSnaps] = useState<GuardianSnapshot[]>([]);
  const [tripRecordings, setTripRecordings] = useState<GuardianRecording[]>([]);
  const [mediaLoading, setMediaLoading] = useState(false);
  const [mediaError, setMediaError] = useState<string | null>(null);

  useEffect(() => {
    if (!liveMode || !id || endedOther || isLiveOpen) return;
    void openTrip(id).catch(() => undefined);
  }, [endedOther, id, isLiveOpen, liveMode, openTrip]);

  useEffect(() => {
    if (!liveMode || isLiveOpen || !id || !services.api) {
      setHistoryRideDetail(null);
      setHistoryError(null);
      return;
    }
    let alive = true;
    setHistoryLoading(true);
    setHistoryError(null);
    const at = startedAtMs != null && Number.isFinite(startedAtMs) ? startedAtMs : historyRide?.startedAt;
    void Promise.all([
      services.api.getRide(id, at),
      services.api.listOccupants(id).catch(() => [] as TripOccupant[]),
    ])
      .then(([ride, people]) => {
        if (!alive) return;
        setHistoryRideDetail(ride);
        setOccupants(people);
      })
      .catch((error: Error) => {
        if (!alive) return;
        setHistoryError(error.message || "Could not load this trip");
      })
      .finally(() => {
        if (alive) setHistoryLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [historyRide?.startedAt, id, isLiveOpen, liveMode, startedAtMs]);

  useEffect(() => {
    if (!historyRide || !services.api) return;
    if (isLiveOpen && !endedOther) return;
    let alive = true;
    setMediaLoading(true);
    setMediaError(null);
    setTripSnaps([]);
    setTripRecordings([]);
    const rideKey = historyRide.rideId || historyRide.id;
    const end = windowEnd(historyRide, history);
    const snapsPromise = guardian
      ? loadTripSnapshots(rideKey, historyRide.id, historyRide.startedAt, end)
      : Promise.resolve([] as GuardianSnapshot[]);
    const recordingsPromise = guardian
      ? loadTripRecordings(rideKey, historyRide.id, historyRide.startedAt, end)
      : Promise.resolve([] as GuardianRecording[]);
    void Promise.all([snapsPromise, recordingsPromise])
      .then(([snaps, recordings]) => {
        if (!alive) return;
        setTripSnaps(snaps);
        setTripRecordings(recordings);
      })
      .catch((error: Error) => {
        if (!alive) return;
        setMediaError(error.message || "Could not load this trip's history");
      })
      .finally(() => {
        if (alive) setMediaLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [endedOther, guardian, history, historyRide, isLiveOpen]);

  if (liveMode && id && !endedOther) {
    if (isLiveOpen) return <RideScreen />;
    if (connection === "error") {
      return (
        <Page title="Ride" back>
          <ScreenState
            kind="error"
            title="Could not open this ride"
            body={connectionError || "Check the connection and try again."}
            actionLabel="Try again"
            onAction={() => void openTrip(id).catch(() => undefined)}
          />
        </Page>
      );
    }
    return (
      <Page title="Ride" subtitle="Opening" back>
        <ScreenState kind="loading" title="Opening this ride" />
      </Page>
    );
  }

  if (!liveMode && past) {
    return (
      <Page title={past.destinationLabel} subtitle={rideDate(past.startedAt)} back action={<StatusPill status={past.safetyStatus} />}>
        <Glass variant="card" radius={28}>
          <View style={[styles.map, { backgroundColor: colors.mapBg }]}>
            <RideMap
              route={past.route}
              trail={past.route}
              position={past.position}
              heading={past.heading}
              destination={past.route[past.route.length - 1]}
              origin={past.route[0]}
              follow={false}
              deviceFix={null}
              onPan={() => undefined}
              onPressVehicle={() => undefined}
            />
          </View>
        </Glass>
        <AppText variant="caption" style={{ marginTop: 14 }}>
          {past.distanceKm.toFixed(1)} km · offline copy on this phone
        </AppText>
      </Page>
    );
  }

  if (!historyRide) {
    return (
      <Page title="Missing trip" back>
        <ScreenState kind="error" title="Trip not found" body="Open a row from Past rides." />
      </Page>
    );
  }

  const routePoints = usableRoute(
    (historyRideDetail?.route as Coordinate[] | undefined) ||
      ([historyRide.start, historyRide.end].filter(Boolean) as Coordinate[]),
  );
  const mapPosition =
    (historyRideDetail?.position?.latitude != null && historyRideDetail?.position?.longitude != null
      ? {
          latitude: historyRideDetail.position.latitude as number,
          longitude: historyRideDetail.position.longitude as number,
        }
      : null) ||
    historyRide.end ||
    routePoints[routePoints.length - 1] ||
    null;
  const origin = historyRide.start || routePoints[0] || null;
  const drawLine = routePoints.length >= 2;

  return (
    <Page
      title={historyRide.passenger || historyRide.id}
      subtitle={
        historyRide.startedAt
          ? `${rideDate(historyRide.startedAt)}${historyRide.endedAt ? ` · ended ${clock(historyRide.endedAt)}` : ""}`
          : historyRide.id
      }
      back
      action={<StatusPill status={historyRideDetail?.safetyStatus || historyRide.safetyStatus} />}
    >
      {historyLoading ? <ScreenState kind="loading" title="Loading route" /> : null}
      {historyError ? <ScreenState kind="error" title="Route failed" body={historyError} /> : null}

      <Glass variant="card" radius={28}>
        <View style={[styles.map, { backgroundColor: colors.mapBg }]}>
          {mapPosition ? (
            <RideMap
              route={drawLine ? routePoints : []}
              trail={drawLine ? routePoints : []}
              position={mapPosition}
              heading={0}
              destination={drawLine ? routePoints[routePoints.length - 1] : null}
              origin={origin}
              follow={false}
              deviceFix={null}
              onPan={() => undefined}
              onPressVehicle={() => undefined}
            />
          ) : (
            <View style={styles.mapEmpty}>
              <AppText variant="caption">No GPS for this trip</AppText>
            </View>
          )}
        </View>
      </Glass>

      <Glass variant="card" radius={22} style={{ marginTop: 14 }}>
        <View style={styles.meta}>
          <View style={styles.chips}>
            <StatusChip
              label={historyRideDetail?.status || historyRide.status}
              tone={(historyRideDetail?.status || historyRide.status) === "active" ? "ok" : "muted"}
            />
            <StatusChip label={`score ${historyRideDetail?.score ?? historyRide.score}`} tone="muted" />
            <StatusChip label={`${historyRide.alertCount} alerts`} tone="muted" />
          </View>
          {historyRide.driverName || (historyRideDetail?.driver?.known && historyRideDetail.driver.name) ? (
            <AppText variant="caption">
              Driver · {historyRide.driverName || historyRideDetail?.driver?.name}
            </AppText>
          ) : null}
          {occupants.length > 0 ? (
            <AppText variant="caption">
              On this trip · {occupants.map((person) => person.name).filter(Boolean).join(", ")}
            </AppText>
          ) : null}
          {mediaError ? (
            <AppText variant="caption" style={{ color: colors.danger }}>
              {mediaError}
            </AppText>
          ) : null}
          <Pressable
            onPress={() => {
              void selectionFeedback();
              router.push(`/ride-alerts?${tripMediaQuery(historyRide, history)}`);
            }}
            hitSlop={8}
          >
            <AppText variant="strong" style={{ color: colors.ink, fontSize: 15 }}>
              Alerts
            </AppText>
            <AppText variant="caption">
              {historyRide.alertCount} on this trip
            </AppText>
          </Pressable>
        </View>
      </Glass>

      {guardian ? (
        <TripMedia
          snaps={tripSnaps}
          recordings={tripRecordings}
          loading={mediaLoading}
          onSnaps={() => {
            void selectionFeedback();
            router.push(`/snaps?${tripMediaQuery(historyRide, history)}`);
          }}
          onRecordings={() => {
            void selectionFeedback();
            router.push(`/recordings?${tripMediaQuery(historyRide, history)}`);
          }}
        />
      ) : null}
    </Page>
  );
}

function TripMedia({
  snaps,
  recordings,
  loading,
  onSnaps,
  onRecordings,
}: {
  snaps: GuardianSnapshot[];
  recordings: GuardianRecording[];
  loading: boolean;
  onSnaps: () => void;
  onRecordings: () => void;
}) {
  const { colors } = useTheme();
  return (
    <>
      <View style={styles.section}>
        <View style={styles.sectionHead}>
          <AppText variant="label" style={{ color: colors.inkFaint }}>
            Snaps
          </AppText>
          <Pressable onPress={onSnaps} hitSlop={8}>
            <AppText variant="strong" style={{ color: colors.accent, fontSize: 14 }}>
              {snaps.length ? "Open" : "Library"}
            </AppText>
          </Pressable>
        </View>
        {loading ? <AppText variant="caption">Loading snaps</AppText> : null}
        {!loading && snaps.length === 0 ? (
          <AppText variant="caption">No snaps on this trip.</AppText>
        ) : (
          <View style={styles.snapRow}>
            {snaps.slice(0, 8).map((snap) => (
              <Pressable key={snap.id} onPress={onSnaps} style={styles.snap}>
                <Image
                  source={authedImageSource(snap.imageUrl) ?? { uri: snap.imageUrl }}
                  style={styles.snapImage}
                  contentFit="cover"
                  cachePolicy="memory-disk"
                />
              </Pressable>
            ))}
          </View>
        )}
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHead}>
          <AppText variant="label" style={{ color: colors.inkFaint }}>
            Recordings
          </AppText>
          <Pressable onPress={onRecordings} hitSlop={8}>
            <AppText variant="strong" style={{ color: colors.accent, fontSize: 14 }}>
              {recordings.length ? "Open" : "Library"}
            </AppText>
          </Pressable>
        </View>
        {loading ? <AppText variant="caption">Loading recordings</AppText> : null}
        {!loading && recordings.length === 0 ? (
          <AppText variant="caption">No recordings on this trip.</AppText>
        ) : (
          recordings.map((rec) => (
            <Pressable key={rec.id} onPress={onRecordings} style={styles.recRow}>
              <View style={[styles.recMark, { backgroundColor: colors.accent }]} />
              <View style={styles.flex}>
                <AppText variant="strong">{rec.status === "ready" ? "Ready" : rec.status}</AppText>
                <AppText variant="caption">
                  {clock(rec.startedAt)}
                  {rec.audio ? " · with audio" : ""}
                </AppText>
              </View>
            </Pressable>
          ))
        )}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  map: {
    height: 300,
    overflow: "hidden",
    borderRadius: 28,
  },
  mapEmpty: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  meta: {
    padding: 16,
    gap: 14,
  },
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  section: { marginTop: 18, gap: 10 },
  sectionHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  snapRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  snap: { width: 96, height: 72, borderRadius: 16, overflow: "hidden" },
  snapImage: { width: 96, height: 72 },
  recRow: { minHeight: 56, flexDirection: "row", alignItems: "center", gap: 12 },
  recMark: { width: 8, height: 8, borderRadius: 4 },
  flex: { flex: 1, gap: 2 },
});
