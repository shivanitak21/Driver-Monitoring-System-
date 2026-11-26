import { apiRequest } from "@/services/api/http";
import {
  normalizeAlert,
  normalizeAlertClip,
  normalizeAlerts,
  normalizeAnalysis,
  normalizeCabin,
  normalizeGuardian,
  normalizeGuardianRecording,
  normalizeGuardianRecordings,
  normalizeGuardianSnapshot,
  normalizeGuardianSnapshots,
  normalizeGuardians,
  normalizeHistoryRides,
  normalizeLiveFrame,
  normalizeLocalVideoSample,
  normalizeMe,
  normalizeNotices,
  normalizeOccupants,
  normalizePassengerLinks,
  normalizeRide,
  normalizeSession,
  normalizeTalkCancel,
  normalizeTalkSession,
  normalizeVideoCancel,
  normalizeVideoSession,
} from "@/services/api/normalize";
import type {
  AlertClipDto,
  AlertStatusFilter,
  CabinDto,
  ClaimDto,
  CreateGuardianRequest,
  GuardianLinkPatch,
  GuardianRecordingDto,
  HealthDto,
  LocalVideoSampleDto,
  MeDto,
  OtpDto,
  RideDto,
  SessionDto,
  ShareResponse,
  SosRequest,
  SosResponse,
  TelemetryRequest,
  TalkCancelDto,
  TalkSessionDto,
  VideoCancelDto,
} from "@/services/api/types";
import { writeMp4FromBase64 } from "@/services/media/decode";
import type {
  AccountRole,
  AlertClip,
  Guardian,
  GuardianNotice,
  GuardianRecording,
  GuardianSnapshot,
  HistoryRide,
  LiveFrame,
  LocalVideoSample,
  MediaChannel,
  PassengerLink,
  RideAnalysis,
  SafetyAlert,
  TalkCancelResult,
  TalkSession,
  TripOccupant,
  VideoCancelResult,
  VideoSession,
} from "@/types/domain";

function asStringId(item: { id?: unknown }): string {
  return typeof item.id === "string" ? item.id : "";
}

/** If the API embedded `video_b64`, write an `.mp4` and use that path as videoUrl. */
async function resolveEmbeddedMp4(
  videoUrl: string | null,
  videoB64: string | null | undefined,
  filename: string,
): Promise<string | null> {
  if (videoUrl) return videoUrl;
  const raw = typeof videoB64 === "string" ? videoB64.trim() : "";
  if (!raw) return null;
  return writeMp4FromBase64(raw, filename);
}

