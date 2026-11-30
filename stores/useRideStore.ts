import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import AsyncStorage from "@react-native-async-storage/async-storage";

import {
  DEVICE_ID,
  LIVE_TRIP_ID,
  driverProfile,
  initialGuardians,
  initialSeats,
  passenger,
} from "@/data/fleet";
import { DESTINATION_LABEL, ORIGIN_LABEL, labelAt, routeTotalM, sampleAt, shiftCoordinate } from "@/data/route";
import { defaultDeviceId, defaultRideId } from "@/services/api/config";
import { currentAuthToken } from "@/services/api/authToken";
import { ApiError } from "@/services/api/http";
import { mergeAnalysis, tripIdFromCurrent } from "@/services/api/normalize";
import type { AlertStatusFilter, RideDto } from "@/services/api/types";
import { describeServiceError, services } from "@/services/createServices";
import { useSessionStore } from "@/stores/useSessionStore";
import { rowsForTrip, windowEnd } from "@/utils/tripScope";

/** 401 already clears the session. Background calls must not surface that as a red screen. */
function rethrowUnlessSignedOut(error: unknown): void {
  if (error instanceof ApiError && (error.status === 401 || /sign in required/i.test(error.detail))) return;
  throw error;
}
import { assess, riskLine, type RiskAssessment } from "@/services/risk";
import type {
  AlertKind,
  AnalysisSide,
  CallMode,
  CallSession,
  Coordinate,
  DriverState,
  Guardian,
  GuardianNotice,
  GuardianRecording,
  GuardianSnapshot,
  HistoryRide,
  LiveFrame,
  MediaChannel,
  PassengerLink,
  RideAnalysis,
  SafetyAlert,
  SafetyStatus,
  Seat,
  TalkSession,
  VideoSession,
} from "@/types/domain";

let sequence = 1;
function uid(prefix: string) {
  sequence += 1;
  return `${prefix}-${sequence}`;
}

const HOUR = 1000 * 60 * 60;

const COPY: Record<AlertKind, { title: string; detail: string; evidence?: boolean }> = {
  harsh_braking: {
    title: "Harsh braking",
    detail: "Longitudinal deceleration crossed the ride threshold.",
    evidence: true,
  },
  route_deviation: {
    title: "Route deviation",
    detail: "The vehicle left the expected corridor toward UB City.",
  },
  suspicious_activity: {
    title: "Suspicious activity",
    detail: "Cabin model flagged an unusual object above the confidence gate.",
    evidence: true,
  },
  drowsiness: {
    title: "Driver drowsiness",
    detail: "Driver monitor held a drowsiness and eye-state signal.",
    evidence: true,
  },
  distraction: {
    title: "Driver distraction",
    detail: "Gaze left the road corridor. Attention points were applied.",
    evidence: true,
  },
  seat_occupancy: {
    title: "Seat occupancy",
    detail: "Rear left remains occupied. The front passenger seat is empty.",
  },
  sos: {
    title: "SOS raised",
    detail: "Incident signal published for the guardians sharing this ride.",
    evidence: true,
  },
};

function assessmentFor(kind: AlertKind): RiskAssessment {
  switch (kind) {
    case "distraction":
      return assess(["distraction@0.74", "gaze:off-road@0.66"], null, false);
    case "drowsiness":
      return assess(["drowsiness@0.81", "eye_state:closed@0.70"], null, false);
    case "suspicious_activity":
      return assess(["activity:Phone Use@0.80"], { event: "unusual_object", confidence: 0.72 }, false);
    case "sos":
      return assess([], null, true);
    default:
      return assess([], null, false);
  }
}

function severityFor(kind: AlertKind): SafetyAlert["severity"] {
  if (kind === "sos") return "critical";
  if (kind === "suspicious_activity") return "high";
  if (kind === "seat_occupancy") return "info";
  return "medium";
}

function makeAlert(
  kind: AlertKind,
  coordinate: Coordinate,
  locationLabel: string,
  options?: { id?: string; at?: number; acknowledged?: boolean; tripId?: string },
): SafetyAlert {
  const copy = COPY[kind];
  return {
    id: options?.id ?? uid(kind),
    tripId: options?.tripId ?? LIVE_TRIP_ID,
    kind,
    severity: severityFor(kind),
    title: copy.title,
    detail: copy.detail,
    at: options?.at ?? Date.now(),
    locationLabel,
    coordinate,
    acknowledged: options?.acknowledged ?? false,
    evidenceId: copy.evidence ? uid("evidence") : undefined,
    origin: "simulated",
  };
}

const calm = assess([], null, false);
const startDistance = routeTotalM * 0.14;
const startSample = sampleAt(startDistance);

function statusFrom(alerts: SafetyAlert[], risk: RiskAssessment): SafetyStatus {
  const open = alerts.filter((alert) => !alert.acknowledged && alert.tripId === LIVE_TRIP_ID);
  if (open.some((alert) => alert.kind === "sos" || alert.severity === "critical")) return "emergency";
  if (risk.severity === "critical" || risk.severity === "high") return "emergency";
  if (open.some((alert) => alert.severity === "high" || alert.severity === "medium")) return "caution";
  if (risk.severity === "medium") return "caution";
  return "safe";
}

function safetyIndex(status: SafetyStatus, score: number) {
  if (status === "emergency") return Math.max(8, 32 - score);
  if (status === "caution") return Math.max(46, 80 - score * 4);
  return Math.min(98, Math.max(84, 100 - score * 3));
}

function pointBack(ratio: number) {
  return sampleAt(routeTotalM * ratio).coordinate;
}

const earlier = pointBack(0.62);
const yesterdayPoint = pointBack(0.22);

const seededAlerts: SafetyAlert[] = [
  makeAlert("distraction", earlier, "Trinity Circle", {
    id: "alert-distraction",
    at: Date.now() - 1000 * 60 * 8,
    acknowledged: false,
  }),
  makeAlert("route_deviation", pointBack(0.33), "Old Madras Road", {
    id: "alert-deviation",
    at: Date.now() - 1000 * 60 * 18,
    acknowledged: true,
  }),
  makeAlert("seat_occupancy", pointBack(0.5), "Cubbon Park edge", {
    id: "alert-seats",
    at: Date.now() - 1000 * 60 * 15,
    acknowledged: true,
  }),
  makeAlert("harsh_braking", pointBack(0.4), "Old Madras Road", {
    id: "alert-brake",
    at: Date.now() - 1000 * 60 * 24,
    acknowledged: true,
  }),
  makeAlert("drowsiness", yesterdayPoint, "UB City", {
    id: "alert-drowsy",
    at: Date.now() - HOUR * 26,
    acknowledged: true,
    tripId: "ride-1790",
  }),
  makeAlert("suspicious_activity", yesterdayPoint, "Cubbon Park edge", {
    id: "alert-suspicious",
    at: Date.now() - HOUR * 24 * 6,
    acknowledged: false,
    tripId: "ride-1702",
  }),
];

