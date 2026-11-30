import "react-native-gesture-handler";

import { useCallback, useEffect, useState } from "react";
import { BackHandler } from "react-native";
import { useFonts } from "expo-font";
import { router, Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as Linking from "expo-linking";
import { Sora_500Medium, Sora_600SemiBold } from "@expo-google-fonts/sora";
import { Manrope_400Regular, Manrope_500Medium, Manrope_600SemiBold } from "@expo-google-fonts/manrope";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { BottomSheetModalProvider } from "@gorhom/bottom-sheet";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { View } from "react-native";

import { DeviceLocationBridge, RideClock } from "@/components/system/RideRuntime";
import { SplashOverlay } from "../components/system/SplashOverlay";
import { theme } from "@/constants/theme";
import { SignInScreen } from "@/features/auth/SignInScreen";
import { CallOverlay } from "@/features/calls/CallOverlay";
import { SosConfirm } from "@/features/live-map/SosConfirm";
import { ThemeProvider, useTheme } from "@/providers/ThemeProvider";
import { setUnauthorizedHandler } from "@/services/api/sessionEvents";
import { useRideStore } from "@/stores/useRideStore";
import { useSessionStore } from "@/stores/useSessionStore";

export default function RootLayout() {
  const [loaded, error] = useFonts({
    Sora_500Medium,
    Sora_600SemiBold,
    Manrope_400Regular,
    Manrope_500Medium,
    Manrope_600SemiBold,
  });
  const [splashDone, setSplashDone] = useState(false);
  const onSplashFinish = useCallback(() => setSplashDone(true), []);
  const hydrated = useSessionStore((state) => state.hydrated);

  useEffect(() => {
    const mark = () => useSessionStore.setState({ hydrated: true });
    const unsub = useSessionStore.persist.onFinishHydration(mark);
    if (useSessionStore.persist.hasHydrated()) mark();
    return () => {
      unsub();
    };
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      useSessionStore.getState().clearSession();
    });
  }, []);

  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (router.canDismiss()) {
        router.dismiss();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, []);

  if (!loaded && !error) {
    return <View style={{ flex: 1, backgroundColor: theme.bg }} />;
  }

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaProvider>
        <ThemeProvider>
          <AppFrame splashDone={splashDone && hydrated} onSplashFinish={onSplashFinish} />
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

function AppFrame({
  splashDone,
  onSplashFinish,
}: {
  splashDone: boolean;
  onSplashFinish: () => void;
}) {
  const { colors } = useTheme();
  const session = useSessionStore((state) => state.session);
  const hydrated = useSessionStore((state) => state.hydrated);

  useEffect(() => {
    if (!hydrated || session) return;
    useRideStore.setState({
      tripId: null,
      alerts: [],
      history: [],
      guardians: [],
      passengers: [],
      notices: [],
      connection: "idle",
      connectionError: null,
      booting: false,
      tripEndedNote: null,
    });
  }, [hydrated, session]);

  useEffect(() => {
    if (!session) return;
    const open = (url: string | null) => {
      if (!url) return;
      const match = url.match(/trip\/([^/?#]+)/i);
      if (!match?.[1]) return;
      const tripId = decodeURIComponent(match[1]);
      useSessionStore.getState().setPendingTripId(tripId);
      void useRideStore.getState().openTrip(tripId).catch(() => undefined);
    };
    void Linking.getInitialURL().then(open);
    const sub = Linking.addEventListener("url", (event) => open(event.url));
    return () => sub.remove();
  }, [session]);

  return (
    <BottomSheetModalProvider>
      <StatusBar style={colors.statusBar} />
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        {session ? (
          <>
            <RideClock />
            <DeviceLocationBridge />
            <Stack
              screenOptions={{
                headerShown: false,
                animation: "fade_from_bottom",
                animationDuration: 320,
                contentStyle: { backgroundColor: colors.bg },
              }}
            >
              <Stack.Screen name="(tabs)" />
              <Stack.Screen name="trip/[id]" />
              <Stack.Screen name="watch" options={{ animation: "fade", contentStyle: { backgroundColor: "#000" } }} />
              <Stack.Screen name="cabin" options={{ animation: "fade", contentStyle: { backgroundColor: "#000" } }} />
              <Stack.Screen name="snaps" />
              <Stack.Screen name="recordings" />
              <Stack.Screen name="ride-alerts" />
              <Stack.Screen name="vehicle/[id]" />
              <Stack.Screen name="settings" />
              <Stack.Screen name="evidence/[id]" />
              <Stack.Screen name="claim" options={{ presentation: "modal" }} />
            </Stack>
            <SosConfirm />
            <CallOverlay />
          </>
        ) : (
          <SignInScreen />
        )}
        {!splashDone ? <SplashOverlay onFinish={onSplashFinish} /> : null}
      </View>
    </BottomSheetModalProvider>
  );
}
