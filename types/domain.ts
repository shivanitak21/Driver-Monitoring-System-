export type Coordinate = {
  latitude: number;
  longitude: number;
};

export type DataOrigin = "simulated" | "device" | "vehicle";

/** Fixed on the first OTP for this phone number. */
export type AccountRole = "passenger" | "guardian";

export type GuardianLinkStatus = "pending" | "linked";

export type SafetyStatus = "safe" | "caution" | "emergency";

export type AlertKind =
  | "harsh_braking"
  | "route_deviation"
  | "suspicious_activity"
  | "drowsiness"
  | "distraction"
  | "seat_occupancy"
  | "sos";

export type Severity = "info" | "low" | "medium" | "high" | "critical";

export type DriverState = "attentive" | "drowsy" | "distracted" | "unavailable";

export type MediaChannel = "dms" | "cms";

export type SafetyAlert = {
  id: string;
  tripId: string;
  kind: AlertKind;
  severity: Severity;
  title: string;
  detail: string;
  at: number;
  locationLabel: string;
  coordinate: Coordinate;
  acknowledged: boolean;
  evidenceId?: string;
  origin: DataOrigin;
  channel?: MediaChannel;
  orinType?: string;
  confidence?: number | null;
  clipId?: string | null;
};

export type Guardian = {
  id: string;
  name: string;
  relationship: string;
  phone: string;
  /** Mirrors `notify` from the link API. */
  sharing: boolean;
  lastNotifiedAt: number | null;
  status?: GuardianLinkStatus;
  notify?: boolean;
  watch?: boolean;
  talk?: boolean;
  guardianId?: string | null;
  linkedAt?: number | null;
};

/** Guardian's view of a passenger who added this phone number. */
export type PassengerLink = {
  id: string;
  passengerId: string;
  name: string;
  phone: string;
  relationship: string;
  notify: boolean;
  watch: boolean;
  talk: boolean;
  linkedAt: number | null;
};

export type TripOccupant = {
  personId: string;
  role: string;
  name: string;
};

export type GuardianNotice = {
  id: string;
  at: number;
  title: string;
  body: string;
  guardianNames: string[];
  origin: DataOrigin;
};

export type PastTrip = {
  id: string;
  originLabel: string;
  destinationLabel: string;
  startedAt: number;
  endedAt: number;
  status: "completed" | "interrupted";
  distanceKm: number;
  safetyStatus: SafetyStatus;
  route: Coordinate[];
  position: Coordinate;
  heading: number;
};

/** Trip row from GET /v1/me/trips. `id` is the trip id. Sockets use `rideId`. */
export type HistoryRide = {
  id: string;
  rideId: string;
  deviceId: string;
  passenger: string;
  passengerId: string;
  status: "active" | "ended";
  /** Trip start (epoch ms). Several trips can share one rideId. */
  startedAt: number | null;
  endedAt: number | null;
  safetyStatus: SafetyStatus;
  score: number;
  alertCount: number;
  start: Coordinate | null;
  end: Coordinate | null;
  driverName: string;
};

export function historyTripKey(trip: Pick<HistoryRide, "id" | "startedAt">) {
  return `${trip.id}:${trip.startedAt ?? "live"}`;
}

export type Seat = {
  id: string;
  label: string;
  occupied: boolean;
};

export type CallMode = "audio" | "video";

export type CallPhase = "requesting" | "denied" | "ringing" | "live" | "ended" | "failed";

export type CallSession = {
  mode: CallMode;
  phase: CallPhase;
  startedAt: number | null;
  muted: boolean;
  hardware: boolean;
};

export type RiskSeverity = "none" | "low" | "medium" | "high" | "critical";

export type AnalysisSide = {
  scene: string;
  /** Full sentence from the car. Live payloads put this here and leave `scene` as "short". */
  description: string;
  hazards: string[];
  confidence: number;
  suppressed: string[];
  observations: Record<string, unknown>;
  at: number;
};

export type RideAnalysis = {
  deviceId: string;
  updatedAt: number;
  dms: AnalysisSide | null;
  cms: AnalysisSide | null;
};

export type LiveFrame = {
  rideId: string;
  channel: MediaChannel;
  at: number;
  /** Absolute URL or `data:image/jpeg;base64,…` for Image source */
  imageUrl: string;
};

/** Local Watch sample (`mode: local`) — JPEG still in `image_b64`, not an MP4. */
export type LocalVideoSample = {
  width: number;
  height: number;
  samples: number;
  rate: number;
  seq: number;
  /** Decoded JPEG data URI for Image — never feed to a video player. */
  imageUri: string;
  audioB64: string | null;
};

export type VideoMode = "livekit" | "local" | "dummy";

export type VideoSession = {
  url: string;
  mode: VideoMode;
  token: string;
  room: string;
  tracks: string[];
  expiresAt: number;
  publisherOnline: boolean;
  /** True after GET /video; car keeps sending until POST /video/cancel. */
  publish: boolean;
  previewUrl: string;
};

export type VideoCancelResult = {
  ok: boolean;
  publish: boolean;
  room: string;
};

/** Phone mic → cabin speaker (POST /video/talk). Separate from Watch. */
export type TalkSession = {
  url: string;
  token: string;
  room: string;
  expiresAt: number;
  tracks: string[];
};

export type TalkCancelResult = {
  ok: boolean;
  talk: boolean;
  room: string;
};

export type GuardianRecordingStatus = "recording" | "stopping" | "ready" | "failed";

/** Guardian-started cabin recording (not an alert clip). */
export type GuardianRecording = {
  id: string;
  rideId: string;
  guardianId: string;
  status: GuardianRecordingStatus;
  startedAt: number;
  endedAt: number | null;
  videoUrl: string | null;
  audio: boolean;
};

/** Guardian snap of the current live still. */
export type GuardianSnapshot = {
  id: string;
  rideId: string;
  guardianId: string;
  channel: MediaChannel;
  at: number;
  imageUrl: string;
};

export type AlertClip = {
  id: string;
  rideId: string;
  alertId: string;
  channel: MediaChannel;
  startAt: number;
  endAt: number;
  frames: { at: number; imageUrl: string }[];
  videoUrl: string | null;
};