export type GuardianApi = {
  health(): Promise<HealthDto>;
  requestOtp(phone: string, name: string, role: AccountRole): Promise<OtpDto>;
  createSession(phone: string, code: string): Promise<SessionDto>;
  getMe(): Promise<MeDto>;
  getRide(rideId: string, startedAt?: number | null): Promise<RideDto>;
  /** Passenger trips she claimed, or a guardian's linked passengers' trips. */
  listHistory(deviceId?: string): Promise<HistoryRide[]>;
  claimTrip(code: string): Promise<ClaimDto>;
  listOccupants(tripId: string): Promise<TripOccupant[]>;
  listAlerts(
    rideId: string,
    status?: AlertStatusFilter,
    channel?: MediaChannel,
    startedAt?: number | null,
  ): Promise<SafetyAlert[]>;
  acknowledgeAlert(alertId: string): Promise<SafetyAlert>;
  raiseSos(rideId: string, body?: SosRequest): Promise<SosResponse>;
  postTelemetry(rideId: string, body: TelemetryRequest): Promise<RideDto>;
  getCabin(rideId: string): Promise<CabinDto>;
  getAnalysis(rideId: string, channel?: MediaChannel): Promise<RideAnalysis>;
  getLiveFrame(rideId: string, channel: MediaChannel): Promise<LiveFrame>;
  /** Starts Watch publish on the car. Do not call on every screen refresh. */
  getVideo(rideId: string, track?: "all" | "driver" | "cabin"): Promise<VideoSession>;
  /**
   * Local Watch sample when `mode` is `local`.
   * `image_b64` is a JPEG still — decode into an Image, never a video player.
   */
  getVideoLive(rideId: string): Promise<LocalVideoSample>;
  /** Stops Watch publish. Live stills keep updating. */
  cancelVideo(rideId: string): Promise<VideoCancelResult>;
  /** Speak: phone mic → cabin. Separate from Watch. */
  startTalk(rideId: string): Promise<TalkSession>;
  cancelTalk(rideId: string): Promise<TalkCancelResult>;
  startRecording(rideId: string): Promise<GuardianRecording>;
  cancelRecording(rideId: string, recordingId: string): Promise<GuardianRecording>;
  listRecordings(rideId: string, startedAt?: number | null): Promise<GuardianRecording[]>;
  createSnapshot(rideId: string, channel: MediaChannel): Promise<GuardianSnapshot>;
  listSnapshots(rideId: string, startedAt?: number | null): Promise<GuardianSnapshot[]>;
  getClip(rideId: string, clipId: string): Promise<AlertClip>;
  /** Passenger's guardian links. Not scoped to a ride. */
  listGuardians(_rideId?: string): Promise<Guardian[]>;
  addGuardian(_rideId: string, body: CreateGuardianRequest): Promise<Guardian>;
  patchGuardian(linkId: string, body: GuardianLinkPatch): Promise<Guardian>;
  deleteGuardian(linkId: string): Promise<{ ok: boolean }>;
  listPassengers(): Promise<PassengerLink[]>;
  leavePassenger(linkId: string): Promise<{ ok: boolean }>;
  /** @deprecated Ride-scoped sharing was removed. Patches `notify` on the person link. */
  toggleSharing(rideId: string, guardianId: string, notify: boolean): Promise<Guardian>;
  shareTrip(rideId: string): Promise<ShareResponse>;
  listNotices(rideId: string, startedAt?: number | null): Promise<GuardianNotice[]>;
  registerPushToken(personId: string, token: string): Promise<{ ok: boolean }>;
};

function requireRide(ride: RideDto | null): RideDto {
  if (!ride) throw new Error("Invalid ride payload from the API.");
  return ride;
}

function alertRows(raw: unknown, depth = 0): unknown[] | null {
  if (depth > 3) return null;
  if (Array.isArray(raw)) return raw;
  if (!raw || typeof raw !== "object") return null;
  const body = raw as Record<string, unknown>;
  for (const key of ["alerts", "items", "data", "results", "events"]) {
    const value = body[key];
    if (Array.isArray(value)) return value;
    if (value && typeof value === "object") {
      const nested = alertRows(value, depth + 1);
      if (nested) return nested;
    }
  }
  return null;
}

function epochMs(value: number | null | undefined): number | null {
  if (value == null || !Number.isFinite(value) || value <= 0) return null;
  if (value < 1e12) return Math.round(value * 1000);
  return Math.trunc(value);
}

async function readAlertList(
  rideId: string,
  status: AlertStatusFilter,
  channel: MediaChannel | undefined,
  startedAt: number | null | undefined,
): Promise<SafetyAlert[]> {
  const at = epochMs(startedAt);
  const raw = await apiRequest<unknown>(`/v1/rides/${encodeURIComponent(rideId)}/alerts`, {
    query: {
      status,
      channel,
      ...(at != null ? { startedAt: at } : {}),
    },
  });
  const rows = alertRows(raw);
  if (!rows) throw new Error("Invalid alerts payload from the API.");
  return normalizeAlerts(rows);
}

