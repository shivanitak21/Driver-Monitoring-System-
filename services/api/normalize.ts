import { absoluteMediaUrl } from "@/services/api/media";
import type {
  AlertClipDto,
  AlertDto,
  AnalysisDto,
  CabinDto,
  GuardianDto,
  GuardianRecordingDto,
  GuardianSnapshotDto,
  HistoryRideDto,
  LiveFrameDto,
  LocalVideoSampleDto,
  MeDto,
  NoticeDto,
  PassengerLinkDto,
  RideDto,
  SessionDto,
  TalkCancelDto,
  TalkSessionDto,
  VideoSessionDto,
} from "@/services/api/types";
import { jpegDataUriFromBase64 } from "@/services/media/decode";
import type {
  AlertClip,
  AnalysisSide,
  Coordinate,
  DriverState,
  Guardian,
  GuardianNotice,
  GuardianRecording,
  GuardianRecordingStatus,
  GuardianSnapshot,
  HistoryRide,
  LiveFrame,
  LocalVideoSample,
  MediaChannel,
  PassengerLink,
  RideAnalysis,
  SafetyAlert,
  SafetyStatus,
  Seat,
  TalkCancelResult,
  TalkSession,
  TripOccupant,
  VideoSession,
} from "@/types/domain";

const DRIVER_STATES: DriverState[] = ["attentive", "drowsy", "distracted", "unavailable"];
const SAFETY_STATUSES: SafetyStatus[] = ["safe", "caution", "emergency"];

function asNumber(value: unknown, fallback: number | null = null): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) return Number(value);
  return fallback;
}

function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function asBoolean(value: unknown, fallback = false): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function normalizeSeverity(value: unknown): SafetyAlert["severity"] {
  const text = asString(value).toLowerCase();
  if (text === "critical") return "critical";
  if (text === "high" || text === "emergency") return "high";
  if (text === "medium" || text === "caution" || text === "warning") return "medium";
  if (text === "low") return "low";
  return "info";
}

export function normalizeCoordinate(
  value: { latitude?: number | null; longitude?: number | null } | null | undefined,
): Coordinate | null {
  if (!value) return null;
  const latitude = asNumber(value.latitude);
  const longitude = asNumber(value.longitude);
  if (latitude === null || longitude === null) return null;
  return { latitude, longitude };
}

export function normalizeSeat(raw: Partial<Seat> | null | undefined): Seat | null {
  if (!raw || typeof raw !== "object") return null;
  const id = asString(raw.id);
  if (!id) return null;
  return {
    id,
    label: asString(raw.label, id),
    occupied: asBoolean(raw.occupied, false),
  };
}

export function normalizeSeats(raw: unknown): Seat[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((item) => normalizeSeat(item as Seat)).filter((seat): seat is Seat => Boolean(seat));
}

export function normalizeDriverState(value: unknown): DriverState {
  return DRIVER_STATES.includes(value as DriverState) ? (value as DriverState) : "unavailable";
}

export function normalizeSafetyStatus(value: unknown): SafetyStatus {
  return SAFETY_STATUSES.includes(value as SafetyStatus) ? (value as SafetyStatus) : "safe";
}

function normalizeLatLng(
  raw: { latitude?: unknown; longitude?: unknown } | null | undefined,
): Coordinate | null {
  if (!raw || typeof raw !== "object") return null;
  const latitude = asNumber(raw.latitude);
  const longitude = asNumber(raw.longitude);
  if (latitude == null || longitude == null) return null;
  return { latitude, longitude };
}

function readLatLng(raw: unknown): Coordinate | null {
  if (!raw || typeof raw !== "object") return null;
  const point = raw as {
    latitude?: unknown;
    longitude?: unknown;
    lat?: unknown;
    lng?: unknown;
    lon?: unknown;
  };
  const latitude = asNumber(point.latitude ?? point.lat);
  const longitude = asNumber(point.longitude ?? point.lng ?? point.lon);
  if (latitude == null || longitude == null) return null;
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
  return { latitude, longitude };
}

