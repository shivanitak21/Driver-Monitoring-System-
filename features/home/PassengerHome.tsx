import { useMemo } from "react";
import { View, StyleSheet } from "react-native";
import { router } from "expo-router";

import { Page } from "@/components/layout/Page";
import { DoodleAvatar } from "@/components/people/DoodleAvatar";
import { SosButton } from "@/components/safety/SosButton";
import { ApiStatusBanner } from "@/components/system/ApiStatusBanner";
import { StatusChip } from "@/components/system/StatusChip";
import { TripHistoryCard } from "@/components/trips/TripHistoryCard";
import { AppText } from "@/components/ui/AppText";
import { Button } from "@/components/ui/Button";
import { InsetGroup } from "@/components/ui/InsetGroup";
import { ScreenState } from "@/components/ui/ScreenState";
import { rideDate } from "@/constants/format";
import { useTheme } from "@/providers/ThemeProvider";
import { useRideStore } from "@/stores/useRideStore";
import { useSessionStore } from "@/stores/useSessionStore";
import { historyTripKey } from "@/types/domain";
import { presenceTone, rideDuration } from "@/features/home/people";

export function PassengerHome() {
  const { colors } = useTheme();
  const name = useSessionStore((state) => state.session?.name) || "there";
  const joinedTripId = useSessionStore((state) => state.joinedTripId);
  const history = useRideStore((state) => state.history);
  const tripId = useRideStore((state) => state.tripId);
  const rideStatus = useRideStore((state) => state.rideStatus);
  const safetyStatus = useRideStore((state) => state.safetyStatus);
  const startedAt = useRideStore((state) => state.startedAt);
  const connection = useRideStore((state) => state.connection);
  const guardians = useRideStore((state) => state.guardians);
  const booting = useRideStore((state) => state.booting);
  const refreshing = useRideStore((state) => state.refreshing);
  const refreshHistory = useRideStore((state) => state.refreshHistory);
  const askSos = useRideStore((state) => state.askSos);
  const tripEndedNote = useRideStore((state) => state.tripEndedNote);

  const joined = Boolean(joinedTripId && tripId && joinedTripId === tripId);
  const past = useMemo(
    () =>
      [...history]
        .filter((trip) => trip.status !== "active")
        .sort((a, b) => (b.startedAt ?? 0) - (a.startedAt ?? 0))
        .slice(0, 3),
    [history],
  );
  const linked = guardians;

  return (
    <Page
      title="Home"
      subtitle={`Hello, ${name.split(" ")[0]}`}
      refreshing={refreshing}
      onRefresh={() => void refreshHistory()}
    >
      <ApiStatusBanner onRetry={() => void refreshHistory()} />
      <View style={styles.hello}>
        <DoodleAvatar name={name} size={72} />
      </View>

      {booting ? <ScreenState kind="loading" title="Loading your trips" /> : null}

      {!joined ? (
        <View style={[styles.card, { backgroundColor: colors.bgRaised }]}>
          <AppText variant="title" style={{ fontSize: 22, lineHeight: 28 }}>
            Enter your cabin code
          </AppText>
          <AppText variant="body" style={{ color: colors.inkMuted }}>
            The code on the cab screen joins you to this ride. Until then, only past rides are here.
          </AppText>
          <Button label="Enter cabin code" onPress={() => router.push("/code")} />
          <Button label="Add guardian" tone="ghost" onPress={() => router.push("/profile")} />
        </View>
      ) : (
        <View style={[styles.card, { backgroundColor: colors.bgRaised }]}>
          <StatusChip
            label={rideStatus === "ended" ? "Safe" : connection === "live" ? "Connected" : "Connecting"}
            tone={presenceTone(rideStatus === "ended" ? "Safe" : "On Ride", safetyStatus)}
          />
          <AppText variant="title" style={{ fontSize: 22, lineHeight: 28 }}>
            {rideStatus === "ended" ? "This journey is over" : "You’re on a ride"}
          </AppText>
          <AppText variant="body" style={{ color: colors.inkMuted }}>
            {rideDuration(startedAt, rideStatus === "ended" ? Date.now() : null)}
            {safetyStatus === "safe" ? " · Looking safe" : safetyStatus === "caution" ? " · Check in" : safetyStatus === "emergency" ? " · Needs attention" : ""}
          </AppText>
          <AppText variant="strong">Your guardian can monitor this ride.</AppText>
          <AppText variant="caption" style={{ color: colors.inkMuted }}>
            {linked.length > 0
              ? `${linked.length} ${linked.length === 1 ? "person" : "people"} can follow along.`
              : "Add a guardian if you want someone to follow along."}
          </AppText>
          {tripEndedNote ? (
            <AppText variant="caption" style={{ color: colors.inkMuted }}>
              {tripEndedNote}
            </AppText>
          ) : null}
          <Button label="Add guardian" tone="ghost" onPress={() => router.push("/profile")} />
          {rideStatus !== "ended" ? (
            <View style={styles.sos}>
              <SosButton onPress={askSos} />
            </View>
          ) : null}
        </View>
      )}

      {past.length > 0 ? (
        <InsetGroup header="Previous rides">
          {past.map((trip) => (
            <TripHistoryCard
              key={historyTripKey(trip)}
              title={trip.passenger || "Your ride"}
              meta={[trip.driverName || null, trip.startedAt ? rideDate(trip.startedAt) : null, `score ${trip.score}`]
                .filter(Boolean)
                .join(" · ")}
              status={trip.safetyStatus}
              onPress={() => {
                const qs = trip.startedAt != null ? `?startedAt=${encodeURIComponent(String(trip.startedAt))}` : "";
                router.push(`/trip/${trip.id}${qs}`);
              }}
            />
          ))}
        </InsetGroup>
      ) : !booting && !joined ? (
        <ScreenState kind="empty" title="No past rides" body="When a ride ends, it will show up here." />
      ) : null}
    </Page>
  );
}

const styles = StyleSheet.create({
  hello: { alignItems: "flex-start", marginBottom: 12 },
  card: { borderRadius: 22, padding: 16, gap: 10, marginBottom: 16 },
  sos: { alignItems: "flex-end", marginTop: 4 },
});
