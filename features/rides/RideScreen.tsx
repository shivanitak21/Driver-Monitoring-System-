import { useEffect, useState, type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { MapErrorBoundary } from "@/components/map/MapErrorBoundary";
import { RideMap } from "@/components/map/RideMap";
import { Monogram } from "@/components/people/Monogram";
import { SeatOccupancyGrid } from "@/components/safety/SeatOccupancyGrid";
import { StatusChip } from "@/components/system/StatusChip";
import { ScenePanel } from "@/components/media/ScenePanel";
import { AppText } from "@/components/ui/AppText";
import { Glass } from "@/components/ui/Glass";
import { ScreenGradient } from "@/components/ui/ScreenGradient";
import { Bell, Camera, ChevronLeft, ChevronRight, FileText, Mic, Share, Video } from "@/components/ui/icons";
import { driverStateLabel, formatEta, formatSpeed, liveMapGeometry } from "@/constants/liveMap";
import { rideDuration } from "@/features/home/people";
import { useTheme } from "@/providers/ThemeProvider";
import { ApiError } from "@/services/api/http";
import { useRideStore } from "@/stores/useRideStore";
import { useSessionStore } from "@/stores/useSessionStore";
import { selectionFeedback } from "@/utils/haptics";
import { closeScreen } from "@/utils/navigation";

function explain(error: unknown) {
  if (error instanceof ApiError) {
    if (error.status === 410) return "This journey is over. You can still open alerts and clips.";
    if (error.status === 403 && /not allowed|turned off/i.test(error.detail)) return error.detail;
    if (error.status === 403) return "The car will show Accept or Deny. You will see video only after Accept.";
    return error.detail || error.message;
  }
  return error instanceof Error ? error.message : "That didn’t go through.";
}

export function RideScreen() {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const { colors } = useTheme();
  const role = useSessionStore((state) => state.session?.role);
  const guardian = role === "guardian";
  const passengerName = useRideStore((state) => state.passengerName);
  const safetyStatus = useRideStore((state) => state.safetyStatus);
  const driverState = useRideStore((state) => state.driverState);
  const deviceState = useRideStore((state) => state.deviceState);
  const rideStatus = useRideStore((state) => state.rideStatus);
  const startedAt = useRideStore((state) => state.startedAt);
  const driverName = useRideStore((state) => state.driverName);
  const score = useRideStore((state) => state.score);
  const speedKmh = useRideStore((state) => state.speedKmh);
  const etaMin = useRideStore((state) => state.etaMin);
  const position = useRideStore((state) => state.position);
  const positionFromApi = useRideStore((state) => state.positionFromApi);
  const heading = useRideStore((state) => state.heading);
  const trail = useRideStore((state) => state.trail);
  const route = useRideStore((state) => state.route);
  const seats = useRideStore((state) => state.seats);
  const tripEndedNote = useRideStore((state) => state.tripEndedNote);
  const talkSession = useRideStore((state) => state.talkSession);
  const shareLink = useRideStore((state) => state.shareLink);
  const askSos = useRideStore((state) => state.askSos);
  const shareTrip = useRideStore((state) => state.shareTrip);
  const startTalk = useRideStore((state) => state.startTalk);
  const stopTalk = useRideStore((state) => state.stopTalk);
  const refreshAnalysis = useRideStore((state) => state.refreshAnalysis);
  const openAlerts = useRideStore((state) => state.alerts.filter((alert) => !alert.acknowledged).length);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!guardian || rideStatus === "ended") return;
    const id = setInterval(() => {
      void refreshAnalysis().catch(() => undefined);
    }, 8000);
    return () => clearInterval(id);
  }, [guardian, refreshAnalysis, rideStatus]);

  const ended = rideStatus === "ended";
  const mapHeight = Math.max(240, Math.round(height * 0.42));
  const mapPosition =
    positionFromApi && Number.isFinite(position.latitude) && Number.isFinite(position.longitude) ? position : null;
  const geo = mapPosition ? liveMapGeometry(mapPosition, route.length > 1 ? route : trail) : null;
  const who = passengerName || (guardian ? "Passenger" : "You");

  const run = (work: () => Promise<unknown>) => {
    setBusy(true);
    setNote("");
    void work()
      .catch((error: unknown) => setNote(explain(error)))
      .finally(() => setBusy(false));
  };

  return (
    <View style={[styles.fill, { backgroundColor: colors.mapBg }]}>
      <View style={{ height: mapHeight }}>
        {geo && mapPosition ? (
          <MapErrorBoundary>
            <RideMap
              route={geo.route}
              trail={geo.trail}
              position={mapPosition}
              heading={heading}
              destination={geo.destination}
              origin={geo.origin}
              follow={!ended}
              deviceFix={null}
              onPan={() => undefined}
              onPressVehicle={() => undefined}
            />
          </MapErrorBoundary>
        ) : (
          <View style={styles.mapEmpty}>
            <AppText variant="caption" style={{ color: colors.inkMuted }}>
              {ended ? "No live position. The last point stays with the trip." : "Waiting for a position from the car."}
            </AppText>
          </View>
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back"
          onPress={() => closeScreen("/")}
          style={[styles.back, { top: insets.top + 8 }]}
        >
          <Glass variant="pill" radius={20} intensity={48}>
            <View style={styles.backInner}>
              <ChevronLeft size={18} color={colors.ink} strokeWidth={2.2} />
              <AppText variant="caption" style={{ color: colors.ink }}>
                Rides
              </AppText>
            </View>
          </Glass>
        </Pressable>
      </View>

      <ScreenGradient tone="screen" style={styles.sheet}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + 28, paddingHorizontal: 16, paddingTop: 8 }}
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.grabber, { backgroundColor: colors.lineStrong }]} />
        <View style={styles.person}>
          <Monogram name={who} size={48} />
          <View style={styles.flex}>
            <AppText variant="caption" style={{ color: colors.inkFaint }}>
              {guardian ? "Passenger" : "Your ride"}
            </AppText>
            <AppText variant="title" style={{ fontSize: 26, lineHeight: 30 }} numberOfLines={1}>
              {who}
            </AppText>
          </View>
          <StatusChip label={ended ? "Ended" : deviceState === "online" ? "Live" : "On ride"} tone={ended ? "muted" : "ok"} />
        </View>

        <View style={styles.chips}>
          <StatusChip
            label={safetyStatus === "safe" ? "Safe" : safetyStatus === "caution" ? "Caution" : "Emergency"}
            tone={safetyStatus === "emergency" ? "danger" : safetyStatus === "caution" ? "warn" : "ok"}
          />
          {!ended ? (
            <StatusChip
              label={driverStateLabel(driverState)}
              tone={driverState === "attentive" ? "ok" : driverState === "unavailable" ? "muted" : "warn"}
            />
          ) : null}
          <StatusChip label={deviceState === "online" && !ended ? "Online" : "Offline"} tone={deviceState === "online" && !ended ? "ok" : "muted"} />
        </View>

        <AppText variant="caption" style={{ color: colors.inkMuted }}>
          {rideDuration(startedAt, ended ? Date.now() : null)}
          {driverName ? ` · ${driverName}, driver` : ""}
        </AppText>

        {ended ? (
          <AppText variant="body">
            {tripEndedNote || "This journey is over. You can still open alerts and clips."}
          </AppText>
        ) : (
          <Glass radius={20}>
          <View style={styles.metrics}>
            <Metric value={String(score)} label="Score" />
            <View style={[styles.rule, { backgroundColor: colors.line }]} />
            <Metric value={formatSpeed(speedKmh).replace(" km/h", "")} label="km/h" />
            <View style={[styles.rule, { backgroundColor: colors.line }]} />
            <Metric value={formatEta(etaMin).replace(" min", "")} label="ETA" />
          </View>
          </Glass>
        )}

        {!ended ? (
          <View style={styles.actions}>
            {guardian ? (
              <>
                <Action
                  label="Watch"
                  icon={<Video size={20} color={colors.accent} strokeWidth={1.8} />}
                  onPress={() => router.push("/watch")}
                  disabled={busy}
                />
                <Action
                  label="Photo"
                  icon={<Camera size={20} color={colors.accent} strokeWidth={1.8} />}
                  onPress={() => router.push("/cabin")}
                  disabled={busy}
                />
                <Action
                  label={talkSession ? "Hang up" : "Talk"}
                  icon={<Mic size={20} color={talkSession ? colors.danger : colors.accent} strokeWidth={1.8} />}
                  onPress={() => run(() => (talkSession ? stopTalk() : startTalk()))}
                  disabled={busy}
                />
              </>
            ) : (
              <Action
                label="Share"
                icon={<Share size={20} color={colors.accent} strokeWidth={1.8} />}
                onPress={() => run(() => shareTrip())}
                disabled={busy}
              />
            )}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Raise SOS"
              onPress={() => {
                void selectionFeedback();
                askSos();
              }}
              style={[styles.sos, { backgroundColor: colors.danger }]}
            >
              <AppText variant="strong" style={{ color: colors.onDanger }}>
                SOS
              </AppText>
            </Pressable>
          </View>
        ) : null}

        {note ? (
          <AppText variant="caption" style={{ color: colors.danger }}>
            {note}
          </AppText>
        ) : null}
        {!guardian && shareLink ? (
          <AppText variant="caption" style={{ color: colors.inkMuted }}>
            {shareLink}
          </AppText>
        ) : null}

        {!ended && seats.length > 0 ? (
          <View style={styles.block}>
            <AppText variant="label" style={{ color: colors.inkFaint, marginLeft: 4 }}>
              Seats
            </AppText>
            <SeatOccupancyGrid seats={seats} />
          </View>
        ) : null}

        {guardian ? <ScenePanel /> : null}

        <Glass radius={22} style={{ marginTop: 16 }}>
          <SheetLink
            label="Alerts"
            detail={openAlerts > 0 ? `${openAlerts} open` : "This ride"}
            icon={<Bell size={16} color={openAlerts > 0 ? colors.danger : colors.accent} strokeWidth={1.8} />}
            well={openAlerts > 0 ? "rgba(226,59,50,0.14)" : colors.accentSoft}
            badge={openAlerts > 0 ? String(openAlerts) : undefined}
            onPress={() => router.push("/alerts")}
          />
          {guardian ? (
            <>
              <SheetLink
                label="Snaps"
                detail="Stills you kept from the stream"
                icon={<Camera size={16} color={colors.accent} strokeWidth={1.8} />}
                well={colors.accentSoft}
                onPress={() => router.push("/snaps")}
              />
              <SheetLink
                label="Recordings"
                detail="Clips you kept from the stream"
                icon={<Video size={16} color={colors.accent} strokeWidth={1.8} />}
                well={colors.accentSoft}
                onPress={() => router.push("/recordings")}
              />
            </>
          ) : null}
          <SheetLink
            label="Notices"
            detail="SOS and share notes"
            icon={<FileText size={16} color={colors.accent} strokeWidth={1.8} />}
            well={colors.accentSoft}
            onPress={() => router.push("/notices")}
            last
          />
        </Glass>
      </ScrollView>
      </ScreenGradient>
    </View>
  );
}

