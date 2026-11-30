import { useEffect, useMemo, useState } from "react";
import { StyleSheet, TextInput, View } from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import { router, useLocalSearchParams } from "expo-router";

import { Page } from "@/components/layout/Page";
import { AppText } from "@/components/ui/AppText";
import { Button } from "@/components/ui/Button";
import { InsetGroup } from "@/components/ui/InsetGroup";
import { typeface } from "@/constants/theme";
import { useTheme } from "@/providers/ThemeProvider";
import { ApiError } from "@/services/api/http";
import { services } from "@/services/createServices";
import { useRideStore } from "@/stores/useRideStore";
import { useSessionStore } from "@/stores/useSessionStore";

export function ClaimScreen({ tab = false }: { tab?: boolean }) {
  const { colors } = useTheme();
  const role = useSessionStore((state) => state.session?.role);
  const openTrip = useRideStore((state) => state.openTrip);
  const setJoinedTripId = useSessionStore((state) => state.setJoinedTripId);
  const refreshHistory = useRideStore((state) => state.refreshHistory);
  const { scan } = useLocalSearchParams<{ scan?: string }>();
  const [permission, requestPermission] = useCameraPermissions();
  const [scanning, setScanning] = useState(scan === "1");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [locked, setLocked] = useState(false);

  const styles = useMemo(
    () =>
      StyleSheet.create({
        stack: { gap: 14 },
        field: {
          minHeight: 52,
          paddingHorizontal: 16,
          color: colors.ink,
          fontSize: 22,
          letterSpacing: 3,
          textAlign: "center",
          ...typeface("body"),
        },
        camera: { height: 280, borderRadius: 14, overflow: "hidden", marginBottom: 16, backgroundColor: colors.bgRaised },
        actions: { gap: 10 },
      }),
    [colors],
  );

  const submit = async (raw: string) => {
    if (!services.api || busy) return;
    const next = claimCodeFromScan(raw);
    if (!next) {
      setError("That code is not an open trip. Check the cab screen again.");
      setLocked(false);
      return;
    }
    setCode(next);
    setBusy(true);
    setError("");
    try {
      const claimed = await services.api.claimTrip(next);
      setJoinedTripId(claimed.tripId);
      await refreshHistory().catch(() => undefined);
      await openTrip(claimed.tripId);
      router.replace(`/trip/${claimed.tripId}`);
    } catch (err) {
      setLocked(false);
      if (err instanceof ApiError && err.status === 404) {
        setError("That code is not an open trip. Check the cab screen again.");
      } else if (err instanceof ApiError && err.status === 403) {
        setError(err.detail || "Only a passenger can join a cab this way.");
      } else if (err instanceof ApiError) {
        setError(err.detail || err.message);
      } else if (err instanceof Error) {
        setError(err.message);
      } else {
        setError("Could not join this trip.");
      }
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (scan !== "1") return;
    let alive = true;
    void (async () => {
      const current = permission?.granted;
      if (current) {
        setScanning(true);
        return;
      }
      const result = await requestPermission();
      if (!alive) return;
      if (!result.granted) setError("Camera access is needed to scan the cab code.");
      else setScanning(true);
    })();
    return () => {
      alive = false;
    };
    // Ask once when this screen opens from Scan QR.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scan]);

  if (role === "guardian") {
    return (
      <Page title="Scan" subtitle="Passengers only" back={!tab}>
        <AppText variant="body">Guardians follow trips. They don’t scan a cab code.</AppText>
      </Page>
    );
  }

  return (
    <Page title={tab ? "Cabin code" : "Scan cab"} subtitle="The code on the cab screen joins you to this ride. It is not your login code." back={!tab}>
      <View style={styles.stack}>
        {scanning && permission?.granted ? (
          <View style={styles.camera}>
            <CameraView
              style={StyleSheet.absoluteFill}
              facing="back"
              barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
              onBarcodeScanned={
                locked || busy
                  ? undefined
                  : ({ data }) => {
                      setLocked(true);
                      void submit(data);
                    }
              }
            />
          </View>
        ) : null}

        <InsetGroup footer="The code on the cab screen joins you to this ride. It is not your login code.">
          <TextInput
            value={code}
            onChangeText={(value) => setCode(value.toUpperCase())}
            placeholder="A3F19C"
            placeholderTextColor={colors.inkFaint}
            autoCapitalize="characters"
            autoCorrect={false}
            style={styles.field}
          />
        </InsetGroup>
        {error ? (
          <AppText variant="caption" style={{ color: colors.dangerSoft, marginTop: -10, marginBottom: 12 }}>
            {error}
          </AppText>
        ) : null}
        <View style={styles.actions}>
          <Button
            label={busy ? "Joining…" : "Join this cab"}
            disabled={busy || code.trim().length < 4}
            onPress={() => void submit(code)}
          />
          <Button
            label={scanning ? "Hide camera" : "Scan QR"}
            tone="ghost"
            onPress={() => {
              if (!permission?.granted) {
                void requestPermission().then((result) => {
                  if (result.granted) setScanning(true);
                  else setError("Camera access is needed to scan the cab code.");
                });
                return;
              }
              setScanning((open) => !open);
              setLocked(false);
            }}
          />
        </View>
      </View>
    </Page>
  );
}

/** Cabin QR is a short hex code. A URL still yields that code. */
export function claimCodeFromScan(raw: string): string {
  const text = raw.trim();
  if (!text) return "";
  const query = text.match(/[?&](?:code|claim)=([A-Za-z0-9]+)/i);
  if (query?.[1]) return query[1].toUpperCase();
  const tail = text.split(/[/?#]/).filter(Boolean).pop() ?? text;
  const hex = tail.match(/[A-Fa-f0-9]{4,16}/);
  return (hex?.[0] ?? tail).replace(/\s+/g, "").toUpperCase();
}