function normalizeRoute(raw: unknown): Coordinate[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((point) => readLatLng(point)).filter((point): point is Coordinate => Boolean(point));
}

export function normalizeRide(raw: Partial<RideDto> | null | undefined): RideDto | null {
  if (!raw || typeof raw !== "object") return null;
  const id = asString(raw.id);
  if (!id) return null;
  return {
    id,
    deviceId: asString(raw.deviceId),
    passenger: asString(raw.passenger),
    safetyStatus: normalizeSafetyStatus(raw.safetyStatus),
    driverState: normalizeDriverState(raw.driverState),
    deviceState: asString(raw.deviceState, "offline"),
    etaMin: asNumber(raw.etaMin),
    speedKmh: asNumber(raw.speedKmh),
    heading: asNumber(raw.heading),
    score: asNumber(raw.score, 98) ?? 98,
    shareLink: asString(raw.shareLink, `vms://trip/${id}`),
    position: readLatLng(raw.position) ?? readLatLng(raw),
    seats: normalizeSeats(raw.seats),
    updatedAt: asString(raw.updatedAt),
    publisherOnline: asBoolean(raw.publisherOnline, false),
    status: raw.status === "ended" ? "ended" : "active",
    startedAt: asNumber(raw.startedAt),
    endedAt: asNumber(raw.endedAt),
    route: normalizeRoute(raw.route),
    tripId: asString(raw.tripId),
    driver: normalizeDriver(raw.driver),
  };
}

function normalizeDriver(raw: RideDto["driver"] | null | undefined): RideDto["driver"] {
  if (!raw || typeof raw !== "object") return null;
  const name = asString(raw.name);
  return {
    known: raw.known === true && Boolean(name),
    rosterKey: asString(raw.rosterKey),
    personId: asString(raw.personId),
    name,
  };
}

export function normalizeAlert(raw: unknown): SafetyAlert | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Partial<AlertDto> & Record<string, unknown>;
  const nested = row.alert;
  if (nested && typeof nested === "object" && nested !== row) {
    const inner = normalizeAlert(nested);
    if (inner) return inner;
  }
  const at =
    asNumber(row.at) ??
    asNumber(row.createdAt) ??
    asNumber(row.created_at) ??
    asNumber(row.timestamp) ??
    Date.now();
  const id =
    asString(row.id) ||
    asString(row.alertId) ||
    asString(row.alert_id) ||
    `alert-${at}-${asString(row.kind) || asString(row.title) || "event"}`;
  const coordinate = normalizeCoordinate(
    (row.coordinate as { latitude?: number | null; longitude?: number | null } | null) ?? null,
  );
  const channel = asChannel(row.channel) ?? undefined;
  const clip = asString(row.clipId) || asString(row.clip_id);
  const detail =
    asString(row.detail) ||
    asString(row.message) ||
    asString(row.description) ||
    asString(row.text) ||
    asString(row.body) ||
    asString(row.note) ||
    asString(row.summary) ||
    sentenceFrom(row.vlm);
  const named =
    asString(row.id) ||
    asString(row.alertId) ||
    asString(row.alert_id) ||
    asString(row.kind) ||
    asString(row.title) ||
    detail;
  if (!named) return null;
  return {
    id,
    tripId: asString(row.tripId) || asString(row.trip_id),
    kind:
      ((asString(row.kind) ||
        asString(row.event) ||
        asString(row.alert_type) ||
        asString(row.alertType) ||
        (asString(row.type) !== "alert" && asString(row.type) !== "sos" ? asString(row.type) : "")) as SafetyAlert["kind"]) ||
      "suspicious_activity",
    severity: normalizeSeverity(row.severity),
    title: asString(row.title) || asString(row.kind).replace(/_/g, " ") || "Alert",
    detail,
    at,
    locationLabel: asString(row.locationLabel) || asString(row.location_label),
    coordinate: coordinate ?? { latitude: 0, longitude: 0 },
    acknowledged: asBoolean(row.acknowledged, false),
    evidenceId: row.evidenceId ? asString(row.evidenceId) : undefined,
    origin: (asString(row.origin) as SafetyAlert["origin"]) || "vehicle",
    channel,
    orinType: row.orinType ? asString(row.orinType) : undefined,
    confidence: asNumber(row.confidence),
    clipId: clip && clip.toLowerCase() !== "null" ? clip : null,
  };
}