export function createGuardianApi(): GuardianApi {
  return {
    async health() {
      return apiRequest<HealthDto>("/health");
    },

    async requestOtp(phone, name, role) {
      return apiRequest<OtpDto>("/v1/session/otp", {
        method: "POST",
        body: { phone, name, role },
      });
    },

    async createSession(phone, code) {
      const raw = await apiRequest<SessionDto>("/v1/session", {
        method: "POST",
        body: { phone, code },
      });
      const session = normalizeSession(raw);
      if (!session) throw new Error("Invalid session payload from the API.");
      return session;
    },

    async getMe() {
      const raw = await apiRequest<MeDto>("/v1/me");
      const me = normalizeMe(raw);
      if (!me) throw new Error("Invalid profile payload from the API.");
      return me;
    },

    async getRide(rideId, startedAt) {
      const raw = await apiRequest<RideDto>(`/v1/rides/${encodeURIComponent(rideId)}`, {
        query:
          startedAt != null && Number.isFinite(startedAt)
            ? { startedAt: Math.trunc(startedAt) }
            : undefined,
      });
      return requireRide(normalizeRide(raw));
    },

    async listHistory() {
      const raw = await apiRequest<{ trips?: unknown }>("/v1/me/trips");
      const trips = Array.isArray(raw) ? raw : raw?.trips;
      return normalizeHistoryRides(trips);
    },

    async claimTrip(code) {
      const raw = await apiRequest<ClaimDto>("/v1/trips/claim", {
        method: "POST",
        body: { code: code.trim() },
      });
      const tripId = typeof raw.tripId === "string" ? raw.tripId : "";
      const rideId = typeof raw.rideId === "string" ? raw.rideId : "";
      if (!tripId || !rideId) throw new Error("Invalid claim payload from the API.");
      return {
        ok: raw.ok !== false,
        tripId,
        rideId,
        startedAt: typeof raw.startedAt === "number" ? raw.startedAt : Date.now(),
        occupant: raw.occupant,
      };
    },

    async listOccupants(tripId) {
      const raw = await apiRequest<unknown>(`/v1/trips/${encodeURIComponent(tripId)}/occupants`);
      return normalizeOccupants(raw);
    },

    async listAlerts(rideId, status = "all", channel, startedAt) {
      try {
        const listed = await readAlertList(rideId, status, channel, startedAt);
        if (listed.length > 0 || startedAt == null) return listed;
      } catch (error) {
        if (startedAt == null) throw error;
      }
      return readAlertList(rideId, status, channel, null);
    },

    async acknowledgeAlert(alertId) {
      const raw = await apiRequest(`/v1/alerts/${encodeURIComponent(alertId)}/ack`, {
        method: "POST",
      });
      const alert = normalizeAlert(raw as never);
      if (!alert) throw new Error("Invalid alert payload from the API.");
      return alert;
    },

    async raiseSos(rideId, body = {}) {
      const raw = await apiRequest<SosResponse>(`/v1/rides/${encodeURIComponent(rideId)}/sos`, {
        method: "POST",
        body,
      });
      const alert = normalizeAlert(raw.alert);
      if (!alert) throw new Error("Invalid SOS alert payload from the API.");
      return {
        id: typeof raw.id === "string" ? raw.id : `sos-${Date.now()}`,
        at: typeof raw.at === "number" ? raw.at : Date.now(),
        topic: typeof raw.topic === "string" ? raw.topic : `ride/${rideId}/sos`,
        origin: raw.origin ?? "device",
        note: typeof raw.note === "string" ? raw.note : "",
        alert: {
          id: alert.id,
          tripId: alert.tripId,
          kind: alert.kind,
          severity: alert.severity,
          title: alert.title,
          detail: alert.detail,
          at: alert.at,
          locationLabel: alert.locationLabel,
          coordinate: alert.coordinate,
          acknowledged: alert.acknowledged,
          evidenceId: alert.evidenceId ?? null,
          origin: alert.origin,
          orinType: alert.orinType,
          channel: alert.channel,
          confidence: alert.confidence,
          clipId: alert.clipId,
        },
      };
    },

    async postTelemetry(rideId, body) {
      const raw = await apiRequest<RideDto>(`/v1/rides/${encodeURIComponent(rideId)}/telemetry`, {
        method: "POST",
        body,
      });
      return requireRide(normalizeRide(raw));
    },

    async getCabin(rideId) {
      const raw = await apiRequest<CabinDto>(`/v1/rides/${encodeURIComponent(rideId)}/cabin`);
      const cabin = normalizeCabin(raw);
      if (!cabin) throw new Error("Invalid cabin payload from the API.");
      return cabin;
    },

    async getAnalysis(rideId, channel) {
      const raw = await apiRequest(`/v1/rides/${encodeURIComponent(rideId)}/analysis`, {
        query: channel ? { channel } : undefined,
      });
      const analysis = normalizeAnalysis(raw as never, channel);
      if (!analysis) throw new Error("Invalid analysis payload from the API.");
      return analysis;
    },

    async getLiveFrame(rideId, channel) {
      const raw = await apiRequest(`/v1/rides/${encodeURIComponent(rideId)}/frames/live`, {
        query: { channel },
      });
      const frame = normalizeLiveFrame(raw as never, channel);
      if (!frame) throw new Error("Invalid live frame payload from the API.");
      return frame;
    },

    async getVideo(rideId, track = "all") {
      const raw = await apiRequest(`/v1/rides/${encodeURIComponent(rideId)}/video`, {
        query: { track },
      });
      const session = normalizeVideoSession(raw as never);
      if (!session) throw new Error("Invalid video session payload from the API.");
      return session;
    },

    async getVideoLive(rideId) {
      const raw = await apiRequest<LocalVideoSampleDto>(
        `/v1/rides/${encodeURIComponent(rideId)}/video/live`,
      );
      const sample = normalizeLocalVideoSample(raw);
      if (!sample) throw new Error("Invalid local video sample (expected image_b64 JPEG).");
      return sample;
    },

    async cancelVideo(rideId) {
      const raw = await apiRequest<VideoCancelDto>(
        `/v1/rides/${encodeURIComponent(rideId)}/video/cancel`,
        { method: "POST" },
      );
      const result = normalizeVideoCancel(raw);
      if (!result) throw new Error("Invalid video cancel payload from the API.");
      return result;
    },

    async startTalk(rideId) {
      const raw = await apiRequest<TalkSessionDto>(
        `/v1/rides/${encodeURIComponent(rideId)}/video/talk`,
        { method: "POST" },
      );
      const session = normalizeTalkSession(raw);
      if (!session) throw new Error("Invalid talk session payload from the API.");
      return session;
    },

    async cancelTalk(rideId) {
      const raw = await apiRequest<TalkCancelDto>(
        `/v1/rides/${encodeURIComponent(rideId)}/video/talk/cancel`,
        { method: "POST" },
      );
      const result = normalizeTalkCancel(raw);
      if (!result) throw new Error("Invalid talk cancel payload from the API.");
      return result;
    },

    async startRecording(rideId) {
      const raw = await apiRequest<GuardianRecordingDto>(
        `/v1/rides/${encodeURIComponent(rideId)}/recordings`,
        { method: "POST" },
      );
      const recording = normalizeGuardianRecording(raw);
      if (!recording) throw new Error("Invalid recording payload from the API.");
      const videoUrl = await resolveEmbeddedMp4(recording.videoUrl, raw.video_b64, `${recording.id}.mp4`);
      return { ...recording, videoUrl };
    },

    async cancelRecording(rideId, recordingId) {
      const raw = await apiRequest<GuardianRecordingDto>(
        `/v1/rides/${encodeURIComponent(rideId)}/recordings/${encodeURIComponent(recordingId)}/cancel`,
        { method: "POST" },
      );
      const recording = normalizeGuardianRecording(raw);
      if (!recording) throw new Error("Invalid recording cancel payload from the API.");
      const videoUrl = await resolveEmbeddedMp4(recording.videoUrl, raw.video_b64, `${recording.id}.mp4`);
      return { ...recording, videoUrl };
    },

    async listRecordings(rideId, startedAt) {
      const raw = await apiRequest<{ recordings?: unknown }>(
        `/v1/rides/${encodeURIComponent(rideId)}/recordings`,
        {
          query:
            startedAt != null && Number.isFinite(startedAt)
              ? { startedAt: Math.trunc(startedAt) }
              : undefined,
        },
      );
      const list = Array.isArray(raw) ? raw : (raw as { recordings?: unknown })?.recordings ?? raw;
      const normalized = normalizeGuardianRecordings(list);
      if (!Array.isArray(list)) return normalized;
      const byId = new Map(
        list
          .filter((item): item is GuardianRecordingDto => Boolean(item && typeof item === "object"))
          .map((item) => [asStringId(item), item]),
      );
      return Promise.all(
        normalized.map(async (recording) => {
          const dto = byId.get(recording.id);
          const videoUrl = await resolveEmbeddedMp4(
            recording.videoUrl,
            dto?.video_b64,
            `${recording.id}.mp4`,
          );
          return { ...recording, videoUrl };
        }),
      );
    },

    async createSnapshot(rideId, channel) {
      const raw = await apiRequest(`/v1/rides/${encodeURIComponent(rideId)}/snapshots`, {
        method: "POST",
        body: { channel },
      });
      const snap = normalizeGuardianSnapshot(raw as never);
      if (!snap) throw new Error("Invalid snapshot payload from the API.");
      return snap;
    },

    async listSnapshots(rideId, startedAt) {
      const raw = await apiRequest<{ snapshots?: unknown }>(
        `/v1/rides/${encodeURIComponent(rideId)}/snapshots`,
        {
          query:
            startedAt != null && Number.isFinite(startedAt)
              ? { startedAt: Math.trunc(startedAt) }
              : undefined,
        },
      );
      return normalizeGuardianSnapshots(
        Array.isArray(raw) ? raw : (raw as { snapshots?: unknown })?.snapshots ?? raw,
      );
    },

    async getClip(rideId, clipId) {
      const payload = await apiRequest<AlertClipDto & { clip?: AlertClipDto }>(
        `/v1/rides/${encodeURIComponent(rideId)}/clips/${encodeURIComponent(clipId)}`,
      );
      const raw =
        payload && typeof payload === "object" && payload.clip && typeof payload.clip === "object"
          ? payload.clip
          : payload;
      const clip = normalizeAlertClip(raw);
      if (!clip) throw new Error("Invalid clip payload from the API.");
      const body = raw as AlertClipDto & { videoB64?: string };
      const embedded = (typeof body.video_b64 === "string" && body.video_b64) || body.videoB64 || "";
      const videoUrl = await resolveEmbeddedMp4(clip.videoUrl, embedded, `${clip.id}.mp4`);
      return { ...clip, videoUrl };
    },

    async listGuardians() {
      const raw = await apiRequest<{ guardians?: unknown }>("/v1/me/guardians");
      const list = Array.isArray(raw) ? raw : raw?.guardians;
      return normalizeGuardians(list);
    },

    async addGuardian(_rideId, body) {
      const phone = body.phone?.trim() ?? "";
      if (!phone) throw new Error("Phone is required.");
      const raw = await apiRequest(`/v1/me/guardians`, {
        method: "POST",
        body: {
          phone,
          name: body.name?.trim() ?? "",
          relationship: body.relationship?.trim() ?? "",
          notify: body.notify ?? body.sharing ?? true,
          watch: body.watch ?? true,
          talk: body.talk ?? true,
        },
      });
      const link = normalizeGuardian(raw as never);
      if (!link) throw new Error("Invalid guardian payload from the API.");
      return link;
    },

    async patchGuardian(linkId, body) {
      const raw = await apiRequest(`/v1/me/guardians/${encodeURIComponent(linkId)}`, {
        method: "PATCH",
        body,
      });
      const link = normalizeGuardian(raw as never);
      if (!link) throw new Error("Invalid guardian payload from the API.");
      return link;
    },

    async deleteGuardian(linkId) {
      return apiRequest<{ ok: boolean }>(`/v1/me/guardians/${encodeURIComponent(linkId)}`, {
        method: "DELETE",
      });
    },

    async listPassengers() {
      const raw = await apiRequest<{ passengers?: unknown }>("/v1/me/passengers");
      return normalizePassengerLinks(raw);
    },

    async leavePassenger(linkId) {
      return apiRequest<{ ok: boolean }>(`/v1/me/passengers/${encodeURIComponent(linkId)}`, {
        method: "DELETE",
      });
    },

    async toggleSharing(_rideId, guardianId, notify) {
      return this.patchGuardian(guardianId, { notify });
    },

    async shareTrip(rideId) {
      return apiRequest<ShareResponse>(`/v1/rides/${encodeURIComponent(rideId)}/share`, {
        method: "POST",
      });
    },

    async listNotices(rideId, startedAt) {
      const raw = await apiRequest<{ notices?: unknown }>(
        `/v1/rides/${encodeURIComponent(rideId)}/notices`,
        {
          query:
            startedAt != null && Number.isFinite(startedAt)
              ? { startedAt: Math.trunc(startedAt) }
              : undefined,
        },
      );
      return normalizeNotices(raw?.notices);
    },

    async registerPushToken(personId, token) {
      return apiRequest<{ ok: boolean }>(`/v1/devices/${encodeURIComponent(personId)}/push-token`, {
        method: "POST",
        body: { token },
      });
    },
  };
}