function Metric({ value, label }: { value: string; label: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.metric}>
      <AppText variant="metric" style={{ fontSize: 22 }}>
        {value}
      </AppText>
      <AppText variant="caption" style={{ color: colors.inkMuted }}>
        {label}
      </AppText>
    </View>
  );
}

function Action({
  label,
  icon,
  onPress,
  disabled,
}: {
  label: string;
  icon: ReactNode;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={() => {
        void selectionFeedback();
        onPress();
      }}
      pointerEvents="box-only"
      style={[styles.action, { opacity: disabled ? 0.5 : 1 }]}
    >
      <Glass radius={18} style={{ flex: 1, alignSelf: "stretch" }}>
        <View style={styles.actionInner}>
          {icon}
          <AppText variant="caption">{label}</AppText>
        </View>
      </Glass>
    </Pressable>
  );
}

function SheetLink({
  label,
  detail,
  icon,
  well,
  badge,
  onPress,
  last,
}: {
  label: string;
  detail: string;
  icon: ReactNode;
  well: string;
  badge?: string;
  onPress: () => void;
  last?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => {
        void selectionFeedback();
        onPress();
      }}
      style={[styles.link, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line }]}
    >
      <View style={[styles.linkWell, { backgroundColor: well }]}>{icon}</View>
      <View style={styles.flex}>
        <AppText variant="strong">{label}</AppText>
        <AppText variant="caption">{detail}</AppText>
      </View>
      {badge ? (
        <View style={[styles.badge, { backgroundColor: colors.danger }]}>
          <AppText variant="caption" style={{ color: colors.onDanger, fontSize: 12 }}>
            {badge}
          </AppText>
        </View>
      ) : null}
      <ChevronRight size={16} color={colors.inkFaint} strokeWidth={2} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  mapEmpty: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
  back: {
    position: "absolute",
    left: 16,
  },
  backInner: {
    minHeight: 40,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  sheet: {
    flex: 1,
    marginTop: -22,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    overflow: "hidden",
  },
  grabber: { alignSelf: "center", width: 36, height: 4, borderRadius: 2, marginBottom: 14 },
  person: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 12 },
  flex: { flex: 1, gap: 1 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 8 },
  metrics: {
    marginTop: 12,
    minHeight: 76,
    flexDirection: "row",
    alignItems: "center",
  },
  metric: { flex: 1, alignItems: "center", gap: 2, paddingVertical: 12 },
  rule: { width: StyleSheet.hairlineWidth, alignSelf: "stretch", marginVertical: 14 },
  actions: { flexDirection: "row", gap: 8, marginTop: 14 },
  action: {
    flex: 1,
    minHeight: 72,
  },
  actionInner: {
    minHeight: 72,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  sos: {
    width: 72,
    minHeight: 72,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  block: { marginTop: 18, gap: 8 },
  link: {
    minHeight: 64,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  linkWell: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  badge: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 6,
    alignItems: "center",
    justifyContent: "center",
  },
});