export function normalizeAlerts(raw: unknown): SafetyAlert[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => normalizeAlert(item as AlertDto))
    .filter((alert): alert is SafetyAlert => Boolean(alert));
}

export function normalizeGuardian(raw: Partial<GuardianDto> | null | undefined): Guardian | null {
  if (!raw || typeof raw !== "object") return null;
  const id = asString(raw.id);
  const phone = asString(raw.phone);
  const name = asString(raw.name) || phone;
  if (!id || !name) return null;
  const notify = typeof raw.notify === "boolean" ? raw.notify : asBoolean(raw.sharing, true);
  const status = raw.status === "pending" || raw.status === "linked" ? raw.status : undefined;
  return {
    id,
    name,
    relationship: asString(raw.relationship),
    phone,
    sharing: notify,
    lastNotifiedAt: asNumber(raw.lastNotifiedAt),
    status,
    notify,
    watch: typeof raw.watch === "boolean" ? raw.watch : true,
    talk: typeof raw.talk === "boolean" ? raw.talk : true,
    guardianId: raw.guardianId == null || raw.guardianId === "" ? null : asString(raw.guardianId),
    linkedAt: asNumber(raw.linkedAt),
  };
}

export function normalizeGuardians(raw: unknown): Guardian[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => normalizeGuardian(item as GuardianDto))
    .filter((guardian): guardian is Guardian => Boolean(guardian));
}

export function normalizeNotice(raw: Partial<NoticeDto> | null | undefined): GuardianNotice | null {
  if (!raw || typeof raw !== "object") return null;
  const id = asString(raw.id);
  if (!id) return null;
  return {
    id,
    at: asNumber(raw.at, Date.now()) ?? Date.now(),
    title: asString(raw.title, "Notice"),
    body: asString(raw.body),
    guardianNames: Array.isArray(raw.guardianNames)
      ? raw.guardianNames.filter((name): name is string => typeof name === "string")
      : [],
    origin: (raw.origin as GuardianNotice["origin"]) || "vehicle",
  };
}

export function normalizeNotices(raw: unknown): GuardianNotice[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => normalizeNotice(item as NoticeDto))
    .filter((notice): notice is GuardianNotice => Boolean(notice));
}

export function normalizeCabin(raw: Partial<CabinDto> | null | undefined): CabinDto | null {
  if (!raw || typeof raw !== "object") return null;
  return {
    driverState: normalizeDriverState(raw.driverState),
    seats: normalizeSeats(raw.seats),
    safetyStatus: normalizeSafetyStatus(raw.safetyStatus),
  };
}

export function normalizeHistoryRide(raw: Partial<HistoryRideDto> | null | undefined): HistoryRide | null {
  if (!raw || typeof raw !== "object") return null;
  const id = asString(raw.id);
  if (!id) return null;
  const driverName =
    raw.driver && raw.driver.known !== false ? asString(raw.driver.name) : "";
  return {
    id,
    rideId: asString(raw.rideId) || id,
    deviceId: asString(raw.deviceId),
    passenger: asString(raw.passenger),
    passengerId: asString(raw.passengerId),
    status: raw.status === "ended" ? "ended" : "active",
    startedAt: asNumber(raw.startedAt),
    endedAt: asNumber(raw.endedAt),
    safetyStatus: normalizeSafetyStatus(raw.safetyStatus),
    score: asNumber(raw.score, 0) ?? 0,
    alertCount: asNumber(raw.alertCount, 0) ?? 0,
    start: normalizeLatLng(raw.start),
    end: normalizeLatLng(raw.end),
    driverName,
  };
}

