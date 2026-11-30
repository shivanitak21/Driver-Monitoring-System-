import { useEffect, useState, type ReactNode } from "react";
import { ActivityIndicator, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { CabinTalkPublisher } from "@/components/media/CabinTalkPublisher";
import { CabinWatchPlayer, type WatchLayout } from "@/components/media/CabinWatchPlayer";
import { AppText } from "@/components/ui/AppText";
import { Camera, ChevronLeft, CircleDot, Ear, Mic } from "@/components/ui/icons";
import { ApiError } from "@/services/api/http";
import { ensureMicrophonePermission } from "@/services/media/micPermission";
import { saveRemoteImageToGallery } from "@/services/media/gallery";
import { useRideStore } from "@/stores/useRideStore";
import { useSessionStore } from "@/stores/useSessionStore";
import type { MediaChannel } from "@/types/domain";
import { friendlyActionError } from "@/utils/errors";
import { notificationFeedback, selectionFeedback } from "@/utils/haptics";
import { closeScreen } from "@/utils/navigation";

const INK = "#F5F5F7";

const CAMERAS = [
  { id: "both", label: "Both" },
  { id: "dms", label: "Driver" },
  { id: "cms", label: "Cabin" },
] as const;

/** Full-screen LiveKit stream. Snap, record, speak, and cabin audio sit on the picture. */
export function WatchScreen() {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const role = useSessionStore((state) => state.session?.role);
  const videoSession = useRideStore((state) => state.videoSession);
  const talkSession = useRideStore((state) => state.talkSession);
  const activeRecording = useRideStore((state) => state.activeRecording);
  const startWatch = useRideStore((state) => state.startWatch);
  const stopWatch = useRideStore((state) => state.stopWatch);
  const startTalk = useRideStore((state) => state.startTalk);
  const stopTalk = useRideStore((state) => state.stopTalk);
  const startRecording = useRideStore((state) => state.startRecording);
  const stopRecording = useRideStore((state) => state.stopRecording);
  const takeSnapshot = useRideStore((state) => state.takeSnapshot);
  const refreshSnapshots = useRideStore((state) => state.refreshSnapshots);
  const refreshRecordings = useRideStore((state) => state.refreshRecordings);

  const [cameras, setCameras] = useState<WatchLayout>("both");
  const [channel, setChannel] = useState<MediaChannel>("dms");
  const [listening, setListening] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState("");

  const speaking = Boolean(talkSession);
  const recordingNow = activeRecording?.status === "recording";

  useEffect(() => {
    if (role === "passenger") router.replace("/");
  }, [role]);

  useEffect(() => {
    if (role === "passenger") return;
    let alive = true;
    void startWatch().catch((error: unknown) => {
      if (!alive) return;
      setNote(error instanceof Error ? error.message : "Live stream did not start");
    });
    return () => {
      alive = false;
      void useRideStore.getState().stopWatch().catch(() => undefined);
    };
  }, [role, startWatch]);

  const run = async (key: string, work: () => Promise<void>) => {
    setBusy(key);
    setNote("");
    try {
      await work();
      void selectionFeedback();
    } catch (error) {
      setNote(friendlyActionError(error));
    } finally {
      setBusy(null);
    }
  };

  const close = () => {
    void stopWatch().catch(() => undefined);
    void stopTalk().catch(() => undefined);
    closeScreen("/");
  };

  if (role === "passenger") return null;

  return (
    <View style={styles.fill}>
      {videoSession ? (
        <CabinWatchPlayer
          session={videoSession}
          listen={listening}
          layout={cameras}
          selected={channel}
          onSelect={setChannel}
          height={height}
          broad
        />
      ) : (
        <View style={styles.wait}>
          <AppText variant="strong" style={{ color: INK, textAlign: "center" }}>
            {note || "Connecting the live stream"}
          </AppText>
        </View>
      )}

      <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
        <View style={[styles.top, { paddingTop: insets.top + 8 }]} pointerEvents="box-none">
          <Pressable accessibilityRole="button" accessibilityLabel="Close live stream" onPress={close} style={styles.glassBtn}>
            <ChevronLeft size={20} color={INK} strokeWidth={2.2} />
          </Pressable>
          <View style={styles.livePill}>
            <View style={styles.liveDot} />
            <AppText variant="caption" style={{ color: INK }}>
              Live
            </AppText>
          </View>
          <View style={styles.glassBtn} />
        </View>

        <View style={styles.segment} pointerEvents="auto">
          {CAMERAS.map((item) => {
            const selected = cameras === item.id;
            return (
              <Pressable
                key={item.id}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => {
                  void selectionFeedback();
                  setCameras(item.id);
                  if (item.id === "dms" || item.id === "cms") setChannel(item.id);
                }}
                style={[styles.segmentItem, selected && styles.segmentOn]}
              >
                <AppText variant="caption" style={{ color: selected ? "#0A0A0C" : INK }}>
                  {item.label}
                </AppText>
              </Pressable>
            );
          })}
        </View>

        <View style={{ flex: 1 }} pointerEvents="none" />

        {note && videoSession ? (
          <AppText variant="caption" style={styles.note}>
            {note}
          </AppText>
        ) : null}

        <View style={[styles.dock, { paddingBottom: Math.max(insets.bottom, 16) }]}>
          <DockButton
            label={listening ? "Mute" : "Audio"}
            busy={busy === "listen"}
            active={listening}
            onPress={() => run("listen", async () => setListening((value) => !value))}
            icon={<Ear size={22} color={listening ? "#0A0A0C" : INK} strokeWidth={1.7} />}
          />
          <DockButton
            label={recordingNow ? "Stop" : "Record"}
            busy={busy === "record"}
            active={recordingNow}
            danger
            onPress={() =>
              run("record", async () => {
                if (useRideStore.getState().activeRecording?.status === "recording") {
                  await stopRecording();
                  await refreshRecordings().catch(() => undefined);
                  return;
                }
                await startRecording();
              })
            }
            icon={<CircleDot size={22} color={recordingNow ? "#fff" : INK} strokeWidth={1.7} />}
          />
          <DockButton
            label="Snap"
            busy={busy === "snap"}
            onPress={() =>
              run("snap", async () => {
                const snap = await takeSnapshot(channel);
                if (snap?.imageUrl) {
                  void saveRemoteImageToGallery(snap.imageUrl, `vms-${snap.channel}-${snap.id}.jpg`).catch(() => undefined);
                }
                await refreshSnapshots().catch(() => undefined);
                void notificationFeedback();
                setNote("Saved to Snaps");
              })
            }
            icon={<Camera size={22} color={INK} strokeWidth={1.7} />}
          />
          <DockButton
            label={speaking ? "End" : "Speak"}
            busy={busy === "speak"}
            active={speaking}
            danger
            onPress={() =>
              run("speak", async () => {
                if (speaking) {
                  await stopTalk();
                  return;
                }
                try {
                  await ensureMicrophonePermission();
                  await startTalk();
                } catch (error) {
                  if (error instanceof ApiError && error.status === 404) throw new Error("Speak isn’t available on this server yet.");
                  if (error instanceof ApiError && error.status === 409) throw new Error("Speak needs the live video service.");
                  if (error instanceof ApiError && error.status === 403) throw new Error("Sharing is off, so Speak is blocked.");
                  throw error;
                }
              })
            }
            icon={<Mic size={22} color={speaking ? "#fff" : INK} strokeWidth={1.7} />}
          />
        </View>
      </View>

      {speaking && talkSession ? <CabinTalkPublisher session={talkSession} /> : null}
    </View>
  );
}

