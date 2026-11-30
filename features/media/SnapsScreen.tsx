import { useEffect, useState } from "react";
import { Modal, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { Image } from "expo-image";
import { useLocalSearchParams } from "expo-router";

import { Page } from "@/components/layout/Page";
import { AppText } from "@/components/ui/AppText";
import { ScreenState } from "@/components/ui/ScreenState";
import { clock } from "@/constants/format";
import { elevation } from "@/constants/theme";
import { authedImageSource } from "@/services/api/media";
import { useTheme } from "@/providers/ThemeProvider";
import { useRideStore } from "@/stores/useRideStore";
import type { GuardianSnapshot } from "@/types/domain";
import { loadTripSnapshots } from "@/utils/tripMedia";
import { readTripScope } from "@/utils/tripScope";

/** Saved stills from POST /snapshots. No live video and no recordings. */
export function SnapsScreen() {
  const params = useLocalSearchParams<{
    scope?: string;
    rideId?: string;
    tripId?: string;
    startedAt?: string;
    endedAt?: string;
  }>();
  const scope = readTripScope(params);
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const storeSnapshots = useRideStore((state) => state.snapshots);
  const refreshSnapshots = useRideStore((state) => state.refreshSnapshots);
  const refreshing = useRideStore((state) => state.refreshing);
  const [scopedSnaps, setScopedSnaps] = useState<GuardianSnapshot[]>([]);
  const [scopedLoading, setScopedLoading] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const tile = Math.floor((width - 16 * 2 - 10) / 2);
  const snapshots = scope.scoped ? scopedSnaps : storeSnapshots;
  const open = snapshots.find((snap) => snap.id === openId) ?? null;

  useEffect(() => {
    if (scope.scoped) return;
    void refreshSnapshots().catch(() => undefined);
  }, [refreshSnapshots, scope.scoped]);

  useEffect(() => {
    if (!scope.scoped) return;
    let alive = true;
    setScopedLoading(true);
    void loadTripSnapshots(scope.rideId, scope.tripId, scope.startedAt, scope.endedAt)
      .then((rows) => {
        if (alive) setScopedSnaps(rows);
      })
      .catch(() => {
        if (alive) setScopedSnaps([]);
      })
      .finally(() => {
        if (alive) setScopedLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [scope.endedAt, scope.rideId, scope.scoped, scope.startedAt, scope.tripId]);

  return (
    <Page
      title="Snaps"
      subtitle={snapshots.length ? `${snapshots.length} saved` : "Nothing saved yet"}
      back
      refreshing={scope.scoped ? scopedLoading : refreshing}
      onRefresh={() => {
        if (!scope.scoped) {
          void refreshSnapshots().catch(() => undefined);
          return;
        }
        setScopedLoading(true);
        void loadTripSnapshots(scope.rideId, scope.tripId, scope.startedAt, scope.endedAt)
          .then(setScopedSnaps)
          .catch(() => setScopedSnaps([]))
          .finally(() => setScopedLoading(false));
      }}
    >
      {snapshots.length === 0 ? (
        <ScreenState kind="empty" title="No snaps" body="Snap from the live stream. The still is kept here." />
      ) : (
        <View style={styles.grid}>
          {snapshots.map((snap) => (
            <Pressable
              key={snap.id}
              accessibilityRole="button"
              accessibilityLabel={`${snap.channel === "cms" ? "Cabin" : "Driver"} snap`}
              onPress={() => setOpenId(snap.id)}
              style={[styles.card, elevation.soft, { width: tile, backgroundColor: colors.bgRaised, shadowColor: colors.shadow }]}
            >
              <Image
                source={authedImageSource(snap.imageUrl) ?? { uri: snap.imageUrl }}
                style={{ width: tile, height: Math.round(tile * 0.78) }}
                contentFit="cover"
                cachePolicy="memory-disk"
              />
              <View style={styles.meta}>
                <AppText variant="strong" style={{ fontSize: 14 }}>
                  {snap.channel === "cms" ? "Cabin" : "Driver"}
                </AppText>
                <AppText variant="caption">{clock(snap.at)}</AppText>
              </View>
            </Pressable>
          ))}
        </View>
      )}

      <Modal visible={open != null} animationType="fade" transparent onRequestClose={() => setOpenId(null)}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close snap" onPress={() => setOpenId(null)} style={styles.preview}>
          {open ? (
            <>
              <Image
                source={authedImageSource(open.imageUrl) ?? { uri: open.imageUrl }}
                style={styles.previewImage}
                contentFit="contain"
                cachePolicy="memory-disk"
              />
              <AppText variant="caption" style={{ color: "#F5F5F7" }}>
                {open.channel === "cms" ? "Cabin" : "Driver"} · {clock(open.at)}
              </AppText>
            </>
          ) : null}
        </Pressable>
      </Modal>
    </Page>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  card: { borderRadius: 22, overflow: "hidden" },
  meta: { paddingHorizontal: 12, paddingVertical: 10, gap: 2 },
  preview: {
    flex: 1,
    backgroundColor: "rgba(6,8,12,0.94)",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    padding: 20,
  },
  previewImage: { width: "100%", height: "72%" },
});