export function normalizeHistoryRides(raw: unknown): HistoryRide[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => normalizeHistoryRide(item as HistoryRideDto))
    .filter((ride): ride is HistoryRide => Boolean(ride));
}

const SENTENCE_KEYS = [
  "response",
  "text",
  "caption",
  "summary",
  "answer",
  "description",
  "message",
  "scene",
  "detail",
  "body",
  "note",
  "narrative",
  "output",
  "result",
  "content",
  "reasoning",
  "vlm",
  "vlm_response",
  "vlmResponse",
];

function collectSentences(value: unknown, depth: number, out: string[]) {
  if (depth > 5 || out.length > 40) return;
  if (typeof value === "string") {
    const text = value.trim();
    if (
      text.length >= 3 &&
      text.toLowerCase() !== "short" &&
      !text.startsWith("data:") &&
      !/^https?:/i.test(text) &&
      text.length < 2000
    ) {
      out.push(text);
    }
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) collectSentences(item, depth + 1, out);
    return;
  }
  if (!value || typeof value !== "object") return;
  const record = value as Record<string, unknown>;
  const skip = new Set(["image_b64", "imageUrl", "url", "token", "confidence", "video_b64"]);
  const keys = [
    ...SENTENCE_KEYS.filter((key) => key in record),
    ...Object.keys(record).filter((key) => !SENTENCE_KEYS.includes(key) && !skip.has(key)),
  ];
  for (const key of keys) collectSentences(record[key], depth + 1, out);
}

/** Device ids and enums are not a vision-model sentence. */
function isSlug(text: string): boolean {
  const value = text.trim();
  if (!value || value.toLowerCase() === "short") return true;
  if (!value.includes(" ")) return true;
  if (/^[a-z0-9]+([._-][a-z0-9]+)+$/i.test(value)) return true;
  return false;
}

function sentenceFrom(value: unknown): string {
  const found: string[] = [];
  collectSentences(value, 0, found);
  return found.find((text) => !isSlug(text) && text.includes(" ") && text.length > 12) ?? "";
}

function asChannel(value: unknown, fallback?: "dms" | "cms"): "dms" | "cms" | null {
  const text = asString(value).toLowerCase();
  if (text === "cms" || text === "cabin" || text === "camera") return "cms";
  if (text === "dms" || text === "driver") return "dms";
  return fallback ?? null;
}

export function normalizeAnalysisSide(raw: unknown): AnalysisSide | null {
  if (!raw || typeof raw !== "object") return null;
  const side = raw as Partial<AnalysisSide> & Record<string, unknown>;
  const vlm = side.vlm ?? side.vlmResponse ?? side.vlm_response;
  const event =
    vlm && typeof vlm === "object" ? asString((vlm as Record<string, unknown>).event).replace(/_/g, " ") : "";
  const scene =
    asString(side.scene).trim() ||
    (side.scene && typeof side.scene === "object" ? sentenceFrom(side.scene) : "");
  const description = sentenceFrom(side) || (isSlug(scene) ? "" : scene) || event;
  const hazards = Array.isArray(side.hazards) ? side.hazards.map((item) => String(item)) : [];
  const observations =
    side.observations && typeof side.observations === "object"
      ? (side.observations as Record<string, unknown>)
      : {};
  if (!description && !scene && hazards.length === 0 && !vlm && Object.keys(observations).length === 0) return null;
  return {
    scene,
    description,
    hazards,
    confidence: asNumber(side.confidence, 0) ?? 0,
    suppressed: Array.isArray(side.suppressed) ? side.suppressed.map((item) => String(item)) : [],
    observations,
    at: asNumber(side.at, Date.now()) ?? asNumber(side.updatedAt, Date.now()) ?? Date.now(),
  };
}

