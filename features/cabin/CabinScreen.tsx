import { useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { LiveStill } from "@/components/media/LiveStill";
import { cameraReading } from "@/components/media/StreamReading";
import { AppText } from "@/components/ui/AppText";
import { ChevronLeft } from "@/components/ui/icons";
import { useRideStore } from "@/stores/useRideStore";
import { useSessionStore } from "@/stores/useSessionStore";
import { selectionFeedback } from "@/utils/haptics";
import { closeScreen } from "@/utils/navigation";

const INK = "#F5F5F7";

const CAMERAS = [
  { id: "both", label: "Both" },
  { id: "dms", label: "Driver" },
  { id: "cms", label: "Cabin" },
] as const;

/** JPEG frames from GET /frames/live. This screen does not open the live video room. */
export function CabinScreen() {
  const insets = useSafeAreaInsets();
  const role = useSessionStore((state) => state.session?.role);
  const frameDms = useRideStore((state) => state.frameDms);
  const frameCms = useRideStore((state) => state.frameCms);
  const analysis = useRideStore((state) => state.analysis);
  const refreshFrames = useRideStore((state) => state.refreshFrames);
  const [layout, setLayout] = useState<(typeof CAMERAS)[number]["id"]>("both");
  const [stageH, setStageH] = useState(420);

  useEffect(() => {
    if (role === "passenger") router.replace("/");
  }, [role]);

  useEffect(() => {
    if (role === "passenger") return;
    void refreshFrames().catch(() => undefined);
    const id = setInterval(() => {
      void refreshFrames().catch(() => undefined);
    }, 2000);
    return () => clearInterval(id);
  }, [refreshFrames, role]);

  const showDriver = layout !== "cms";
  const showCabin = layout !== "dms";
  const paneH = showDriver && showCabin ? Math.max(140, Math.floor((stageH - 6) / 2)) : Math.max(220, stageH);

  if (role === "passenger") return null;

  return (
    <View style={[styles.fill, { paddingTop: insets.top + 8, paddingBottom: Math.max(insets.bottom, 16) }]}>
      <View style={styles.top}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => closeScreen("/")} style={styles.glassBtn}>
          <ChevronLeft size={20} color={INK} strokeWidth={2.2} />
        </Pressable>
        <View style={styles.titleBlock}>
          <AppText variant="strong" style={{ color: INK }}>
            Photo
          </AppText>
          <AppText variant="caption" style={{ color: "rgba(245,245,247,0.62)" }}>
            Latest frames
          </AppText>
        </View>
        <View style={styles.glassBtn} />
      </View>

      <View style={styles.segment}>
        {CAMERAS.map((item) => {
          const selected = layout === item.id;
          return (
            <Pressable
              key={item.id}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              onPress={() => {
                void selectionFeedback();
                setLayout(item.id);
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

      <View
        style={styles.stage}
        onLayout={(event) => {
          const next = Math.round(event.nativeEvent.layout.height);
          if (next > 80 && next !== stageH) setStageH(next);
        }}
      >
        {showDriver ? (
          <LiveStill
            frame={frameDms}
            label="Driver"
            height={paneH}
            embedded
            caption={cameraReading(analysis?.dms)}
          />
        ) : null}
        {showCabin ? (
          <LiveStill
            frame={frameCms}
            label="Cabin"
            height={paneH}
            embedded
            caption={cameraReading(analysis?.cms)}
          />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: "#07080B", paddingHorizontal: 16, gap: 12 },
  top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  titleBlock: { alignItems: "center", gap: 1 },
  glassBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.08)",
  },
  segment: {
    flexDirection: "row",
    padding: 3,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.08)",
  },
  segmentItem: { flex: 1, minHeight: 34, borderRadius: 999, alignItems: "center", justifyContent: "center" },
  segmentOn: { backgroundColor: INK },
  stage: { flex: 1, borderRadius: 28, overflow: "hidden", backgroundColor: "#000", gap: 6 },
});