export type ConnectionState = "idle" | "connecting" | "live" | "degraded" | "error";

type RideState = {
  liveMode: boolean;
  rideId: string;
  /** Journey id from GET /v1/me/trips. Null until a trip is opened. */
  tripId: string | null;
  deviceId: string;
  driverName: string;
  tripEndedNote: string | null;
  booting: boolean;
  refreshing: boolean;
  connection: ConnectionState;
  connectionError: string | null;
  lastSyncedAt: number | null;
  follow: boolean;
  offlineOverride: boolean;
  feedFault: boolean;
  cabinConsent: boolean;
  showDeviceLocation: boolean;
  deviceFix: Coordinate | null;
  routeShift: Coordinate | null;
  sosPrompt: boolean;
  distanceM: number;
  direction: 1 | -1;
  position: Coordinate;
  /** True only after the ride payload supplies a coordinate. The phone fix never sets this. */
  positionFromApi: boolean;
  heading: number;
  speedKmh: number | null;
  trail: Coordinate[];
  route: Coordinate[];
  etaMin: number | null;
  leg: "outbound" | "return";
  risk: RiskAssessment;
  driverState: DriverState;
  driverUntil: number;
  safetyStatus: SafetyStatus;
  score: number;
  seats: Seat[];
  passengerName: string;
  deviceState: string;
  publisherOnline: boolean;
  rideStatus: "active" | "ended";
  startedAt: number | null;
  endedAt: number | null;
  updatedAt: string | null;
  shareLink: string | null;
  history: HistoryRide[];
  passengers: PassengerLink[];
  analysis: RideAnalysis | null;
  analysisError: string | null;
  frameDms: LiveFrame | null;
  frameCms: LiveFrame | null;
  videoSession: VideoSession | null;
  talkSession: TalkSession | null;
  activeRecording: GuardianRecording | null;
  recordings: GuardianRecording[];
  /** Live videos captured on this phone. Not replaced by the server list. */
  phoneClips: GuardianRecording[];
  snapshots: GuardianSnapshot[];
  fired: string[];
  alerts: SafetyAlert[];
  guardians: Guardian[];
  notices: GuardianNotice[];
  call: CallSession | null;
  tick: (dtMs: number) => void;
  setFollow: (value: boolean) => void;
  acknowledge: (id: string) => Promise<void>;
  acknowledgeAll: () => Promise<void>;
  askSos: () => void;
  cancelSos: () => void;
  confirmSos: () => Promise<void>;
  shareTrip: () => Promise<void>;
  toggleSharing: (id: string) => Promise<void>;
  updateGuardian: (
    id: string,
    patch: { name?: string; relationship?: string; notify?: boolean; watch?: boolean; talk?: boolean },
  ) => Promise<void>;
  addGuardian: (input: { name: string; relationship: string; phone: string }) => Promise<void>;
  removeGuardian: (id: string) => Promise<void>;
  leavePassenger: (id: string) => Promise<void>;
  openTrip: (tripId: string) => Promise<void>;
  setCabinConsent: (value: boolean) => void;
  setFeedFault: (value: boolean) => void;
  setOfflineOverride: (value: boolean) => void;
  setShowDeviceLocation: (value: boolean) => void;
  setDeviceFix: (fix: Coordinate | null) => void;
  placeOnPhone: (fix: Coordinate) => void;
  startCall: (mode: CallMode) => void;
  patchCall: (patch: Partial<CallSession>) => void;
  endCall: () => void;
  applyRide: (ride: RideDto) => void;
  prependAlert: (alert: SafetyAlert) => void;
  patchAnalysis: (channel: MediaChannel, side: AnalysisSide) => void;
  setConnection: (connection: ConnectionState, error?: string | null) => void;
  bootstrapLive: () => Promise<void>;
  refreshAlerts: (
    status?: AlertStatusFilter,
    channel?: MediaChannel,
    startedAt?: number | null,
  ) => Promise<void>;
  refreshGuardians: () => Promise<void>;
  refreshNotices: () => Promise<void>;
  refreshCabin: () => Promise<void>;
  refreshHistory: () => Promise<void>;
  refreshAnalysis: () => Promise<void>;
  refreshFrames: () => Promise<void>;
  /** Starts Watch (GET /video). Do not call from generic refresh. */
  startWatch: () => Promise<void>;
  /** Stops Watch (POST /video/cancel). */
  stopWatch: () => Promise<void>;
  /** Speak: phone mic → cabin (POST /video/talk). */
  startTalk: () => Promise<void>;
  stopTalk: () => Promise<void>;
  /** Guardian cabin recording (POST /recordings). */
  startRecording: () => Promise<void>;
  stopRecording: () => Promise<void>;
  refreshRecordings: () => Promise<void>;
  addPhoneClip: (clip: GuardianRecording) => void;
  /** Server-side snap of live still (POST /snapshots). */
  takeSnapshot: (channel: MediaChannel) => Promise<GuardianSnapshot>;
  refreshSnapshots: () => Promise<void>;
  refreshAll: () => Promise<void>;
  publishTelemetry: (fix: Coordinate) => Promise<void>;
};

function deriveMotion(distanceM: number, direction: 1 | -1) {
  const sampled = sampleAt(distanceM);
  const heading = direction === 1 ? sampled.heading : (sampled.heading + 180) % 360;
  const speedKmh = Math.round(30 + 8 * Math.sin(distanceM / 320));
  const remaining = direction === 1 ? routeTotalM - distanceM : distanceM;
  const etaMin = Math.max(1, Math.round(remaining / Math.max(speedKmh / 3.6, 1) / 60));
  return { position: sampled.coordinate, heading, speedKmh, etaMin };
}

const initialMotion = deriveMotion(startDistance, 1);
const liveMode = services.live;

function rideKeys(rideId: string, tripId: string | null): string[] {
  return [rideId, tripId ?? ""].filter((id, index, all) => Boolean(id) && all.indexOf(id) === index);
}