export function normalizeAnalysis(
  raw: Partial<AnalysisDto> | null | undefined,
  fallbackChannel?: "dms" | "cms",
): RideAnalysis | null {
  if (!raw || typeof raw !== "object") return null;
  const record = raw as Record<string, unknown>;
  const nested = record.analysis;
  const nestedRecord =
    nested && typeof nested === "object" && !Array.isArray(nested)
      ? (nested as Record<string, unknown>)
      : null;
  const nestedHasSides = Boolean(
    nestedRecord && (nestedRecord.dms || nestedRecord.cms || nestedRecord.driver || nestedRecord.cabin),
  );
  const body = nestedHasSides && nestedRecord ? nestedRecord : record;
  let dms =
    normalizeAnalysisSide(body.dms ?? body.driver) ??
    normalizeAnalysisSide(record.dms ?? record.driver);
  let cms =
    normalizeAnalysisSide(body.cms ?? body.cabin) ??
    normalizeAnalysisSide(record.cms ?? record.cabin);
  if (!dms && !cms) {
    const loose =
      (typeof nested === "string" ? nested : null) ??
      nestedRecord?.vlm ??
      record.vlm ??
      record.vlm_response ??
      (nestedRecord && !nestedHasSides ? nestedRecord : null);
    const side =
      typeof loose === "string"
        ? normalizeAnalysisSide({ description: loose, scene: loose })
        : normalizeAnalysisSide(loose);
    const channel = asChannel(body.channel ?? record.channel ?? nestedRecord?.channel, fallbackChannel);
    if (side && channel === "cms") cms = side;
    else if (side && (side.description || !isSlug(side.scene))) dms = side;
  }
  const parentSentence = sentenceFrom({
    response: record.response ?? body.response,
    text: record.text ?? body.text,
    description: typeof record.description === "string" ? record.description : body.description,
    summary: record.summary ?? body.summary,
    vlm: record.vlm ?? body.vlm,
  });
  if (parentSentence) {
    const fill = (side: AnalysisSide | null) =>
      side?.description?.trim() ? side : side ? { ...side, description: parentSentence } : null;
    dms = fill(dms);
    cms = fill(cms);
    if (!dms && !cms) {
      const side = normalizeAnalysisSide({ description: parentSentence });
      const channel = asChannel(body.channel ?? record.channel, fallbackChannel);
      if (channel === "cms") cms = side;
      else dms = side;
    }
  }
  return {
    deviceId: asString(body.deviceId ?? record.deviceId),
    updatedAt: asNumber(body.updatedAt ?? record.updatedAt, Date.now()) ?? Date.now(),
    dms,
    cms,
  };
}

export function mergeAnalysis(...parts: Array<RideAnalysis | null | undefined>): RideAnalysis | null {
  const present = parts.filter((item): item is RideAnalysis => Boolean(item));
  if (!present.length) return null;
  const prose = (text: string | null | undefined) => {
    const value = text?.trim() ?? "";
    if (!value || value.toLowerCase() === "short" || !value.includes(" ")) return 0;
    if (/^[a-z0-9]+([._-][a-z0-9]+)+$/i.test(value)) return 0;
    return value.length;
  };
  const score = (side: AnalysisSide | null | undefined) =>
    Math.max(prose(side?.description), prose(side?.scene)) + (side?.hazards.length ?? 0) * 8;
  const richer = (current: AnalysisSide | null, next: AnalysisSide | null) => {
    if (!current) return next;
    if (!next) return current;
    return score(next) > score(current) ? next : current;
  };
  return {
    deviceId: present.find((item) => item.deviceId)?.deviceId ?? "",
    updatedAt: Math.max(...present.map((item) => item.updatedAt || 0)),
    dms: present.reduce<AnalysisSide | null>((acc, item) => richer(acc, item.dms), null),
    cms: present.reduce<AnalysisSide | null>((acc, item) => richer(acc, item.cms), null),
  };
}

