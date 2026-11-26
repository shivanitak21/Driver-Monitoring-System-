import { useCallback } from "react";
import { useFocusEffect } from "expo-router";

import { useRideStore } from "@/stores/useRideStore";

/** Re-fetch guardian API data whenever a screen comes into focus. */
export function useLiveApiRefresh(
  kind: "all" | "alerts" | "guardians" | "cabin" | "notices" = "all",
) {
  const liveMode = useRideStore((state) => state.liveMode);
  const refreshAll = useRideStore((state) => state.refreshAll);
  const refreshAlerts = useRideStore((state) => state.refreshAlerts);
  const refreshGuardians = useRideStore((state) => state.refreshGuardians);
  const refreshNotices = useRideStore((state) => state.refreshNotices);
  const refreshCabin = useRideStore((state) => state.refreshCabin);
  const refreshFrames = useRideStore((state) => state.refreshFrames);
  const refreshAnalysis = useRideStore((state) => state.refreshAnalysis);
  const refreshHistory = useRideStore((state) => state.refreshHistory);

  useFocusEffect(
    useCallback(() => {
      if (!liveMode) return;
      const quiet = (work: Promise<unknown>) => {
        void work.catch(() => undefined);
      };
      if (kind === "alerts") {
        quiet(refreshAlerts("all"));
        return;
      }
      if (kind === "guardians") {
        quiet(Promise.all([refreshGuardians(), refreshNotices()]));
        return;
      }
      if (kind === "cabin") {
        // Do not call GET /video here — that starts Watch publish on the car.
        quiet(Promise.all([refreshCabin(), refreshFrames(), refreshAnalysis()]));
        return;
      }
      if (kind === "notices") {
        quiet(refreshNotices());
        return;
      }
      quiet(refreshAll().then(() => refreshHistory()));
    }, [
      kind,
      liveMode,
      refreshAlerts,
      refreshAll,
      refreshAnalysis,
      refreshCabin,
      refreshFrames,
      refreshGuardians,
      refreshHistory,
      refreshNotices,
    ]),
  );
}
