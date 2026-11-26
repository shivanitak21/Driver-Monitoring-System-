import { useEffect, useRef } from "react";
import * as Location from "expo-location";

import { connectLiveSocket, type LiveSocket } from "@/services/api/liveSocket";
import { services } from "@/services/createServices";
import { useRideStore } from "@/stores/useRideStore";
import { useSessionStore } from "@/stores/useSessionStore";

export function RideClock() {
  const tick = useRideStore((state) => state.tick);
  const liveMode = useRideStore((state) => state.liveMode);
  const bootstrapLive = useRideStore((state) => state.bootstrapLive);
  const applyRide = useRideStore((state) => state.applyRide);
  const prependAlert = useRideStore((state) => state.prependAlert);
  const patchAnalysis = useRideStore((state) => state.patchAnalysis);
  const setConnection = useRideStore((state) => state.setConnection);
  const rideId = useRideStore((state) => state.rideId);
  const tripId = useRideStore((state) => state.tripId);
  const token = useSessionStore((state) => state.session?.token ?? "");
  const socketRef = useRef<LiveSocket | null>(null);
  const reconnectedTrip = useRef(false);

  useEffect(() => {
    if (liveMode) {
      if (!token) return;
      void bootstrapLive();
      return;
    }
    const bootTimer = setTimeout(() => useRideStore.setState({ booting: false }), 900);
    const id = setInterval(() => tick(250), 250);
    return () => {
      clearTimeout(bootTimer);
      clearInterval(id);
    };
  }, [bootstrapLive, liveMode, tick, token]);

  useEffect(() => {
    if (!liveMode || !services.api || !tripId || !token) return;

    let cancelled = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    reconnectedTrip.current = false;

    const open = () => {
      if (cancelled) return;
      socketRef.current?.close();
      const socket = connectLiveSocket(useRideStore.getState().rideId, token, {
        onOpen: () => {
          if (!cancelled) setConnection("live", null);
        },
        onRide: (ride) => {
          if (!cancelled) applyRide(ride);
        },
        onAlert: (alert, ride) => {
          if (cancelled) return;
          if (ride) applyRide(ride);
          prependAlert(alert);
        },
        onAnalysis: (channel, analysis) => {
          if (!cancelled) patchAnalysis(channel, analysis);
        },
        onError: () => {
          if (!cancelled) setConnection("degraded", "Live updates interrupted.");
        },
        onClose: (code) => {
          if (cancelled) return;
          if (code === 4410) {
            useRideStore.setState({
              rideStatus: "ended",
              tripEndedNote: "This journey is over. You can still open alerts and clips.",
            });
            setConnection("live", null);
            return;
          }
          if (code === 1008) {
            setConnection("error", "You are not allowed on this trip.");
            return;
          }
          if (code === 4001 && !reconnectedTrip.current) {
            reconnectedTrip.current = true;
            reconnectTimer = setTimeout(open, 600);
            return;
          }
          if (code === 4001) {
            setConnection("live", null);
            useRideStore.setState({
              tripEndedNote: "This journey is over. You can still open alerts and clips.",
            });
            return;
          }
          setConnection("degraded", "Live socket closed. Reconnecting…");
          reconnectTimer = setTimeout(open, 2500);
        },
      });
      socketRef.current = socket;
      if (!socket) {
        setConnection("degraded", "WebSocket is unavailable in this runtime.");
      }
    };

    open();

    return () => {
      cancelled = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      socketRef.current?.close();
      socketRef.current = null;
    };
  }, [applyRide, liveMode, patchAnalysis, prependAlert, rideId, setConnection, token, tripId]);

  return null;
}

export function DeviceLocationBridge() {
  const placeOnPhone = useRideStore((state) => state.placeOnPhone);
  const publishTelemetry = useRideStore((state) => state.publishTelemetry);
  const liveMode = useRideStore((state) => state.liveMode);
  const tripId = useRideStore((state) => state.tripId);
  const rideStatus = useRideStore((state) => state.rideStatus);
  const role = useSessionStore((state) => state.session?.role);

  useEffect(() => {
    if (liveMode) return;
    let subscription: Location.LocationSubscription | null = null;
    let alive = true;

    const publish = (fix: Location.LocationObject) => {
      if (!alive) return;
      placeOnPhone({
        latitude: fix.coords.latitude,
        longitude: fix.coords.longitude,
      });
    };

    void (async () => {
      try {
        let permission = await Location.getForegroundPermissionsAsync();
        if (!permission.granted) {
          permission = await Location.requestForegroundPermissionsAsync();
        }
        if (!alive || !permission.granted) return;
        useRideStore.getState().setShowDeviceLocation(true);
        const current = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.High,
        });
        publish(current);
        subscription = await Location.watchPositionAsync(
          { accuracy: Location.Accuracy.High, distanceInterval: 8, timeInterval: 3000 },
          publish,
        );
        if (!alive) subscription.remove();
      } catch {
        // Location permission can succeed without a fix.
      }
    })();

    return () => {
      alive = false;
      subscription?.remove();
    };
  }, [liveMode, placeOnPhone]);

  useEffect(() => {
    if (!liveMode || role !== "passenger" || !tripId || rideStatus !== "active") return;
    let subscription: Location.LocationSubscription | null = null;
    let alive = true;

    const publish = (fix: Location.LocationObject) => {
      if (!alive) return;
      void publishTelemetry({
        latitude: fix.coords.latitude,
        longitude: fix.coords.longitude,
      });
    };

    void (async () => {
      try {
        let permission = await Location.getForegroundPermissionsAsync();
        if (!permission.granted) {
          permission = await Location.requestForegroundPermissionsAsync();
        }
        if (!alive || !permission.granted) return;
        const current = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.High,
        });
        publish(current);
        subscription = await Location.watchPositionAsync(
          { accuracy: Location.Accuracy.High, distanceInterval: 8, timeInterval: 4000 },
          publish,
        );
        if (!alive) subscription.remove();
      } catch {
        // GPS is optional. The car still reports its own position.
      }
    })();

    return () => {
      alive = false;
      subscription?.remove();
    };
  }, [liveMode, publishTelemetry, rideStatus, role, tripId]);

  return null;
}