export function normalizeLiveFrame(
  raw: Partial<LiveFrameDto> | null | undefined,
  fallbackChannel?: "dms" | "cms",
): LiveFrame | null {
  if (!raw || typeof raw !== "object") return null;
  const channel =
    raw.channel === "cms" || raw.channel === "dms" ? raw.channel : fallbackChannel ?? null;
  if (!channel) return null;
  const path = asString(raw.url);
  const fromB64 = jpegDataUriFromBase64(asString(raw.image_b64));
  const imageUrl = path ? absoluteMediaUrl(path) : fromB64;
  if (!imageUrl) return null;
  const at = asNumber(raw.at, Date.now()) ?? Date.now();
  return {
    rideId: asString(raw.rideId),
    channel,
    at,
    imageUrl,
  };
}

/** Local Watch sample — `image_b64` is a JPEG still, not an MP4. */
export function normalizeLocalVideoSample(
  raw: Partial<LocalVideoSampleDto> | null | undefined,
): LocalVideoSample | null {
  if (!raw || typeof raw !== "object") return null;
  const imageUri = jpegDataUriFromBase64(asString(raw.image_b64));
  if (!imageUri) return null;
  return {
    width: asNumber(raw.width, 0) ?? 0,
    height: asNumber(raw.height, 0) ?? 0,
    samples: asNumber(raw.samples, 0) ?? 0,
    rate: asNumber(raw.rate, 0) ?? 0,
    seq: asNumber(raw.seq, 0) ?? 0,
    imageUri,
    audioB64: raw.audio_b64 ? asString(raw.audio_b64) : null,
  };
}

export function normalizeVideoSession(raw: Partial<VideoSessionDto> | null | undefined): VideoSession | null {
  if (!raw || typeof raw !== "object") return null;
  const url = asString(raw.url);
  const token = asString(raw.token);
  // livekit needs url+token; local/dummy may omit one of them
  if (raw.mode === "livekit" && (!url || !token)) return null;
  if (raw.mode !== "local" && raw.mode !== "dummy" && !url) return null;
  const mode = raw.mode === "dummy" ? "dummy" : raw.mode === "local" ? "local" : "livekit";
  return {
    url,
    mode,
    token,
    room: asString(raw.room),
    tracks: Array.isArray(raw.tracks) ? raw.tracks.map((item) => String(item)) : [],
    expiresAt: asNumber(raw.expiresAt, 0) ?? 0,
    publisherOnline: asBoolean(raw.publisherOnline, false),
    publish: asBoolean(raw.publish, mode !== "dummy"),
    previewUrl: absoluteMediaUrl(asString(raw.preview)),
  };
}

export function normalizeVideoCancel(raw: Partial<{ ok: boolean; publish: boolean; room: string }> | null | undefined) {
  if (!raw || typeof raw !== "object") return null;
  return {
    ok: asBoolean(raw.ok, true),
    publish: asBoolean(raw.publish, false),
    room: asString(raw.room),
  };
}

export function normalizeTalkSession(raw: Partial<TalkSessionDto> | null | undefined): TalkSession | null {
  if (!raw || typeof raw !== "object") return null;
  const url = asString(raw.url);
  const token = asString(raw.token);
  if (!url || !token) return null;
  return {
    url,
    token,
    room: asString(raw.room),
    expiresAt: asNumber(raw.expiresAt, 0) ?? 0,
    tracks: Array.isArray(raw.tracks) ? raw.tracks.map((item) => String(item)) : ["guardian-mic"],
  };
}

export function normalizeTalkCancel(raw: Partial<TalkCancelDto> | null | undefined): TalkCancelResult | null {
  if (!raw || typeof raw !== "object") return null;
  return {
    ok: asBoolean(raw.ok, true),
    talk: asBoolean(raw.talk, false),
    room: asString(raw.room),
  };
}

