import { services } from "@/services/createServices";
import type { GuardianRecording, GuardianSnapshot, SafetyAlert } from "@/types/domain";
import { rowsForTrip } from "@/utils/tripScope";

function keysFor(rideId: string, tripId: string) {
  return [tripId, rideId].filter((id, index, all) => Boolean(id) && all.indexOf(id) === index);
}

async function listedFromKeys<T>(
  rideId: string,
  tripId: string,
  startedAt: number | null,
  load: (id: string, startedAt: number | null) => Promise<T[]>,
): Promise<T[]> {
  if (!services.api) return [];
  let best: T[] = [];
  let lastError: unknown = null;
  for (const key of keysFor(rideId, tripId)) {
    try {
      const rows = await load(key, startedAt);
      if (rows.length > best.length) best = rows;
    } catch (error) {
      lastError = error;
    }
  }
  if (best.length === 0 && lastError) throw lastError;
  return best;
}

export function loadTripAlerts(
  rideId: string,
  tripId: string,
  startedAt: number | null,
  endedAt: number | null,
): Promise<SafetyAlert[]> {
  return rowsForTrip(startedAt, endedAt, (row) => row.at, (focus) =>
    listedFromKeys(rideId, tripId, focus, (id, at) => services.api!.listAlerts(id, "all", undefined, at)),
  );
}

export function loadTripSnapshots(
  rideId: string,
  tripId: string,
  startedAt: number | null,
  endedAt: number | null,
): Promise<GuardianSnapshot[]> {
  return rowsForTrip(startedAt, endedAt, (row) => row.at, (focus) =>
    listedFromKeys(rideId, tripId, focus, (id, at) => services.api!.listSnapshots(id, at)),
  );
}

export function loadTripRecordings(
  rideId: string,
  tripId: string,
  startedAt: number | null,
  endedAt: number | null,
): Promise<GuardianRecording[]> {
  return rowsForTrip(startedAt, endedAt, (row) => row.startedAt, (focus) =>
    listedFromKeys(rideId, tripId, focus, (id, at) => services.api!.listRecordings(id, at)),
  );
}
