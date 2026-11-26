import type { HistoryRide, PassengerLink, SafetyStatus } from "@/types/domain";

export type FamilyPerson = {
  id: string;
  name: string;
  trip: HistoryRide | null;
};

export type Presence = "Live" | "On Ride" | "Offline" | "Safe";

export function familyPeople(passengers: PassengerLink[], history: HistoryRide[]): FamilyPerson[] {
  const newest = [...history].sort((a, b) => (b.startedAt ?? 0) - (a.startedAt ?? 0));
  const tripFor = (id: string, name: string) => {
    const mine = newest.filter((trip) => (id ? trip.passengerId === id : trip.passenger === name));
    return mine.find((trip) => trip.status === "active") ?? mine[0] ?? null;
  };

  if (passengers.length > 0) {
    return passengers.map((person) => ({
      id: person.passengerId || person.id,
      name: person.name || person.phone || "Family",
      trip: tripFor(person.passengerId, person.name),
    }));
  }

  const seen = new Set<string>();
  const people: FamilyPerson[] = [];
  for (const trip of newest) {
    const id = trip.passengerId || trip.passenger;
    if (!id || seen.has(id)) continue;
    seen.add(id);
    people.push({
      id,
      name: trip.passenger || "Family",
      trip: tripFor(trip.passengerId, trip.passenger),
    });
  }
  return people;
}

export function presenceOf(
  person: FamilyPerson | null,
  live: {
    tripId: string | null;
    publisherOnline: boolean;
    deviceState: string;
    safetyStatus: SafetyStatus;
    rideEnded?: boolean;
  },
): Presence {
  const trip = person?.trip;
  if (!trip) return "Offline";
  if (trip.status !== "active" || live.rideEnded) return "Safe";
  const watching = live.tripId === trip.id;
  const online = watching && (live.publisherOnline || live.deviceState === "online");
  if (online) return "Live";
  return "On Ride";
}

export function presenceTone(presence: Presence, safety: SafetyStatus | null): "ok" | "warn" | "danger" | "muted" {
  if (safety === "emergency") return "danger";
  if (safety === "caution") return "warn";
  if (presence === "Live" || presence === "Safe" || presence === "On Ride") return "ok";
  return "muted";
}

export function rideDuration(startedAt: number | null, endedAt: number | null) {
  if (!startedAt) return "—";
  const end = endedAt ?? Date.now();
  const minutes = Math.max(0, Math.round((end - startedAt) / 60000));
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  return `${hours}h ${minutes % 60}m`;
}
