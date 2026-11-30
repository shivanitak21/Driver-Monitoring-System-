import type { HistoryRide } from "@/types/domain";

/** Clock skew before trip start still belongs to that trip. */
const WINDOW_BEFORE_MS = 15_000;
/** Uploads can land shortly after the trip is marked ended. */
const WINDOW_AFTER_MS = 3 * 60_000;

type TripPoint = Pick<HistoryRide, "id" | "rideId" | "startedAt" | "endedAt">;

function sameCar(a: Pick<HistoryRide, "id" | "rideId">, b: Pick<HistoryRide, "id" | "rideId">) {
  if (a.rideId && b.rideId && a.rideId === b.rideId) return true;
  if (a.rideId && a.rideId === b.id) return true;
  if (b.rideId && b.rideId === a.id) return true;
  return a.id === b.id;
}

/** Inclusive end of this trip's window, capped before the next trip on the same car. */
export function windowEnd(trip: TripPoint, history: TripPoint[]): number | null {
  const next =
    trip.startedAt == null
      ? undefined
      : history
          .filter(
            (row) =>
              row.id !== trip.id &&
              sameCar(row, trip) &&
              row.startedAt != null &&
              row.startedAt > trip.startedAt!,
          )
          .sort((a, b) => (a.startedAt ?? 0) - (b.startedAt ?? 0))[0];
  const beforeNext = next?.startedAt != null ? next.startedAt - 1 : null;
  const slackEnd = trip.endedAt != null ? trip.endedAt + WINDOW_AFTER_MS : null;
  if (beforeNext == null) return slackEnd;
  if (slackEnd == null) return beforeNext;
  return Math.min(slackEnd, beforeNext);
}

/** True when `at` falls inside the trip that started at `startedAt` and closed by `endedAt`. */
export function inTripWindow(
  at: number | null | undefined,
  startedAt: number | null,
  endedAt: number | null,
): boolean {
  if (startedAt == null) return true;
  if (at == null || !Number.isFinite(at)) return false;
  if (at < startedAt - WINDOW_BEFORE_MS) return false;
  if (endedAt != null && Number.isFinite(endedAt) && at > endedAt) return false;
  return true;
}

/**
 * Prefer the startedAt query. If it comes back empty or belongs to another trip,
 * load the ride list and keep only rows inside this trip's window.
 */
export async function rowsForTrip<T>(
  startedAt: number | null,
  endedAt: number | null,
  timeOf: (row: T) => number | null | undefined,
  load: (startedAt: number | null) => Promise<T[]>,
): Promise<T[]> {
  const keep = (rows: T[]) =>
    rows
      .filter((row) => inTripWindow(timeOf(row), startedAt, endedAt))
      .sort((a, b) => (timeOf(b) ?? 0) - (timeOf(a) ?? 0));

  let raw: T[] = [];
  try {
    raw = await load(startedAt);
  } catch (error) {
    if (startedAt == null) throw error;
    return keep(await load(null));
  }
  const kept = keep(raw);
  if (kept.length > 0 || startedAt == null) return kept;
  try {
    return keep(await load(null));
  } catch {
    return kept;
  }
}

export function parseEpoch(value: string | string[] | undefined): number | null {
  const raw = Array.isArray(value) ? value[0] : value;
  if (raw == null || raw === "") return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

export function tripMediaQuery(
  trip: TripPoint,
  history: TripPoint[],
): string {
  const q = new URLSearchParams();
  q.set("scope", "1");
  q.set("rideId", trip.rideId || trip.id);
  q.set("tripId", trip.id);
  if (trip.startedAt != null) q.set("startedAt", String(trip.startedAt));
  const end = windowEnd(trip, history);
  if (end != null) q.set("endedAt", String(end));
  return q.toString();
}

export function readTripScope(params: {
  scope?: string | string[];
  rideId?: string | string[];
  tripId?: string | string[];
  startedAt?: string | string[];
  endedAt?: string | string[];
}) {
  const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";
  const startedAt = parseEpoch(params.startedAt);
  const endedAt = parseEpoch(params.endedAt);
  return {
    scoped: one(params.scope) === "1" || startedAt != null,
    rideId: one(params.rideId),
    tripId: one(params.tripId),
    startedAt,
    endedAt,
  };
}