async function readAnalysis(rideId: string, tripId: string | null): Promise<RideAnalysis | null> {
  if (!services.api) return null;
  let merged: RideAnalysis | null = null;
  for (const id of rideKeys(rideId, tripId)) {
    const [plain, dms, cms] = await Promise.all([
      services.api.getAnalysis(id).catch(() => null),
      services.api.getAnalysis(id, "dms").catch(() => null),
      services.api.getAnalysis(id, "cms").catch(() => null),
    ]);
    merged = mergeAnalysis(merged, plain, dms, cms);
  }
  return merged && (merged.dms || merged.cms) ? merged : merged;
}

async function readAlerts(
  rideId: string,
  tripId: string | null,
  startedAt: number | null,
): Promise<SafetyAlert[]> {
  if (!services.api) return [];
  let best: SafetyAlert[] = [];
  let lastError: unknown = null;
  for (const id of rideKeys(rideId, tripId)) {
    try {
      const rows = await services.api.listAlerts(id, "all", undefined, startedAt);
      if (rows.length > best.length) best = rows;
    } catch (error) {
      lastError = error;
    }
  }
  if (best.length === 0 && lastError) throw lastError;
  return best;
}

function alertsForTrip(
  rideId: string,
  tripId: string | null,
  startedAt: number | null,
  endedAt: number | null,
  history: HistoryRide[],
) {
  const end = windowEnd({ id: tripId ?? "", rideId, startedAt, endedAt }, history);
  return rowsForTrip<SafetyAlert>(startedAt, end, (alert) => alert.at, (focus) =>
    readAlerts(rideId, tripId, focus),
  );
}

function mergeAlert(alerts: SafetyAlert[], alert: SafetyAlert): SafetyAlert[] {
  const without = alerts.filter((item) => item.id !== alert.id);
  return [alert, ...without].sort((a, b) => b.at - a.at);
}

