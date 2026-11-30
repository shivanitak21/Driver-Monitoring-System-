import { useEffect, useMemo, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { WebView } from "react-native-webview";

import { Page } from "@/components/layout/Page";
import { AppText } from "@/components/ui/AppText";
import { Glass } from "@/components/ui/Glass";
import { ScreenState } from "@/components/ui/ScreenState";
import { clock } from "@/constants/format";
import { ApiError } from "@/services/api/http";
import { authedImageSource, bustMediaUrl } from "@/services/api/media";
import { services } from "@/services/createServices";
import { downloadAuthedFile } from "@/services/media/gallery";
import { useTheme } from "@/providers/ThemeProvider";
import { useRideStore } from "@/stores/useRideStore";
import { useSessionStore } from "@/stores/useSessionStore";
import type { AlertClip } from "@/types/domain";

function channelLabel(channel?: string | null) {
  if (channel === "cms") return "Cabin";
  if (channel === "dms") return "Driver";
  return channel || "Camera";
}

function fileUri(uri: string) {
  if (uri.startsWith("file:") || uri.startsWith("content:")) return uri;
  if (uri.startsWith("/")) return `file://${uri}`;
  return uri;
}

function clipDurationLabel(startAt: number, endAt: number) {
  if (!startAt || !endAt || endAt <= startAt) return null;
  const sec = Math.max(1, Math.round((endAt - startAt) / 1000));
  return `~${sec}s`;
}

function firstParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export function EvidenceScreen() {
  const params = useLocalSearchParams<{
    id: string;
    rideId?: string;
    clipId?: string;
    title?: string;
    detail?: string;
    at?: string;
    severity?: string;
    channel?: string;
  }>();
  const { id } = params;
  const alert = useRideStore((state) => state.alerts.find((item) => item.id === id));
  const liveMode = useRideStore((state) => state.liveMode);
  const rideId = useRideStore((state) => state.rideId);
  const { colors } = useTheme();
  const role = useSessionStore((state) => state.session?.role);
  const [clip, setClip] = useState<AlertClip | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [localVideo, setLocalVideo] = useState<string | null>(null);
  const [videoError, setVideoError] = useState<string | null>(null);

  const paramRide = firstParam(params.rideId) ?? "";
  const paramClip = firstParam(params.clipId) ?? "";
  const clipRide = paramRide || rideId;
  // Clip id comes from the alert payload, or from the trip that opened this screen.
  const clipId = alert?.clipId || paramClip || null;
  const shown = alert ?? (paramClip
    ? {
        title: firstParam(params.title) || "Alert",
        detail: firstParam(params.detail) || "",
        severity: firstParam(params.severity) || "",
        channel: firstParam(params.channel),
        at: Number(firstParam(params.at)) || Date.now(),
      }
    : null);

  useEffect(() => {
    if (role === "passenger") router.replace("/");
  }, [role]);

  useEffect(() => {
    if (role === "passenger") return;
    if (!liveMode || !clipId || !clipRide || !services.api) {
      setClip(null);
      setError(null);
      setLoading(false);
      return;
    }
    let alive = true;
    setLoading(true);
    setError(null);
    void services.api
      .getClip(clipRide, clipId)
      .then((next) => {
        if (!alive) return;
        setClip(next);
      })
      .catch((err: unknown) => {
        if (!alive) return;
        setClip(null);
        if (err instanceof ApiError && err.status === 403) {
          setError("Sharing is off — clips return 403 until a guardian has sharing enabled.");
        } else if (err instanceof ApiError && err.status === 404) {
          setError("Clip not found for this ride.");
        } else {
          setError(err instanceof Error ? err.message : "Clip request failed");
        }
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [clipId, clipRide, liveMode, role]);

  useEffect(() => {
    const url = clip?.videoUrl;
    if (!url) {
      setLocalVideo(null);
      setVideoError(null);
      return;
    }
    if (url.startsWith("file:") || url.startsWith("content:") || url.startsWith("/")) {
      setLocalVideo(fileUri(url));
      setVideoError(null);
      return;
    }
    let alive = true;
    setLocalVideo(null);
    setVideoError(null);
    void downloadAuthedFile(url, `clip-${clip.id}.mp4`)
      .then((uri) => {
        if (alive) setLocalVideo(fileUri(uri));
      })
      .catch((err: unknown) => {
        if (!alive) return;
        setVideoError(err instanceof Error ? err.message : "Couldn’t download the clip.");
      });
    return () => {
      alive = false;
    };
  }, [clip?.id, clip?.videoUrl]);

  const videoSource = useMemo(() => {
    if (!localVideo) return null;
    const url = localVideo;
    // Local MP4 from video_b64 — play file bytes, never the base64 string as a URL.
    if (url.startsWith("file:") || url.startsWith("content:")) {
      const name = url.split("/").pop() || "clip.mp4";
      const base = url.slice(0, url.length - name.length);
      return {
        html: `<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;background:#000"><video src="${name}" controls autoplay playsinline style="width:100%;height:100%;object-fit:contain;background:#000"></video></body></html>`,
        baseUrl: base,
      };
    }
    const src = url.replace(/"/g, "&quot;");
    return {
      html: `<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1" />
<style>html,body{margin:0;padding:0;background:#000;height:100%;}video{width:100%;height:100%;object-fit:contain;background:#000;}</style></head>
<body><video controls autoplay playsinline preload="metadata" src="${src}"></video></body></html>`,
      baseUrl: undefined as string | undefined,
    };
  }, [localVideo]);

  if (role === "passenger") return null;

  if (!shown) {
    return (
      <Page title="Missing evidence" back>
        <ScreenState kind="error" title="This evidence is not stored" body="Open an alert from the Alerts list." />
      </Page>
    );
  }

  const duration = clip ? clipDurationLabel(clip.startAt, clip.endAt) : null;

  return (
    <Page title={shown.title} subtitle={`${channelLabel(shown.channel)} · ${clock(shown.at)}`} back>
      <Glass variant="card" radius={24} style={{ marginBottom: 14 }}>
        <View style={styles.card}>
          <AppText variant="body" style={{ color: colors.ink }}>
            {shown.detail}
          </AppText>
          <AppText variant="caption">
            {shown.severity}
            {clipId ? ` · clip ${clipId}` : " · no clip"}
          </AppText>
        </View>
      </Glass>

      {!clipId ? (
        <ScreenState
          kind="empty"
          title="No clip for this alert"
          body="clipId is null on this alert. Only alerts with a clipId expose GET /clips/{clipId}."
        />
      ) : null}

      {clipId && loading ? <ScreenState kind="loading" title="Loading clip" /> : null}

      {clipId && !loading && error ? (
        <ScreenState
          kind="error"
          title="Clip unavailable"
          body={error}
          actionLabel="Retry"
          onAction={() => {
            setError(null);
            setLoading(true);
            void services.api
              ?.getClip(rideId, clipId)
              .then(setClip)
              .catch((err: Error) => setError(err.message))
              .finally(() => setLoading(false));
          }}
        />
      ) : null}

      {clipId && !loading && !error && clip ? (
        <View style={styles.stack}>
          <AppText variant="strong">
            {channelLabel(clip.channel)} clip
            {duration ? ` · ${duration}` : ""}
            {clip.videoUrl ? " · MP4" : ""}
          </AppText>
          {clip.startAt && clip.endAt ? (
            <AppText variant="caption">
              {clock(clip.startAt)} – {clock(clip.endAt)}
            </AppText>
          ) : null}

          {videoError ? <AppText variant="caption">{videoError}</AppText> : null}
          {clip.videoUrl && !localVideo && !videoError ? (
            <ScreenState kind="loading" title="Preparing clip" />
          ) : null}
          {clip.videoUrl && videoSource ? (
            <>
              <Glass variant="card" radius={22}>
                <View style={styles.player}>
                  <WebView
                    originWhitelist={["*"]}
                    source={
                      videoSource.baseUrl
                        ? { html: videoSource.html, baseUrl: videoSource.baseUrl }
                        : { html: videoSource.html }
                    }
                    style={styles.webview}
                    allowsInlineMediaPlayback
                    mediaPlaybackRequiresUserAction={false}
                    allowsFullscreenVideo
                    allowFileAccess
                    allowUniversalAccessFromFileURLs
                    mixedContentMode="always"
                  />
                </View>
              </Glass>
            </>
          ) : (
            <AppText variant="caption">
              videoUrl is null — encoder did not produce an MP4. Showing still frames.
            </AppText>
          )}

          {clip.frames.length > 0 ? (
            <>
              <AppText variant="caption" style={{ marginTop: 4 }}>
                {clip.frames.length} stills
              </AppText>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
                {clip.frames.map((frame) => (
                  <Glass key={`${frame.at}-${frame.imageUrl}`} variant="card" radius={18}>
                    <View style={styles.thumb}>
                      <Image
                        source={
                          authedImageSource(bustMediaUrl(frame.imageUrl, frame.at)) ?? {
                            uri: bustMediaUrl(frame.imageUrl, frame.at),
                          }
                        }
                        style={styles.image}
                        contentFit="cover"
                        cachePolicy="none"
                      />
                      <AppText variant="caption" style={{ paddingHorizontal: 8, paddingVertical: 6 }}>
                        {clock(frame.at)}
                      </AppText>
                    </View>
                  </Glass>
                ))}
              </ScrollView>
            </>
          ) : null}
        </View>
      ) : null}
    </Page>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 16,
    gap: 8,
  },
  stack: { gap: 10 },
  player: {
    height: 248,
    overflow: "hidden",
    backgroundColor: "#000",
    borderRadius: 22,
  },
  webview: { flex: 1, backgroundColor: "#000" },
  row: { gap: 10, paddingVertical: 4 },
  thumb: {
    width: 148,
    overflow: "hidden",
  },
  image: { width: "100%", height: 112 },
});