function DockButton({
  label,
  icon,
  onPress,
  busy,
  active,
  danger,
}: {
  label: string;
  icon: ReactNode;
  onPress: () => void;
  busy: boolean;
  active?: boolean;
  danger?: boolean;
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} disabled={busy} style={styles.dockItem}>
      <View style={[styles.orb, active && !danger && styles.orbOn, active && danger && styles.orbDanger, busy && { opacity: 0.55 }]}>
        {busy ? <ActivityIndicator color={active && !danger ? "#0A0A0C" : INK} /> : icon}
      </View>
      <AppText variant="caption" style={{ color: INK, fontSize: 11 }}>
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: "#000" },
  wait: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 28 },
  top: {
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  glassBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(12,14,18,0.55)",
  },
  livePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: "rgba(12,14,18,0.55)",
  },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: "#FF5A52" },
  segment: {
    alignSelf: "center",
    marginTop: 14,
    flexDirection: "row",
    padding: 3,
    borderRadius: 999,
    backgroundColor: "rgba(12,14,18,0.55)",
    width: 260,
  },
  segmentItem: { flex: 1, minHeight: 32, borderRadius: 999, alignItems: "center", justifyContent: "center" },
  segmentOn: { backgroundColor: INK },
  note: { color: "#FFB020", textAlign: "center", marginBottom: 8, paddingHorizontal: 24 },
  dock: {
    flexDirection: "row",
    justifyContent: "space-evenly",
    paddingTop: 8,
    backgroundColor: "rgba(0,0,0,0.28)",
  },
  dockItem: { alignItems: "center", gap: 6, minWidth: 68 },
  orb: {
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(28,30,36,0.72)",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.18)",
  },
  orbOn: { backgroundColor: INK },
  orbDanger: { backgroundColor: "#FF453A", borderColor: "transparent" },
});
