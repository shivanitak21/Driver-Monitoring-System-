import { Tabs } from "expo-router";

import { DockTabBar } from "@/components/layout/DockTabBar";
import { useTheme } from "@/providers/ThemeProvider";
import { useSessionStore } from "@/stores/useSessionStore";

export default function TabLayout() {
  const { colors } = useTheme();
  const guardian = useSessionStore((state) => state.session?.role) === "guardian";

  return (
    <Tabs
      tabBar={(props) => <DockTabBar {...props} />}
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: colors.bg },
        tabBarStyle: {
          position: "absolute",
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: "transparent",
          borderTopWidth: 0,
          elevation: 0,
          shadowOpacity: 0,
        },
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Home" }} />
      <Tabs.Screen name="code" options={{ title: "Code", href: guardian ? null : undefined }} />
      <Tabs.Screen name="cabin" options={{ title: "Monitor", href: guardian ? undefined : null }} />
      <Tabs.Screen name="alerts" options={{ title: "Alerts", href: guardian ? undefined : null }} />
      <Tabs.Screen name="trips" options={{ title: "History" }} />
      <Tabs.Screen name="guardians" options={{ title: "Family", href: guardian ? undefined : null }} />
      <Tabs.Screen name="profile" options={{ title: "Profile", href: guardian ? null : undefined }} />
    </Tabs>
  );
}