function normalizeRecordingStatus(value: unknown): GuardianRecordingStatus {
  if (value === "stopping" || value === "ready" || value === "failed" || value === "recording") return value;
  return "recording";
}

export function normalizeGuardianRecording(
  raw: Partial<GuardianRecordingDto> | null | undefined,
): GuardianRecording | null {
  if (!raw || typeof raw !== "object") return null;
  const id = asString(raw.id);
  if (!id) return null;
  // video_b64 is resolved to a file URL in the API layer (async write).
  return {
    id,
    rideId: asString(raw.rideId),
    guardianId: asString(raw.guardianId),
    status: normalizeRecordingStatus(raw.status),
    startedAt: asNumber(raw.startedAt, 0) ?? 0,
    endedAt: asNumber(raw.endedAt),
    videoUrl: raw.videoUrl ? absoluteMediaUrl(asString(raw.videoUrl)) : null,
    audio: asBoolean(raw.audio, true),
  };
}

export function normalizeGuardianRecordings(raw: unknown): GuardianRecording[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => normalizeGuardianRecording(item as never))
    .filter((item): item is GuardianRecording => Boolean(item));
}

export function normalizeGuardianSnapshot(
  raw: Partial<GuardianSnapshotDto> | null | undefined,
): GuardianSnapshot | null {
  if (!raw || typeof raw !== "object") return null;
  const id = asString(raw.id);
  if (!id) return null;
  const path = asString(raw.url);
  const fromB64 = jpegDataUriFromBase64(asString(raw.image_b64));
  const imageUrl = path ? absoluteMediaUrl(path) : fromB64;
  if (!imageUrl) return null;
  return {
    id,
    rideId: asString(raw.rideId),
    guardianId: asString(raw.guardianId),
    channel: raw.channel === "cms" ? "cms" : "dms",
    at: asNumber(raw.at, 0) ?? 0,
    imageUrl,
  };
}

export function normalizeGuardianSnapshots(raw: unknown): GuardianSnapshot[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => normalizeGuardianSnapshot(item as never))
    .filter((item): item is GuardianSnapshot => Boolean(item));
}

export function normalizeAlertClip(raw: Partial<AlertClipDto> | null | undefined): AlertClip | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Partial<AlertClipDto> & Record<string, unknown>;
  const nested = row.clip;
  if (nested && typeof nested === "object") return normalizeAlertClip(nested as Partial<AlertClipDto>);
  const id = asString(row.id) || asString(row.clip_id) || asString(row.clipId) || "clip";
  const channelRaw = asString(row.channel).toLowerCase();
  const channel: MediaChannel = channelRaw === "cms" || channelRaw === "cabin" ? "cms" : "dms";
  const frameList = Array.isArray(row.frames)
    ? row.frames
    : Array.isArray(row.stills)
      ? row.stills
      : Array.isArray(row.images)
        ? row.images
        : [];
  const frames = frameList
    .map((frame) => {
      if (!frame || typeof frame !== "object") return null;
      const item = frame as { at?: unknown; url?: unknown; image_b64?: unknown; path?: unknown };
      const at = asNumber(item.at, 0) ?? 0;
      const path = asString(item.url) || asString(item.path);
      const fromB64 = jpegDataUriFromBase64(asString(item.image_b64));
      const imageUrl = path ? absoluteMediaUrl(path) : fromB64;
      if (!imageUrl) return null;
      return { at, imageUrl };
    })
    .filter((frame): frame is { at: number; imageUrl: string } => Boolean(frame));
  const videoPath = asString(row.videoUrl) || asString(row.video_url);
  const videoUrl = videoPath ? absoluteMediaUrl(videoPath) : null;
  if (!videoUrl && frames.length === 0 && !asString(row.video_b64)) return null;
  return {
    id,
    rideId: asString(row.rideId) || asString(row.ride_id),
    alertId: asString(row.alertId) || asString(row.alert_id),
    channel,
    startAt: asNumber(row.startAt ?? row.start_at, 0) ?? 0,
    endAt: asNumber(row.endAt ?? row.end_at, 0) ?? 0,
    frames,
    // video_b64 is resolved to a file URL in the API layer (async write).
    videoUrl,
  };
}

