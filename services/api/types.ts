import type {
  AccountRole,
  AlertKind,
  AnalysisSide,
  Coordinate,
  DataOrigin,
  DriverState,
  MediaChannel,
  RideAnalysis,
  SafetyStatus,
  Seat,
  Severity,
} from "@/types/domain";

export type AlertStatusFilter = "all" | "open" | "emergency" | "caution";

export type RideDto = {
  id: string;
  deviceId: string;
  passenger: string;
  safetyStatus: SafetyStatus;
  driverState: DriverState;
  deviceState: string;
  etaMin: number | null;
  speedKmh: number | null;
  heading: number | null;
  score: number;
  shareLink: string;
  position: { latitude: number | null; longitude: number | null } | null;
  seats: Seat[];
  updatedAt: string;
  publisherOnline: boolean;
  status: "active" | "ended";
  startedAt: number | null;
  endedAt: number | null;
  /** Ordered GPS points for map (history open / ride payload). Max ~200. */
  route?: { latitude: number | null; longitude: number | null }[] | null;
  tripId?: string;
  driver?: {
    known: boolean;
    rosterKey: string;
    personId: string;
    name: string;
  } | null;
};

export type AlertDto = {
  id: string;
  tripId: string;
  kind: AlertKind;
  severity: Severity;
  title: string;
  detail: string;
  at: number;
  locationLabel: string;
  coordinate: { latitude: number | null; longitude: number | null } | null;
  acknowledged: boolean;
  evidenceId: string | null;
  origin: DataOrigin;
  orinType?: string | null;
  channel?: MediaChannel | null;
  confidence?: number | null;
  clipId?: string | null;
};

export type GuardianDto = {
  id: string;
  name: string;
  relationship: string;
  phone: string;
  sharing?: boolean;
  lastNotifiedAt?: number | null;
  status?: "pending" | "linked" | string;
  notify?: boolean;
  watch?: boolean;
  talk?: boolean;
  guardianId?: string | null;
  linkedAt?: number | null;
  createdAt?: number | null;
};

export type PassengerLinkDto = {
  id: string;
  passengerId?: string;
  name?: string;
  phone?: string;
  relationship?: string;
  notify?: boolean;
  watch?: boolean;
  talk?: boolean;
  linkedAt?: number | null;
};

export type MeDto = {
  personId: string;
  name: string;
  phone: string;
  role: AccountRole;
  currentTrip: unknown;
};

export type SessionDto = {
  token: string;
  expiresAt: number;
  personId: string;
  role: AccountRole;
  name: string;
  phone: string;
};

export type OtpDto = {
  ok: boolean;
  phone: string;
  expiresAt: number;
  code?: string;
};

export type ClaimDto = {
  ok?: boolean;
  tripId: string;
  rideId: string;
  startedAt: number;
  occupant?: { personId?: string; role?: string; name?: string };
};

export type NoticeDto = {
  id: string;
  at: number;
  title: string;
  body: string;
  guardianNames: string[];
  origin: DataOrigin;
};

export type CabinDto = {
  driverState: DriverState;
  seats: Seat[];
  safetyStatus: SafetyStatus;
};

export type HealthDto = {
  ok: boolean;
  mqtt: { host: string; connected: boolean; error: string };
  ride: string;
  livekit?: { url: string; configured: boolean; mode: string };
};

export type HistoryRideDto = {
  id: string;
  deviceId: string;
  passenger: string;
  status: "active" | "ended";
  startedAt: number | null;
  endedAt: number | null;
  safetyStatus: SafetyStatus;
  score: number;
  alertCount: number;
  start?: { latitude: number | null; longitude: number | null } | null;
  end?: { latitude: number | null; longitude: number | null } | null;
  rideId?: string;
  passengerId?: string;
  driver?: { known?: boolean; name?: string } | null;
};

export type AnalysisDto = RideAnalysis;

export type LiveFrameDto = {
  rideId: string;
  channel: MediaChannel;
  at: number;
  url?: string;
  /** Base64 JPEG from the cabin encoder — decode as a still, not video. */
  image_b64?: string;
};

/** `GET /v1/rides/{rideId}/video/live` when Watch `mode` is `local`. */
export type LocalVideoSampleDto = {
  width?: number;
  height?: number;
  samples?: number;
  rate?: number;
  seq?: number;
  image_b64?: string;
  audio_b64?: string | null;
};

export type VideoSessionDto = {
  url: string;
  mode: "livekit" | "local" | "dummy";
  token: string;
  room: string;
  tracks: string[];
  expiresAt: number;
  publisherOnline: boolean;
  publish?: boolean;
  preview: string;
};

export type VideoCancelDto = {
  ok: boolean;
  publish: boolean;
  room: string;
};

export type TalkSessionDto = {
  url: string;
  token: string;
  room: string;
  expiresAt: number;
  tracks: string[];
};

export type TalkCancelDto = {
  ok: boolean;
  talk: boolean;
  room: string;
};

export type GuardianRecordingDto = {
  id: string;
  rideId: string;
  guardianId: string;
  status: "recording" | "stopping" | "ready" | "failed" | string;
  startedAt: number;
  endedAt: number | null;
  videoUrl?: string | null;
  /** Base64 of one complete MP4 when the API embeds the file. */
  video_b64?: string | null;
  audio: boolean;
};

export type GuardianSnapshotDto = {
  id: string;
  rideId: string;
  guardianId: string;
  channel: MediaChannel;
  at: number;
  url?: string;
  image_b64?: string;
};

export type AlertClipDto = {
  id: string;
  rideId: string;
  alertId: string;
  channel: MediaChannel;
  startAt: number;
  endAt: number;
  frames: { at: number; url?: string; image_b64?: string }[];
  videoUrl?: string | null;
  /** Base64 of one complete MP4 — write to `.mp4`, then play. Not a URL. */
  video_b64?: string | null;
};

export type SosRequest = {
  passenger?: string;
  latitude?: number | null;
  longitude?: number | null;
  source?: string;
};

export type SosResponse = {
  id: string;
  at: number;
  topic: string;
  origin: DataOrigin;
  note: string;
  alert: AlertDto;
};

export type TelemetryRequest = {
  latitude: number;
  longitude: number;
  heading?: number;
  speedKmh?: number;
  etaMin?: number;
};

export type CreateGuardianRequest = {
  name?: string;
  relationship?: string;
  phone?: string;
  sharing?: boolean;
  notify?: boolean;
  watch?: boolean;
  talk?: boolean;
};

export type GuardianLinkPatch = {
  name?: string;
  relationship?: string;
  notify?: boolean;
  watch?: boolean;
  talk?: boolean;
};

export type ShareResponse = {
  link: string;
  origin: DataOrigin;
};

export type LiveTelemetryEvent = { type: "telemetry"; ride: RideDto };
export type LiveStatusEvent = { type: "status"; ride: RideDto };
export type LiveAlertEvent = { type: "alert"; alert: AlertDto; ride: RideDto };
export type LiveSosEvent = {
  type: "sos";
  alert: AlertDto;
  ride: RideDto;
  notified?: string[];
};
export type LiveAnalysisEvent = {
  type: "analysis";
  channel: MediaChannel;
  analysis: AnalysisSide;
};

export type LiveEvent =
  | LiveTelemetryEvent
  | LiveStatusEvent
  | LiveAlertEvent
  | LiveSosEvent
  | LiveAnalysisEvent;

export type NullableCoordinate = Coordinate | null;
