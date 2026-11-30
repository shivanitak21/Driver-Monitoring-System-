import { useMemo, type ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { router } from "expo-router";

import { Page } from "@/components/layout/Page";
import { ApiStatusBanner } from "@/components/system/ApiStatusBanner";
import { StatusChip } from "@/components/system/StatusChip";
import { AppText } from "@/components/ui/AppText";
import { Button } from "@/components/ui/Button";
import { Camera, ChevronRight, Route, Users } from "@/components/ui/icons";
import { ScreenState } from "@/components/ui/ScreenState";
import { rideDuration } from "@/features/home/people";
import { useLiveApiRefresh } from "@/hooks/useLiveApiRefresh";
import { useTheme } from "@/providers/ThemeProvider";
import { useRideStore } from "@/stores/useRideStore";
import { useSessionStore } from "@/stores/useSessionStore";
import { selectionFeedback } from "@/utils/haptics";

export function PassengerHome() {
  useLiveApiRefresh("all");
  const { colors, scheme } = useTheme();
  const name = useSessionStore((state) => state.session?.name) || "there";
  const joinedTripId = useSessionStore((state) => state.joinedTripId);
  const history = useRideStore((state) => state.history);
  const tripId = useRideStore((state) => state.tripId);
  const rideStatus = useRideStore((state) => state.rideStatus);
  const safetyStatus = useRideStore((state) => state.safetyStatus);
  const startedAt = useRideStore((state) => state.startedAt);
  const guardians = useRideStore((state) => state.guardians);
  const booting = useRideStore((state) => state.booting);
  const refreshing = useRideStore((state) => state.refreshing);
  const refreshAll = useRideStore((state) => state.refreshAll);

  const active = useMemo(() => history.find((trip) => trip.status === "active") ?? null, [history]);
  const onThisRide = Boolean(
    active &&
      rideStatus !== "ended" &&
      (active.id === tripId || (joinedTripId && joinedTripId === tripId)),
  );
  const night = scheme === "light";
  const heroBg = night ? "#14161C" : colors.bgRaised;
  const heroInk = night ? "#F4F5F7" : colors.ink;
  const heroMuted = night ? "rgba(244,245,247,0.72)" : colors.inkMuted;

  const openCurrent = () => {
    const id = active?.id || tripId;
    if (!id) return;
    router.push(`/trip/${id}`);
  };

  return (
    <Page
      title="Home"
      subtitle={name.split(" ")[0]}
      refreshing={refreshing}
      onRefresh={() => void refreshAll().catch(() => undefined)}
    >
      <ApiStatusBanner onRetry={() => void refreshAll().catch(() => undefined)} />
      {booting ? <ScreenState kind="loading" title="Loading your trips" /> : null}

      {!onThisRide ? (
        <View style={[styles.hero, { backgroundColor: heroBg }]}>
          <AppText variant="title" style={{ color: heroInk, fontSize: 28, lineHeight: 34 }}>
            Join this cab
          </AppText>
          <AppText variant="body" style={{ color: heroMuted }}>
            The code on the cab screen joins you to this ride. It is not your login code.
          </AppText>
          {night ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                void selectionFeedback();
                router.push("/claim?scan=1");
              }}
              style={styles.lightButton}
            >
              <Camera size={18} color="#14161C" strokeWidth={2} />
              <AppText variant="strong" style={{ color: "#14161C" }}>
                Scan QR
              </AppText>
            </Pressable>
          ) : (
            <Button label="Scan QR" onPress={() => router.push("/claim?scan=1")} />
          )}
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              void selectionFeedback();
              router.push("/claim");
            }}
            style={[styles.quietButton, { backgroundColor: night ? "rgba(255,255,255,0.08)" : colors.bgSoft }]}
          >
            <AppText variant="strong" style={{ color: heroInk }}>
              Enter cabin code
            </AppText>
          </Pressable>
        </View>
      ) : (
        <View style={[styles.hero, { backgroundColor: colors.bgRaised }]}>
          <StatusChip
            label={safetyStatus === "emergency" ? "Emergency" : safetyStatus === "caution" ? "Caution" : "On a ride"}
            tone={safetyStatus === "emergency" ? "danger" : safetyStatus === "caution" ? "warn" : "ok"}
          />
          <AppText variant="title" style={{ fontSize: 26, lineHeight: 32 }}>
            You’re on this ride
          </AppText>
          <AppText variant="body" style={{ color: colors.inkMuted }}>
            {rideDuration(startedAt, null)} so far
            {guardians.length > 0
              ? ` · ${guardians.length} ${guardians.length === 1 ? "person" : "people"} can follow`
              : " · Add a guardian if someone should follow"}
          </AppText>
          <Button label="Open ride" onPress={openCurrent} />
        </View>
      )}

      <View style={[styles.links, { backgroundColor: colors.bgRaised }]}>
        <LinkRow
          title="Past rides"
          body="Trips you joined"
          icon={<Route size={18} color={colors.inkMuted} strokeWidth={1.8} />}
          onPress={() => router.push("/trips")}
          divider
        />
        <LinkRow
          title="People who follow you"
          body={
            guardians.length > 0
              ? `${guardians.length} ${guardians.length === 1 ? "guardian" : "guardians"}`
              : "Under Guardians"
          }
          icon={<Users size={18} color={colors.inkMuted} strokeWidth={1.8} />}
          onPress={() => router.push("/guardians")}
        />
      </View>
    </Page>
  );
}

function LinkRow({
  title,
  body,
  icon,
  onPress,
  divider,
}: {
  title: string;
  body: string;
  icon: ReactNode;
  onPress: () => void;
  divider?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => {
        void selectionFeedback();
        onPress();
      }}
      style={[
        styles.link,
        divider && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
      ]}
    >
      <View style={[styles.icon, { backgroundColor: colors.bgSoft }]}>{icon}</View>
      <View style={styles.flex}>
        <AppText variant="strong">{title}</AppText>
        <AppText variant="caption" style={{ color: colors.inkMuted }}>
          {body}
        </AppText>
      </View>
      <ChevronRight size={16} color={colors.inkFaint} strokeWidth={2} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hero: { borderRadius: 26, padding: 18, gap: 12, marginBottom: 16 },
  lightButton: {
    minHeight: 50,
    borderRadius: 16,
    backgroundColor: "#FFFFFF",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  quietButton: {
    minHeight: 50,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  links: { borderRadius: 22, overflow: "hidden", marginBottom: 12 },
  link: {
    minHeight: 68,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  icon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  flex: { flex: 1, gap: 2 },
});