export const useRideStore = create<RideState>()(
  persist(
    (set, get) => ({
      liveMode,
      rideId: defaultRideId(),
      tripId: null,
      deviceId: defaultDeviceId(),
      driverName: "",
      tripEndedNote: null,
      booting: true,
      refreshing: false,
      connection: liveMode ? "connecting" : "idle",
      connectionError: null,
      lastSyncedAt: null,
      follow: true,
      offlineOverride: false,
      feedFault: false,
      cabinConsent: true,
      showDeviceLocation: false,
      deviceFix: null,
      routeShift: null,
      sosPrompt: false,
      distanceM: startDistance,
      direction: 1,
      position: initialMotion.position,
      positionFromApi: false,
      heading: initialMotion.heading,
      speedKmh: liveMode ? null : initialMotion.speedKmh,
      trail: liveMode ? [] : [initialMotion.position],
      route: [],
      etaMin: liveMode ? null : initialMotion.etaMin,
      leg: "outbound",
      risk: calm,
      driverState: "attentive",
      driverUntil: 0,
      safetyStatus: "safe",
      score: 98,
      seats: liveMode ? [] : initialSeats,
      passengerName: liveMode ? "" : passenger.name,
      deviceState: liveMode ? "unknown" : "online",
      publisherOnline: false,
      rideStatus: "active",
      startedAt: null,
      endedAt: null,
      updatedAt: null,
      shareLink: `vms://trip/${defaultRideId()}`,
      history: [],
      passengers: [],
      analysis: null,
      analysisError: null,
      frameDms: null,
      frameCms: null,
      videoSession: null,
      talkSession: null,
      activeRecording: null,
      recordings: [],
      phoneClips: [],
      snapshots: [],
      fired: [],
      alerts: liveMode ? [] : seededAlerts,
      guardians: liveMode ? [] : initialGuardians,
      notices: liveMode
        ? []
        : [
            {
              id: "notice-seed",
              at: Date.now() - 1000 * 60 * 42,
              title: "Trip shared",
              body: `${passenger.name} is en route to ${DESTINATION_LABEL}.`,
              guardianNames: ["Priya Shah", "Kabir Shah"],
              origin: "simulated",
            },
          ],
      call: null,
      tick: (dtMs) => {
        if (get().liveMode) return;
        const state = get();
        const speedKmh = state.speedKmh ?? 0;
        let distanceM = state.distanceM + state.direction * (speedKmh / 3.6) * (dtMs / 1000);
        let direction = state.direction;
        let leg = state.leg;
        if (distanceM >= routeTotalM) {
          distanceM = routeTotalM;
          direction = -1;
          leg = "return";
        } else if (distanceM <= 0) {
          distanceM = 0;
          direction = 1;
          leg = "outbound";
        }

        const motion = deriveMotion(distanceM, direction);
        const position = shiftCoordinate(motion.position, state.routeShift);
        const trail = [...state.trail, position].slice(-18);
        let risk = state.risk;
        let driverState = state.driverState;
        let driverUntil = state.driverUntil;
        let alerts = state.alerts;
        const fired = [...state.fired];

        if (direction === 1) {
          const ratio = distanceM / routeTotalM;
          for (const cue of [
            { id: "cue-deviation", at: 0.3, kind: "route_deviation" as const },
            { id: "cue-distract", at: 0.48, kind: "distraction" as const },
            { id: "cue-brake", at: 0.66, kind: "harsh_braking" as const },
            { id: "cue-seat", at: 0.82, kind: "seat_occupancy" as const },
          ]) {
            if (fired.includes(cue.id) || ratio < cue.at) continue;
            if (alerts.some((alert) => alert.id === cue.id)) {
              fired.push(cue.id);
              continue;
            }
            fired.push(cue.id);
            const locationLabel = state.routeShift ? "Near your phone" : labelAt(distanceM);
            alerts = [makeAlert(cue.kind, position, locationLabel, { id: cue.id }), ...alerts];
            const nextRisk = assessmentFor(cue.kind);
            if (nextRisk.score > 0) risk = nextRisk;
            if (cue.kind === "distraction") {
              driverState = "distracted";
              driverUntil = Date.now() + 45000;
            }
          }
        }

        if (driverUntil && Date.now() > driverUntil) {
          driverState = "attentive";
          driverUntil = 0;
          if (risk.severity !== "critical") risk = calm;
        }

        const nextStatus = statusFrom(alerts, risk);
        set({
          distanceM,
          direction,
          leg,
          position,
          heading: motion.heading,
          speedKmh: motion.speedKmh,
          etaMin: motion.etaMin,
          trail,
          risk,
          driverState,
          driverUntil,
          alerts,
          fired,
          safetyStatus: nextStatus,
          score: safetyIndex(nextStatus, risk.score),
        });
      },
      setFollow: (follow) => set({ follow }),
      acknowledge: async (id) => {
        const state = get();
        if (state.liveMode && useSessionStore.getState().session?.role === "passenger") return;
        if (state.liveMode && services.api) {
          try {
            const alert = await services.api.acknowledgeAlert(id);
            set({ alerts: mergeAlert(get().alerts, alert), lastSyncedAt: Date.now() });
          } catch (error) {
            set({ connectionError: describeServiceError(error) });
            rethrowUnlessSignedOut(error);
          }
          return;
        }
        set({
          alerts: state.alerts.map((alert) => (alert.id === id ? { ...alert, acknowledged: true } : alert)),
        });
      },
      acknowledgeAll: async () => {
        const state = get();
        if (state.liveMode && useSessionStore.getState().session?.role === "passenger") return;
        const open = state.alerts.filter((alert) => !alert.acknowledged);
        if (state.liveMode && services.api) {
          try {
            for (const alert of open) {
              await services.api.acknowledgeAlert(alert.id);
            }
            await get().refreshAlerts("all");
          } catch (error) {
            set({ connectionError: describeServiceError(error) });
            rethrowUnlessSignedOut(error);
          }
          return;
        }
        set({ alerts: state.alerts.map((alert) => ({ ...alert, acknowledged: true })) });
      },
      askSos: () => set({ sosPrompt: true }),
      cancelSos: () => set({ sosPrompt: false }),
      confirmSos: async () => {
        const state = get();
        try {
          const receipt = await services.sos.raise({
            rideId: state.rideId,
            coordinate: state.position,
            passenger: state.passengerName,
          });

        if (state.liveMode && services.api && state.tripId) {
          const [alerts, notices, ride] = await Promise.all([
            alertsForTrip(state.rideId, state.tripId, state.startedAt, state.endedAt, state.history),
            services.api.listNotices(state.rideId, state.startedAt),
            services.api.getRide(state.tripId),
          ]);
            get().applyRide(ride);
            set({
              sosPrompt: false,
              alerts,
              notices,
              lastSyncedAt: Date.now(),
              connectionError: null,
            });
            return;
          }

          const names = state.guardians.filter((guardian) => guardian.sharing).map((guardian) => guardian.name);
          const notice = await services.guardians.notify({
            names,
            title: "SOS",
            body: `${state.passengerName} raised SOS near ${labelAt(state.distanceM)}.`,
          });
          const alert = makeAlert("sos", state.position, labelAt(state.distanceM), {
            id: receipt.alertId ?? receipt.id,
            at: receipt.at,
          });
          const risk = assessmentFor("sos");
          set({
            sosPrompt: false,
            risk,
            safetyStatus: "emergency",
            score: Math.max(8, state.score - 20),
            alerts: [alert, ...state.alerts],
            guardians: state.guardians.map((guardian) =>
              guardian.sharing ? { ...guardian, lastNotifiedAt: Date.now() } : guardian,
            ),
            notices: [
              {
                id: uid("notice"),
                at: Date.now(),
                title: "SOS sent",
                body: notice.note || receipt.note,
                guardianNames: names,
                origin: "simulated",
              },
              ...state.notices,
            ],
          });
        } catch (error) {
          set({ sosPrompt: false, connectionError: describeServiceError(error) });
          rethrowUnlessSignedOut(error);
        }
      },
      shareTrip: async () => {
        const state = get();
        if (state.liveMode && useSessionStore.getState().session?.role === "guardian") {
          throw new Error("Only a passenger can share a trip.");
        }
        try {
          if (state.liveMode && services.api) {
            const shared = await services.api.shareTrip(state.rideId);
            const notices = await services.api.listNotices(state.rideId);
            set({
              shareLink: shared.link,
              notices,
              lastSyncedAt: Date.now(),
              connectionError: null,
            });
            return;
          }
          const names = state.guardians.filter((guardian) => guardian.sharing).map((guardian) => guardian.name);
          const shared = await services.guardians.shareTrip({ rideId: state.rideId, names });
          set({
            shareLink: shared.link,
            notices: [
              {
                id: uid("notice"),
                at: Date.now(),
                title: "Trip link refreshed",
                body: names.length
                  ? `${shared.link} shared with ${names.join(", ")}.`
                  : `${shared.link} refreshed. Nobody is sharing this ride.`,
                guardianNames: names,
                origin: "simulated",
              },
              ...state.notices,
            ],
          });
        } catch (error) {
          set({ connectionError: describeServiceError(error) });
          rethrowUnlessSignedOut(error);
        }
      },
      toggleSharing: async (id) => {
        const state = get();
        const current = state.guardians.find((guardian) => guardian.id === id);
        if (!current) return;
        if (state.liveMode && services.api) {
          try {
            const link = await services.api.patchGuardian(id, { notify: !current.sharing });
            set({
              guardians: state.guardians.map((guardian) => (guardian.id === link.id ? link : guardian)),
              connectionError: null,
            });
          } catch (error) {
            set({ connectionError: describeServiceError(error) });
            rethrowUnlessSignedOut(error);
          }
          return;
        }
        set({
          guardians: state.guardians.map((guardian) =>
            guardian.id === id ? { ...guardian, sharing: !guardian.sharing, notify: !guardian.sharing } : guardian,
          ),
        });
      },
      updateGuardian: async (id, patch) => {
        const state = get();
        if (state.liveMode && services.api) {
          try {
            const link = await services.api.patchGuardian(id, patch);
            set({
              guardians: get().guardians.map((guardian) => (guardian.id === link.id ? link : guardian)),
              connectionError: null,
            });
          } catch (error) {
            set({ connectionError: describeServiceError(error) });
            rethrowUnlessSignedOut(error);
          }
          return;
        }
        set({
          guardians: state.guardians.map((guardian) =>
            guardian.id === id
              ? {
                  ...guardian,
                  ...patch,
                  sharing: patch.notify ?? guardian.sharing,
                }
              : guardian,
          ),
        });
      },
      addGuardian: async (input) => {
        const state = get();
        const phone = input.phone.trim();
        if (state.liveMode && services.api) {
          try {
            if (!phone) throw new Error("Phone is required.");
            await services.api.addGuardian(state.rideId, {
              name: input.name.trim(),
              relationship: input.relationship.trim(),
              phone,
              notify: true,
              watch: true,
              talk: true,
            });
            const guardians = await services.api.listGuardians();
            set({ guardians, connectionError: null, lastSyncedAt: Date.now() });
          } catch (error) {
            set({ connectionError: describeServiceError(error) });
            rethrowUnlessSignedOut(error);
          }
          return;
        }
        set({
          guardians: [
            ...state.guardians,
            {
              id: uid("guardian"),
              name: input.name.trim(),
              relationship: input.relationship.trim(),
              phone,
              sharing: true,
              notify: true,
              watch: true,
              talk: true,
              status: "linked",
              lastNotifiedAt: null,
            },
          ],
        });
      },
      removeGuardian: async (id) => {
        const state = get();
        if (state.liveMode && services.api) {
          try {
            await services.api.deleteGuardian(id);
            set({
              guardians: get().guardians.filter((guardian) => guardian.id !== id),
              connectionError: null,
            });
          } catch (error) {
            set({ connectionError: describeServiceError(error) });
            rethrowUnlessSignedOut(error);
          }
          return;
        }
        set({ guardians: get().guardians.filter((guardian) => guardian.id !== id) });
      },
      leavePassenger: async (id) => {
        if (!services.api) return;
        try {
          await services.api.leavePassenger(id);
          set({
            passengers: get().passengers.filter((person) => person.id !== id),
            connectionError: null,
          });
          await get().refreshHistory();
        } catch (error) {
          set({ connectionError: describeServiceError(error) });
          rethrowUnlessSignedOut(error);
        }
      },
      setCabinConsent: (cabinConsent) => set({ cabinConsent }),
      setFeedFault: (feedFault) => set({ feedFault }),
      setOfflineOverride: (offlineOverride) => set({ offlineOverride }),
      setShowDeviceLocation: (showDeviceLocation) => set({ showDeviceLocation }),
      setDeviceFix: (deviceFix) => set({ deviceFix }),
      placeOnPhone: (fix) => {
        const state = get();
        if (state.liveMode) {
          return;
        }
        const far =
          Math.abs(state.position.latitude - fix.latitude) > 0.02 ||
          Math.abs(state.position.longitude - fix.longitude) > 0.02;
        if (state.routeShift && !far) {
          set({ deviceFix: fix });
          return;
        }
        const sampled = sampleAt(state.distanceM);
        set({
          deviceFix: fix,
          routeShift: {
            latitude: fix.latitude - sampled.coordinate.latitude,
            longitude: fix.longitude - sampled.coordinate.longitude,
          },
          position: fix,
          trail: [fix],
          follow: true,
        });
      },
      startCall: (mode) =>
        set({
          call: {
            mode,
            phase: "requesting",
            startedAt: null,
            muted: false,
            hardware: false,
          },
        }),
      patchCall: (patch) => {
        const call = get().call;
        if (!call) return;
        set({ call: { ...call, ...patch } });
      },
      endCall: () => {
        const call = get().call;
        if (!call) return;
        set({ call: { ...call, phase: "ended" } });
        setTimeout(() => {
          if (get().call?.phase === "ended") set({ call: null });
        }, 700);
      },
      applyRide: (ride) => {
        const routePoints = Array.isArray(ride.route)
          ? ride.route.filter(
              (point): point is Coordinate =>
                !!point &&
                typeof point.latitude === "number" &&
                typeof point.longitude === "number" &&
                Number.isFinite(point.latitude) &&
                Number.isFinite(point.longitude),
            )
          : [];
        const coordinate =
          ride.position &&
          typeof ride.position.latitude === "number" &&
          typeof ride.position.longitude === "number"
            ? { latitude: ride.position.latitude, longitude: ride.position.longitude }
            : routePoints.length > 0
              ? routePoints[routePoints.length - 1]
              : null;
        const state = get();
        set({
          rideId: ride.id || state.rideId,
          tripId: ride.tripId || state.tripId,
          deviceId: ride.deviceId || state.deviceId || DEVICE_ID,
          driverName:
            ride.driver == null
              ? state.driverName
              : ride.driver.known && ride.driver.name
                ? ride.driver.name
                : "",
          passengerName: ride.passenger || state.passengerName,
          safetyStatus: ride.safetyStatus,
          driverState: ride.driverState,
          deviceState: ride.deviceState || state.deviceState,
          publisherOnline: typeof ride.publisherOnline === "boolean" ? ride.publisherOnline : state.publisherOnline,
          rideStatus: ride.status === "ended" ? "ended" : "active",
          startedAt: ride.startedAt ?? state.startedAt,
          endedAt: ride.endedAt ?? state.endedAt,
          updatedAt: ride.updatedAt || state.updatedAt,
          score: typeof ride.score === "number" ? ride.score : state.score,
          seats: Array.isArray(ride.seats) ? ride.seats : state.seats,
          shareLink: ride.shareLink || state.shareLink,
          etaMin: ride.etaMin === undefined ? state.etaMin : ride.etaMin,
          speedKmh: ride.speedKmh === undefined ? state.speedKmh : ride.speedKmh,
          heading: ride.heading === undefined || ride.heading === null ? state.heading : ride.heading,
          position: coordinate ?? state.position,
          positionFromApi: coordinate ? true : state.positionFromApi,
          follow: coordinate && !state.positionFromApi ? true : state.follow,
          trail: coordinate ? [...(state.positionFromApi ? state.trail : []), coordinate].slice(-40) : state.trail,
          route: routePoints.length > 0 ? routePoints : state.route,
          lastSyncedAt: Date.now(),
          connectionError: null,
        });
      },
      prependAlert: (alert) => {
        set({ alerts: mergeAlert(get().alerts, alert) });
      },
      patchAnalysis: (channel, side) => {
        const current = get().analysis;
        set({
          analysis: {
            deviceId: current?.deviceId || get().deviceId,
            updatedAt: side.at || Date.now(),
            dms: channel === "dms" ? side : current?.dms ?? null,
            cms: channel === "cms" ? side : current?.cms ?? null,
          },
        });
      },
      setConnection: (connection, error = null) => set({ connection, connectionError: error }),
      openTrip: async (tripKey) => {
        if (!services.api) return;
        const key = tripKey.trim();
        if (!key) return;
        set({ connection: "connecting", connectionError: null, tripEndedNote: null });
        try {
          const ride = await services.api.getRide(key);
          get().applyRide(ride);
          const channel = get().rideId;
          const startedAt = ride.startedAt;
          const [alerts, notices, analysis] = await Promise.all([
            alertsForTrip(channel, ride.tripId || key, startedAt, ride.endedAt ?? null, get().history),
            services.api.listNotices(channel, startedAt).catch(() => [] as GuardianNotice[]),
            readAnalysis(channel, ride.tripId || key),
          ]);
          const ended = ride.status === "ended";
          set({
            tripId: ride.tripId || key,
            alerts,
            notices,
            analysis,
            analysisError: null,
            booting: false,
            connection: "live",
            connectionError: null,
            tripEndedNote: ended
              ? "This journey is over. You can still open alerts and clips."
              : null,
            lastSyncedAt: Date.now(),
          });
          if (useSessionStore.getState().session?.role === "guardian" && !ended) {
            void get().refreshFrames();
          }
        } catch (error) {
          if (error instanceof ApiError && error.status === 410) {
            set({
              tripId: key,
              booting: false,
              connection: "live",
              rideStatus: "ended",
              tripEndedNote: "This journey is over. You can still open alerts and clips.",
              connectionError: null,
            });
            return;
          }
          set({
            booting: false,
            connection: "error",
            connectionError: describeServiceError(error),
          });
          rethrowUnlessSignedOut(error);
        }
      },
      bootstrapLive: async () => {
        if (!services.api) {
          set({ booting: false, connection: "idle", liveMode: false });
          return;
        }
        if (!currentAuthToken()) {
          set({
            booting: false,
            connection: "idle",
            liveMode: true,
            tripId: null,
            connectionError: null,
          });
          return;
        }
        set({
          liveMode: true,
          connection: "connecting",
          connectionError: null,
          booting: true,
          deviceFix: null,
          routeShift: null,
        });
        try {
          await services.api.health().catch(() => null);
          const [me, history] = await Promise.all([
            services.api.getMe(),
            services.api.listHistory(),
          ]);
          const session = useSessionStore.getState().session;
          if (session && (me.role !== session.role || me.personId !== session.personId)) {
            useSessionStore.getState().setSession({
              ...session,
              role: me.role,
              personId: me.personId || session.personId,
              name: me.name || session.name,
              phone: me.phone || session.phone,
            });
          }
          if (me.role === "guardian") {
            const passengers = await services.api.listPassengers();
            set({ passengers, guardians: [] });
          } else {
            const guardians = await services.api.listGuardians();
            set({ guardians, passengers: [] });
          }
          set({ history });
          const pending = useSessionStore.getState().pendingTripId;
          let currentId: string | null = pending || null;
          if (me.role === "passenger") {
            const joined = useSessionStore.getState().joinedTripId;
            const still = history.find((trip) => trip.id === joined && trip.status === "active");
            if (joined && !still && get().tripId !== joined) useSessionStore.getState().setJoinedTripId(null);
            if (pending || still?.id) useSessionStore.getState().setJoinedTripId(pending || still?.id || null);
            currentId = pending || still?.id || get().tripId || null;
          } else {
            currentId = pending || tripIdFromCurrent(me.currentTrip, history);
          }
          if (pending) useSessionStore.getState().setPendingTripId(null);
          if (!currentId) {
            if (me.role === "passenger" && useSessionStore.getState().joinedTripId) {
              set({
                booting: false,
                connection: "live",
                connectionError: null,
                lastSyncedAt: Date.now(),
              });
              return;
            }
            set({
              tripId: null,
              alerts: [],
              notices: [],
              booting: false,
              connection: "live",
              connectionError: null,
              rideStatus: "ended",
              lastSyncedAt: Date.now(),
            });
            return;
          }
          await get().openTrip(currentId);
        } catch (error) {
          if (
            error instanceof ApiError &&
            error.status === 403 &&
            /passenger or guardian/i.test(error.detail)
          ) {
            useSessionStore.getState().clearSession();
          }
          set({
            booting: false,
            connection: "error",
            connectionError: describeServiceError(error),
          });
        }
      },
      refreshAlerts: async (_status = "all", _channel, startedAt) => {
        if (!services.api || !get().tripId) return;
        set({ refreshing: true });
        try {
          const at = startedAt ?? get().startedAt;
          const alerts = await alertsForTrip(get().rideId, get().tripId, at, get().endedAt, get().history);
          set({
            alerts,
            refreshing: false,
            lastSyncedAt: Date.now(),
            connectionError: null,
          });
        } catch (error) {
          set({ refreshing: false, connectionError: describeServiceError(error) });
          rethrowUnlessSignedOut(error);
        }
      },
      refreshGuardians: async () => {
        if (!services.api) return;
        const role = useSessionStore.getState().session?.role;
        set({ refreshing: true });
        try {
          if (role === "guardian") {
            const passengers = await services.api.listPassengers();
            set({ passengers, refreshing: false, lastSyncedAt: Date.now(), connectionError: null });
            return;
          }
          const guardians = await services.api.listGuardians();
          set({ guardians, refreshing: false, lastSyncedAt: Date.now(), connectionError: null });
        } catch (error) {
          set({ refreshing: false, connectionError: describeServiceError(error) });
          rethrowUnlessSignedOut(error);
        }
      },
      refreshNotices: async () => {
        if (!services.api || !get().tripId) return;
        try {
          const notices = await services.api.listNotices(get().rideId, get().startedAt);
          set({ notices, lastSyncedAt: Date.now(), connectionError: null });
        } catch (error) {
          set({ connectionError: describeServiceError(error) });
          rethrowUnlessSignedOut(error);
        }
      },
      refreshCabin: async () => {
        if (!services.api || !get().tripId) return;
        try {
          const cabin = await services.api.getCabin(get().rideId);
          set({
            driverState: cabin.driverState,
            seats: Array.isArray(cabin.seats) ? cabin.seats : get().seats,
            safetyStatus: cabin.safetyStatus,
            lastSyncedAt: Date.now(),
            connectionError: null,
          });
        } catch (error) {
          if (error instanceof ApiError && error.status === 410) {
            set({
              rideStatus: "ended",
              tripEndedNote: describeServiceError(error),
              connectionError: null,
            });
            return;
          }
          set({ connectionError: describeServiceError(error) });
          rethrowUnlessSignedOut(error);
        }
      },
      refreshHistory: async () => {
        if (!services.api) return;
        try {
          const history = await services.api.listHistory();
          set({ history, lastSyncedAt: Date.now(), connectionError: null });
        } catch (error) {
          set({ connectionError: describeServiceError(error) });
          rethrowUnlessSignedOut(error);
        }
      },
      refreshAnalysis: async () => {
        if (!services.api || !get().tripId) return;
        try {
          const analysis = await readAnalysis(get().rideId, get().tripId);
          const next = mergeAnalysis(get().analysis, analysis);
          set({
            analysis: next && (next.dms || next.cms) ? next : analysis ?? get().analysis,
            analysisError: null,
            lastSyncedAt: Date.now(),
          });
        } catch (error) {
          if (error instanceof ApiError && (error.status === 410 || error.status === 403)) {
            set({ analysisError: null });
            return;
          }
          set({ analysisError: describeServiceError(error) });
          rethrowUnlessSignedOut(error);
        }
      },
      refreshFrames: async () => {
        if (!services.api || !get().tripId) return;
        if (useSessionStore.getState().session?.role === "passenger") return;
        const rideId = get().rideId;
        const results = await Promise.allSettled([
          services.api.getLiveFrame(rideId, "dms"),
          services.api.getLiveFrame(rideId, "cms"),
        ]);
        const dms = results[0].status === "fulfilled" ? results[0].value : null;
        const cms = results[1].status === "fulfilled" ? results[1].value : null;
        const firstError =
          results[0].status === "rejected"
            ? results[0].reason
            : results[1].status === "rejected"
              ? results[1].reason
              : null;
        set({
          // Keep last good frame when a poll fails (404 while offline, etc.).
          frameDms: dms ?? get().frameDms,
          frameCms: cms ?? get().frameCms,
          lastSyncedAt: Date.now(),
          ...(dms || cms
            ? { connectionError: null }
            : firstError
              ? { connectionError: describeServiceError(firstError) }
              : {}),
        });
      },
      startWatch: async () => {
        if (!services.api) throw new Error("The phone is not connected to the API.");
        if (!get().tripId || !get().rideId) throw new Error("Open a ride before watching the cabin.");
        if (useSessionStore.getState().session?.role !== "guardian") {
          throw new Error("Only a guardian can watch the cabin.");
        }
        try {
          const videoSession = await services.api.getVideo(get().rideId, "all");
          set({
            videoSession,
            publisherOnline: videoSession.publisherOnline,
            lastSyncedAt: Date.now(),
            connectionError: null,
          });
        } catch (error) {
          set({ connectionError: describeServiceError(error) });
          rethrowUnlessSignedOut(error);
        }
      },
      stopWatch: async () => {
        if (!services.api) return;
        try {
          await services.api.cancelVideo(get().rideId);
          set({
            videoSession: null,
            lastSyncedAt: Date.now(),
            connectionError: null,
          });
        } catch (error) {
          set({ connectionError: describeServiceError(error) });
          rethrowUnlessSignedOut(error);
        }
      },
      startTalk: async () => {
        if (!services.api || !get().tripId) return;
        if (useSessionStore.getState().session?.role !== "guardian") {
          throw new Error("Only a guardian can talk into the cabin.");
        }
        try {
          const talkSession = await services.api.startTalk(get().rideId);
          set({
            talkSession,
            lastSyncedAt: Date.now(),
            connectionError: null,
          });
        } catch (error) {
          set({ connectionError: describeServiceError(error) });
          rethrowUnlessSignedOut(error);
        }
      },
      stopTalk: async () => {
        if (!services.api) return;
        try {
          await services.api.cancelTalk(get().rideId);
          set({
            talkSession: null,
            lastSyncedAt: Date.now(),
            connectionError: null,
          });
        } catch (error) {
          set({ connectionError: describeServiceError(error) });
          rethrowUnlessSignedOut(error);
        }
      },
      startRecording: async () => {
        if (!services.api || !get().tripId) return;
        if (useSessionStore.getState().session?.role !== "guardian") return;
        try {
          const recording = await services.api.startRecording(get().rideId);
          set({
            activeRecording: recording.status === "recording" ? recording : null,
            recordings: [recording, ...get().recordings.filter((item) => item.id !== recording.id)],
            lastSyncedAt: Date.now(),
            connectionError: null,
          });
        } catch (error) {
          set({ connectionError: describeServiceError(error) });
          rethrowUnlessSignedOut(error);
        }
      },
      stopRecording: async () => {
        if (!services.api) return;
        const active = get().activeRecording;
        if (!active) return;
        try {
          const recording = await services.api.cancelRecording(get().rideId, active.id);
          set({
            activeRecording: null,
            recordings: [recording, ...get().recordings.filter((item) => item.id !== recording.id)],
            lastSyncedAt: Date.now(),
            connectionError: null,
          });
          // Poll until ready/failed so videoUrl shows up in the library.
          if (recording.status === "stopping" || recording.status === "recording") {
            const id = recording.id;
            void (async () => {
              for (let i = 0; i < 45; i += 1) {
                await new Promise((resolve) => setTimeout(resolve, 4000));
                try {
                  await get().refreshRecordings();
                } catch {
                  continue;
                }
                const latest = get().recordings.find((item) => item.id === id);
                if (!latest || latest.status === "ready" || latest.status === "failed") break;
              }
            })();
          }
        } catch (error) {
          set({ connectionError: describeServiceError(error) });
          rethrowUnlessSignedOut(error);
        }
      },
      refreshRecordings: async () => {
        if (!services.api || !get().tripId) return;
        if (useSessionStore.getState().session?.role === "passenger") return;
        try {
          const at = get().startedAt;
          const end = windowEnd(
            { id: get().tripId ?? "", rideId: get().rideId, startedAt: at, endedAt: get().endedAt },
            get().history,
          );
          const recordings = await rowsForTrip<GuardianRecording>(at, end, (item) => item.startedAt, async (focus) => {
            const keys = rideKeys(get().rideId, get().tripId);
            let best: GuardianRecording[] = [];
            let lastError: unknown = null;
            for (const key of keys) {
              try {
                const rows = await services.api!.listRecordings(key, focus);
                if (rows.length > best.length) best = rows;
              } catch (error) {
                lastError = error;
              }
            }
            if (best.length === 0 && lastError) throw lastError;
            return best;
          });
          const active = recordings.find((item) => item.status === "recording") ?? null;
          set({
            recordings,
            activeRecording: active,
            lastSyncedAt: Date.now(),
            connectionError: null,
          });
        } catch (error) {
          set({ connectionError: describeServiceError(error) });
          rethrowUnlessSignedOut(error);
        }
      },
      addPhoneClip: (clip) => {
        set({ phoneClips: [clip, ...get().phoneClips.filter((item) => item.id !== clip.id)] });
      },
      takeSnapshot: async (channel) => {
        if (!services.api || !get().tripId) throw new Error("No open trip.");
        if (useSessionStore.getState().session?.role !== "guardian") {
          throw new Error("Only a guardian can snap the cabin.");
        }
        try {
          const snap = await services.api.createSnapshot(get().rideId, channel);
          set({
            snapshots: [snap, ...get().snapshots.filter((item) => item.id !== snap.id)],
            lastSyncedAt: Date.now(),
            connectionError: null,
          });
          return snap;
        } catch (error) {
          set({ connectionError: describeServiceError(error) });
          rethrowUnlessSignedOut(error);
        }
      },
      refreshSnapshots: async () => {
        if (!services.api || !get().tripId) return;
        if (useSessionStore.getState().session?.role === "passenger") return;
        try {
          const at = get().startedAt;
          const end = windowEnd(
            { id: get().tripId ?? "", rideId: get().rideId, startedAt: at, endedAt: get().endedAt },
            get().history,
          );
          const snapshots = await rowsForTrip<GuardianSnapshot>(at, end, (item) => item.at, async (focus) => {
            const keys = rideKeys(get().rideId, get().tripId);
            let best: GuardianSnapshot[] = [];
            let lastError: unknown = null;
            for (const key of keys) {
              try {
                const rows = await services.api!.listSnapshots(key, focus);
                if (rows.length > best.length) best = rows;
              } catch (error) {
                lastError = error;
              }
            }
            if (best.length === 0 && lastError) throw lastError;
            return best;
          });
          set({
            snapshots,
            lastSyncedAt: Date.now(),
            connectionError: null,
          });
        } catch (error) {
          set({ connectionError: describeServiceError(error) });
          rethrowUnlessSignedOut(error);
        }
      },
      refreshAll: async () => {
        if (!services.api) return;
        if (!currentAuthToken()) return;
        set({ refreshing: true });
        try {
          const history = await services.api.listHistory();
          const role = useSessionStore.getState().session?.role;
          if (role === "guardian") {
            const passengers = await services.api.listPassengers();
            set({ passengers, history });
          } else {
            const guardians = await services.api.listGuardians();
            set({ guardians, history });
          }
          const tripId = get().tripId;
          if (!tripId) {
            set({
              refreshing: false,
              connection: "live",
              connectionError: null,
              lastSyncedAt: Date.now(),
            });
            return;
          }
          const ride = await services.api.getRide(
            tripId,
            get().rideStatus === "ended" ? get().startedAt : null,
          );
          get().applyRide(ride);
          const channel = get().rideId;
          const [alerts, notices, analysis] = await Promise.all([
            alertsForTrip(channel, get().tripId, get().startedAt, get().endedAt, get().history),
            services.api.listNotices(channel, get().startedAt).catch(() => get().notices),
            readAnalysis(channel, get().tripId),
          ]);
          set({
            alerts,
            notices,
            analysis,
            analysisError: null,
            refreshing: false,
            connection: "live",
            connectionError: null,
            lastSyncedAt: Date.now(),
          });
          if (role === "guardian" && get().rideStatus !== "ended") {
            void get().refreshFrames();
          }
        } catch (error) {
          set({
            refreshing: false,
            connection: get().connection === "live" ? "degraded" : "error",
            connectionError: describeServiceError(error),
          });
          rethrowUnlessSignedOut(error);
        }
      },
      publishTelemetry: async (fix) => {
        if (!services.api || !get().liveMode || !get().tripId) return;
        if (useSessionStore.getState().session?.role !== "passenger") return;
        if (get().rideStatus === "ended") return;
        try {
          const state = get();
          const ride = await services.api.postTelemetry(state.rideId, {
            latitude: fix.latitude,
            longitude: fix.longitude,
          });
          get().applyRide(ride);
        } catch (error) {
          if (error instanceof ApiError && error.status === 410) {
            set({
              rideStatus: "ended",
              tripEndedNote: "This journey is over. You can still open alerts and clips.",
            });
          }
        }
      },
    }),
    {
      name: "vms",
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        cabinConsent: state.cabinConsent,
        showDeviceLocation: state.showDeviceLocation,
        offlineOverride: state.offlineOverride,
        ...(state.liveMode
          ? {}
          : {
              guardians: state.guardians,
              notices: state.notices,
              alerts: state.alerts,
              fired: state.fired,
            }),
      }),
      onRehydrateStorage: () => (state) => {
        if (!state?.liveMode) return;
        state.guardians = [];
        state.notices = [];
        state.fired = [];
        state.cabinConsent = true;
        state.connection = "connecting";
        state.booting = true;
      },
    },
  ),
);