function asRole(value: unknown): MeDto["role"] | null {
  return value === "passenger" || value === "guardian" ? value : null;
}

export function normalizeSession(raw: Partial<SessionDto> | null | undefined): SessionDto | null {
  if (!raw || typeof raw !== "object") return null;
  const token = asString(raw.token);
  const personId = asString(raw.personId);
  const role = asRole(raw.role);
  if (!token || !personId || !role) return null;
  return {
    token,
    expiresAt: asNumber(raw.expiresAt, 0) ?? 0,
    personId,
    role,
    name: asString(raw.name),
    phone: asString(raw.phone),
  };
}

export function normalizeMe(raw: Partial<MeDto> | null | undefined): MeDto | null {
  if (!raw || typeof raw !== "object") return null;
  const personId = asString(raw.personId);
  const role = asRole(raw.role);
  if (!personId || !role) return null;
  return {
    personId,
    name: asString(raw.name),
    phone: asString(raw.phone),
    role,
    currentTrip: raw.currentTrip ?? null,
  };
}

export function normalizePassengerLink(raw: Partial<PassengerLinkDto> | null | undefined): PassengerLink | null {
  if (!raw || typeof raw !== "object") return null;
  const id = asString(raw.id);
  if (!id) return null;
  const phone = asString(raw.phone);
  return {
    id,
    passengerId: asString(raw.passengerId),
    name: asString(raw.name) || phone || "Passenger",
    phone,
    relationship: asString(raw.relationship),
    notify: asBoolean(raw.notify, true),
    watch: asBoolean(raw.watch, true),
    talk: asBoolean(raw.talk, true),
    linkedAt: asNumber(raw.linkedAt),
  };
}

export function normalizePassengerLinks(raw: unknown): PassengerLink[] {
  const list = Array.isArray(raw)
    ? raw
    : raw && typeof raw === "object" && Array.isArray((raw as { passengers?: unknown }).passengers)
      ? (raw as { passengers: unknown[] }).passengers
      : [];
  return list
    .map((item) => normalizePassengerLink(item as PassengerLinkDto))
    .filter((item): item is PassengerLink => Boolean(item));
}

export function normalizeOccupants(raw: unknown): TripOccupant[] {
  const list = Array.isArray(raw)
    ? raw
    : raw && typeof raw === "object" && Array.isArray((raw as { occupants?: unknown }).occupants)
      ? (raw as { occupants: unknown[] }).occupants
      : [];
  return list
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      const row = item as { personId?: unknown; role?: unknown; name?: unknown };
      const personId = asString(row.personId);
      const name = asString(row.name);
      if (!personId && !name) return null;
      return { personId, role: asString(row.role), name: name || "Rider" };
    })
    .filter((item): item is TripOccupant => Boolean(item));
}

/** Trip id from GET /v1/me `currentTrip`, which may be an id or a trip row. */
export function tripIdFromCurrent(current: unknown, trips: HistoryRide[]): string | null {
  if (typeof current === "string" && current.trim()) {
    const id = current.trim();
    const match = trips.find((trip) => trip.id === id || trip.rideId === id);
    return match?.id ?? id;
  }
  if (current && typeof current === "object") {
    const row = current as { id?: unknown; tripId?: unknown; rideId?: unknown };
    const id = asString(row.tripId) || asString(row.id);
    if (id) return id;
    const rideId = asString(row.rideId);
    if (rideId) {
      const match = trips.find((trip) => trip.rideId === rideId && trip.status === "active") ?? trips.find((trip) => trip.rideId === rideId);
      return match?.id ?? null;
    }
  }
  const active = trips.find((trip) => trip.status === "active");
  return active?.id ?? trips[0]?.id ?? null;
}
