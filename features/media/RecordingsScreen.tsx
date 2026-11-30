import { useEffect, useState } from "react";
import { Linking, Pressable, StyleSheet, View } from "react-native";
import { WebView } from "react-native-webview";

import { Page } from "@/components/layout/Page";
import { AppText } from "@/components/ui/AppText";
import { ScreenState } from "@/components/ui/ScreenState";
import { clock } from "@/constants/format";
import { useTheme } from "@/providers/ThemeProvider";
import { useRideStore } from "@/stores/useRideStore";
import type { GuardianRecording } from "@/types/domain";
import { selectionFeedback } from "@/utils/haptics";

const STATUS: Record<GuardianRecording["status"], string> = {
  recording: "Recording",
  stopping: "Uploading",
  ready: "Ready",
  failed: "Failed",
};

function filePlayerSource(uri: string) {
  const name = uri.split("/").pop() || "clip.mp4";
  const base = uri.slice(0, uri.length - name.length);
  const html = `<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;background:#000"><video src="${name}" controls autoplay playsinline style="width:100%;height:100vh;object-fit:contain;background:#000"></video></body></html>`;
  return { html, baseUrl: base };
}

/** Saved cabin clips from POST /recordings. No stills and no live stream. */
export function RecordingsScreen() {
  const { colors } = useTheme();
  const recordings = useRideStore((state) => state.recordings);
  const refreshRecordings = useRideStore((state) => state.refreshRecordings);
  const refreshing = useRideStore((state) => state.refreshing);
  const [playing, setPlaying] = useState<string | null>(null);

  useEffect(() => {
    void refreshRecordings().catch(() => undefined);
  }, [refreshRecordings]);

  return (
    <Page
      title="Recordings"
      subtitle={recordings.length ? `${recordings.length} on this ride` : "Nothing saved yet"}
      back
      refreshing={refreshing}
      onRefresh={() => void refreshRecordings().catch(() => undefined)}
    >
      {recordings.length === 0 ? (
        <ScreenState kind="empty" title="No recordings" body="Record from the live stream. The clip is kept here when it is ready." />
      ) : (
        <View style={[styles.card, { backgroundColor: colors.bgRaised }]}>
          {playing ? (
            <View style={styles.player}>
              <WebView
                source={filePlayerSource(playing)}
                style={{ flex: 1, backgroundColor: "#000" }}
                allowsInlineMediaPlayback
                mediaPlaybackRequiresUserAction={false}
                allowFileAccess
                allowUniversalAccessFromFileURLs
                originWhitelist={["*"]}
              />
            </View>
          ) : null}
          {recordings.map((rec, index) => {
            const tone =
              rec.status === "failed" ? colors.danger : rec.status === "ready" ? colors.lime : colors.amber;
            return (
              <View
                key={rec.id}
                style={[styles.row, index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line }]}
              >
                <View style={[styles.mark, { backgroundColor: `${tone}22` }]} />
                <View style={styles.copy}>
                  <AppText variant="strong">{STATUS[rec.status]}</AppText>
                  <AppText variant="caption">
                    {clock(rec.startedAt)}
                    {rec.audio ? " · with audio" : ""}
                  </AppText>
                </View>
                {rec.status === "ready" && rec.videoUrl ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Play recording"
                    onPress={() => {
                      void selectionFeedback();
                      const url = rec.videoUrl!;
                      if (url.startsWith("file:") || url.startsWith("content:")) setPlaying(url);
                      else void Linking.openURL(url);
                    }}
                    style={[styles.play, { backgroundColor: colors.accentSoft }]}
                  >
                    <AppText variant="caption" style={{ color: colors.accent }}>
                      {playing === rec.videoUrl ? "Playing" : "Play"}
                    </AppText>
                  </Pressable>
                ) : (
                  <AppText variant="caption" style={{ color: tone }}>
                    {rec.status === "recording" ? "Live" : rec.status === "stopping" ? "Saving" : "Unavailable"}
                  </AppText>
                )}
              </View>
            );
          })}
        </View>
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 24, overflow: "hidden" },
  player: { height: 220, backgroundColor: "#000" },
  row: { minHeight: 72, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 12 },
  mark: { width: 10, height: 10, borderRadius: 5 },
  copy: { flex: 1, gap: 2 },
  play: { borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
});
