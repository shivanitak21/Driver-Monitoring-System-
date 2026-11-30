import { useMemo } from "react";
import { View } from "react-native";
import { router } from "expo-router";

import { Page } from "@/components/layout/Page";
import { TripHistoryCard } from "@/components/trips/TripHistoryCard";
import { ApiStatusBanner } from "@/components/system/ApiStatusBanner";
import { Button } from "@/components/ui/Button";
import { InsetGroup } from "@/components/ui/InsetGroup";
import { ScreenState } from "@/components/ui/ScreenState";
import { rideDate } from "@/constants/format";
import { pastTrips } from "@/data/fleet";
import { useLiveApiRefresh } from "@/hooks/useLiveApiRefresh";
import { useRideStore } from "@/stores/useRideStore";
import { useSessionStore } from "@/stores/useSessionStore";
import { historyTripKey, type HistoryRide } from "@/types/domain";

/** Trips for the signed-in person. Live tracking stays on the Live tab. */
export function TripsScreen() {
  useLiveApiRefresh("all");
  const liveMode = useRideStore((state) => state.liveMode);
  const history = useRideStore((state) => state.history);
  const refreshing = useRideStore((state) => state.refreshing);
  const refreshHistory = useRideStore((state) => state.refreshHistory);
  const refreshAll = useRideStore((state) => state.refreshAll);
  const openTrip = useRideStore((state) => state.openTrip);
  const role = useSessionStore((state) => state.session?.role);
  const joinedTripId = useSessionStore((state) => state.joinedTripId);
  const passenger = role !== "guardian";

  const ordered = useMemo(() => {
    const rows = sortTrips(history);
    if (!passenger) return rows;
    return rows.filter((trip) => trip.status !== "active" || trip.id === joinedTripId);
  }, [history, passenger, joinedTripId]);

  return (
    <Page
      title="Rides"
      subtitle={passenger ? "Trips you joined" : "Rides you follow"}
      refreshing={refreshing}
      onRefresh={
        liveMode
          ? () => void refreshHistory().catch(() => refreshAll())
          : undefined
      }
    >
      <View style={{ marginBottom: 12, gap: 12 }}>
        <ApiStatusBanner onRetry={() => void refreshAll()} />
        {liveMode && passenger ? (
          <Button label="Add guardian" tone="ghost" onPress={() => router.push("/profile")} />
        ) : null}
      </View>

      {liveMode ? (
        ordered.length === 0 ? (
          <ScreenState
            kind="empty"
            title="No trips yet"
            body={
              passenger
                ? "Past rides show up here. Enter the cabin code when you get in."
                : "Ask your passenger to add this number in their app."
            }
            actionLabel={passenger ? "Enter cabin code" : undefined}
            onAction={passenger ? () => router.push("/code") : undefined}
          />
        ) : (
          <InsetGroup header={passenger ? "Your journeys" : "Following"}>
          {ordered.map((trip) => (
            <TripHistoryCard
              key={historyTripKey(trip)}
              title={trip.passenger || (passenger ? "Your ride" : "Ride")}
              meta={[
                trip.status === "active" ? "Live" : "Ended",
                trip.driverName || null,
                trip.startedAt ? rideDate(trip.startedAt) : null,
                `score ${trip.score}`,
                `${trip.alertCount} alerts`,
              ]
                .filter(Boolean)
                .join(" · ")}
              status={trip.safetyStatus}
              onPress={() => {
                if (trip.status === "active") {
                  void openTrip(trip.id)
                    .then(() => router.push("/"))
                    .catch(() => undefined);
                  return;
                }
                const qs =
                  trip.startedAt != null ? `?startedAt=${encodeURIComponent(String(trip.startedAt))}` : "";
                router.push(`/trip/${trip.id}${qs}`);
              }}
            />
          ))}
          </InsetGroup>
        )
      ) : (
        <InsetGroup header="On this phone">
        {pastTrips.map((trip) => (
          <TripHistoryCard
            key={trip.id}
            title={trip.destinationLabel}
            meta={`${trip.distanceKm.toFixed(1)} km`}
            status={trip.safetyStatus}
            onPress={() => router.push(`/trip/${trip.id}`)}
          />
        ))}
        </InsetGroup>
      )}
    </Page>
  );
}

function sortTrips(trips: HistoryRide[]) {
  return [...trips].sort((a, b) => {
    if (a.status !== b.status) return a.status === "active" ? -1 : 1;
    return (b.startedAt ?? 0) - (a.startedAt ?? 0);
  });
}
