import { useEffect, useState } from "react";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { CabinWatchPlayer } from "@/components/media/CabinWatchPlayer";
import { AppText } from "@/components/ui/AppText";
import { ChevronLeft } from "@/components/ui/icons";
import { useRideStore } from "@/stores/useRideStore";
import { useSessionStore } from "@/stores/useSessionStore";

/** Full-screen live video. Camera stills stay on the monitor screen. */
export function WatchScreen() {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const role = useSessionStore((state) => state.session?.role);
  const videoSession = useRideStore((state) => state.videoSession);
  const startWatch = useRideStore((state) => state.startWatch);
  const stopWatch = useRideStore((state) => state.stopWatch);
  const [note, setNote] = useState("");

  useEffect(() => {
    if (role === "passenger") router.replace("/");
  }, [role]);

  useEffect(() => {
    if (role === "passenger" || videoSession) return;
    let alive = true;
    void startWatch().catch((error: unknown) => {
      if (!alive) return;
      setNote(error instanceof Error ? error.message : "Live stream did not start");
    });
    return () => {
      alive = false;
    };
  }, [role, startWatch, videoSession]);

  const close = () => {
    void stopWatch().catch(() => undefined);
    if (router.canGoBack()) router.back();
    else router.replace("/cabin");
  };

  const playerHeight = Math.max(280, height - insets.top - insets.bottom - 120);

  return (
    <View style={[styles.fill, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 12 }]}>
      <View style={styles.bar}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close live stream" onPress={close} hitSlop={8} style={styles.back}>
          <ChevronLeft size={22} color="#F5F5F7" strokeWidth={2} />
        </Pressable>
        <AppText variant="strong" style={{ color: "#F5F5F7" }}>
          Live stream
        </AppText>
      </View>
      {videoSession ? (
        <CabinWatchPlayer session={videoSession} listen={false} layout="both" selected="dms" onSelect={() => undefined} height={playerHeight} broad />
      ) : (
        <View style={styles.wait}>
          <AppText variant="body" style={{ color: "#F5F5F7", textAlign: "center" }}>
            {note || "Opening the live stream"}
          </AppText>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: "#000", paddingHorizontal: 12, gap: 12 },
  bar: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44 },
  back: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  wait: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 24 },
});
