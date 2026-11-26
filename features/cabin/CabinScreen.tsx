import { useCallback, useEffect, useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import { router } from "expo-router";

import { Page } from "@/components/layout/Page";
import { CabinLibrary } from "@/components/media/CabinLibrary";
import { CabinMediaBar } from "@/components/media/CabinMediaBar";
import { SeatOccupancyGrid } from "@/components/safety/SeatOccupancyGrid";
import { ApiStatusBanner } from "@/components/system/ApiStatusBanner";
import { StatusChip } from "@/components/system/StatusChip";
import { AppText } from "@/components/ui/AppText";
import { IconButton } from "@/components/ui/Button";
import { Settings } from "@/components/ui/icons";
import { ScreenState } from "@/components/ui/ScreenState";
import { driverStateLabel } from "@/constants/liveMap";
import { useLiveApiRefresh } from "@/hooks/useLiveApiRefresh";
import { useTheme } from "@/providers/ThemeProvider";
import { services } from "@/services/createServices";
import { useRideStore } from "@/stores/useRideStore";
import { useSessionStore } from "@/stores/useSessionStore";

type Phase = "idle" | "loading" | "live" | "error";

export function CabinScreen() {
  useLiveApiRefresh("cabin");
  const consent = useRideStore((state) => state.cabinConsent);
  const setConsent = useRideStore((state) => state.setCabinConsent);
  const fault = useRideStore((state) => state.feedFault);
  const setFault = useRideStore((state) => state.setFeedFault);
  const driverState = useRideStore((state) => state.driverState);
  const seats = useRideStore((state) => state.seats);
  const publisherOnline = useRideStore((state) => state.publisherOnline);
  const deviceState = useRideStore((state) => state.deviceState);
  const recordings = useRideStore((state) => state.recordings);
  const snapshots = useRideStore((state) => state.snapshots);
  const liveMode = useRideStore((state) => state.liveMode);
  const refreshing = useRideStore((state) => state.refreshing);
  const refreshCabin = useRideStore((state) => state.refreshCabin);
  const refreshFrames = useRideStore((state) => state.refreshFrames);
  const refreshAnalysis = useRideStore((state) => state.refreshAnalysis);
  const refreshGuardians = useRideStore((state) => state.refreshGuardians);
  const refreshRecordings = useRideStore((state) => state.refreshRecordings);
  const refreshSnapshots = useRideStore((state) => state.refreshSnapshots);
  const refreshAll = useRideStore((state) => state.refreshAll);
  const rideStatus = useRideStore((state) => state.rideStatus);
  const role = useSessionStore((state) => state.session?.role);
  const guardianMedia = !liveMode || role === "guardian";
  const { colors } = useTheme();
  const [phase, setPhase] = useState<Phase>("idle");
  const [note, setNote] = useState("");
  const [frameTick, setFrameTick] = useState(0);

  const refreshLive = useCallback(
    () =>
      Promise.all([
        refreshCabin(),
        guardianMedia ? refreshFrames() : Promise.resolve(),
        refreshAnalysis(),
        refreshGuardians().catch(() => undefined),
        guardianMedia ? refreshRecordings().catch(() => undefined) : Promise.resolve(),
        guardianMedia ? refreshSnapshots().catch(() => undefined) : Promise.resolve(),
      ]),
    [guardianMedia, refreshAnalysis, refreshCabin, refreshFrames, refreshGuardians, refreshRecordings, refreshSnapshots],
  );

  useEffect(() => {
    if (!consent) {
      setPhase("idle");
      return;
    }
    let alive = true;
    setPhase("loading");
    const timer = setTimeout(() => {
      void (async () => {
        try {
          if (liveMode) {
            await refreshLive();
            if (alive) setFrameTick(Date.now());
          } else {
            await services.cabin.open({ camera: "cabin", fault });
          }
          if (!alive) return;
          setPhase("live");
        } catch (error) {
          if (!alive) return;
          setNote(error instanceof Error ? error.message : "Cabin feed failed");
          setPhase("error");
        }
      })();
    }, liveMode ? 120 : 800);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [consent, fault, liveMode, refreshLive]);

  useEffect(() => {
    if (!liveMode || !consent || phase !== "live") return;
    const id = setInterval(() => {
      void Promise.all([
        guardianMedia ? refreshFrames() : Promise.resolve(),
        refreshAnalysis().catch(() => undefined),
      ]).then(() => {
        setFrameTick(Date.now());
      });
    }, 4000);
    return () => clearInterval(id);
  }, [consent, guardianMedia, liveMode, phase, refreshAnalysis, refreshFrames]);

  const attentive = driverState === "attentive";
  const styles = useMemo(
    () =>
      StyleSheet.create({
        stack: { gap: 28 },
        chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
      }),
    [],
  );

  const onRefresh = () => {
    void refreshLive();
  };

  useEffect(() => {
    if (role === "passenger") router.replace("/");
  }, [role]);

  if (role === "passenger") return null;

  return (
    <Page
      title="Live monitor"
      subtitle="The ride you’re watching"
      refreshing={refreshing}
      onRefresh={liveMode ? onRefresh : undefined}
      action={
        <IconButton label="Settings" onPress={() => router.push("/settings")} glass={false}>
          <Settings size={18} color={colors.ink} strokeWidth={1.75} />
        </IconButton>
      }
    >
      <View style={{ marginBottom: 10 }}>
        <ApiStatusBanner onRetry={() => void refreshAll()} />
      </View>

      {!consent ? (
        <ScreenState
          kind="denied"
          title="Cabin monitoring is off"
          body="Allow cabin monitoring to see driver and cabin cameras."
          actionLabel="Allow"
          onAction={() => setConsent(true)}
        />
      ) : null}

      {consent && phase === "loading" ? <ScreenState kind="loading" title="Loading cabin" /> : null}

      {consent && phase === "error" ? (
        <ScreenState
          kind="error"
          title="Cabin failed"
          body={note}
          actionLabel="Retry"
          onAction={() => {
            setFault(false);
            if (liveMode) onRefresh();
          }}
        />
      ) : null}

      {consent && phase === "live" ? (
        <View style={styles.stack}>
          {liveMode && guardianMedia ? <CabinMediaBar reloadToken={frameTick} /> : null}
          {liveMode ? null : <ScreenState kind="empty" title="Cabin offline" />}

          <View style={styles.chips}>
            <StatusChip label={driverStateLabel(driverState)} tone={attentive ? "ok" : "danger"} />
            {deviceState ? (
              <StatusChip
                label={deviceState === "online" ? "Online" : "Offline"}
                tone={deviceState === "online" ? "ok" : "warn"}
              />
            ) : null}
            <StatusChip label={publisherOnline ? "Cameras on" : "Cameras off"} tone={publisherOnline ? "ok" : "warn"} />
          </View>

          {guardianMedia ? <CabinLibrary recordings={recordings} snapshots={snapshots} /> : null}
          <SeatOccupancyGrid seats={seats} awaitingWhenEmpty={liveMode} />
          {rideStatus === "ended" ? (
            <AppText variant="caption">This journey is over. You can still open alerts and clips.</AppText>
          ) : null}
        </View>
      ) : null}
    </Page>
  );
}