function mergeFiltered(
  current: SafetyAlert[],
  incoming: SafetyAlert[],
  status: AlertStatusFilter,
): SafetyAlert[] {
  if (status === "all") return incoming;
  const incomingIds = new Set(incoming.map((alert) => alert.id));
  const kept = current.filter((alert) => {
    if (incomingIds.has(alert.id)) return false;
    if (status === "open") return alert.acknowledged;
    if (status === "emergency") return !(alert.severity === "high" || alert.severity === "critical");
    if (status === "caution") return !(alert.severity === "info" || alert.severity === "low" || alert.severity === "medium");
    return true;
  });
  return [...incoming, ...kept].sort((a, b) => b.at - a.at);
}

export function useSafetyIndex() {
  const liveMode = useRideStore((state) => state.liveMode);
  const safetyStatus = useRideStore((state) => state.safetyStatus);
  const score = useRideStore((state) => state.score);
  const alerts = useRideStore((state) => state.alerts);
  const risk = useRideStore((state) => state.risk);

  if (liveMode) {
    return {
      status: safetyStatus,
      index: score,
      line: riskLine(riskFromStatus(safetyStatus)),
      risk: riskFromStatus(safetyStatus),
    };
  }

  const status = statusFrom(alerts, risk);
  return {
    status,
    index: safetyIndex(status, risk.score),
    line: riskLine(risk),
    risk,
  };
}

function riskFromStatus(status: SafetyStatus): RiskAssessment {
  if (status === "emergency") return assess([], null, true);
  if (status === "caution") return assess(["caution@0.55"], null, false);
  return calm;
}

export function tripHeadline(leg: "outbound" | "return", local = false) {
  if (local) {
    return leg === "return"
      ? { from: "Nearby loop", to: "Your location", status: "Returning" }
      : { from: "Your location", to: "Nearby loop", status: "On route" };
  }
  if (leg === "return") {
    return { from: DESTINATION_LABEL, to: ORIGIN_LABEL, status: "Returning" };
  }
  return { from: ORIGIN_LABEL, to: DESTINATION_LABEL, status: "On route" };
}

export const rideMeta = {
  tripId: LIVE_TRIP_ID,
  deviceId: DEVICE_ID,
  passenger,
  driver: driverProfile,
  origin: ORIGIN_LABEL,
  destination: DESTINATION_LABEL,
};
