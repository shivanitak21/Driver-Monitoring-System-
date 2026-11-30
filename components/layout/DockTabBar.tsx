import { Pressable, StyleSheet, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import { Bell, Camera, Home, Route, User, Users, Video } from "@/components/ui/icons";
import { router } from "expo-router";
import type { BottomTabBarProps } from "expo-router/js-tabs";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { selectionFeedback } from "@/utils/haptics";

import { AppText } from "@/components/ui/AppText";
import { Glass } from "@/components/ui/Glass";
import { useTheme } from "@/providers/ThemeProvider";
import { useRideStore } from "@/stores/useRideStore";
import { useSessionStore } from "@/stores/useSessionStore";

const tabs: Record<string, { label: string; Icon: typeof Home }> = {
  index: { label: "Home", Icon: Home },
  code: { label: "Code", Icon: Camera },
  cabin: { label: "Monitor", Icon: Video },
  alerts: { label: "Alerts", Icon: Bell },
  trips: { label: "Rides", Icon: Route },
  guardians: { label: "People", Icon: Users },
  profile: { label: "You", Icon: User },
};

function TabItem({
  focused,
  label,
  Icon,
  badge,
  onPress,
  testID,
}: {
  focused: boolean;
  label: string;
  Icon: typeof Home;
  badge: number;
  onPress: () => void;
  testID: string;
}) {
  const { colors } = useTheme();
  const scale = useSharedValue(1);

  const anim = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityState={{ selected: focused }}
      accessibilityLabel={label}
      onPressIn={() => {
        scale.value = withSpring(0.92, { damping: 18, stiffness: 320 });
      }}
      onPressOut={() => {
        scale.value = withSpring(1, { damping: 14, stiffness: 280 });
      }}
      onPress={onPress}
      style={styles.item}
    >
      <Animated.View style={[styles.itemInner, anim]}>
        {focused ? (
          <View style={[styles.activeHalo, { backgroundColor: colors.accentSoft }]} />
        ) : null}
        <Icon
          color={focused ? colors.accent : colors.inkFaint}
          size={20}
          strokeWidth={focused ? 2.1 : 1.6}
        />
        <AppText
          variant="caption"
          style={{
            color: focused ? colors.accent : colors.inkFaint,
            fontSize: 10,
            letterSpacing: 0.15,
          }}
        >
          {label}
        </AppText>
        {badge > 0 ? <View style={[styles.badge, { backgroundColor: colors.danger }]} /> : null}
      </Animated.View>
    </Pressable>
  );
}

export function DockTabBar({ state, descriptors, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const role = useSessionStore((store) => store.session?.role);
  const openAlerts = useRideStore((store) =>
    store.alerts.filter((alert) => !alert.acknowledged).length,
  );
  const currentKey = state.routes[state.index]?.key;
  const visible = state.routes.filter((route) => {
    const href = (descriptors[route.key]?.options as { href?: string | null } | undefined)?.href;
    return href !== null;
  });

  return (
    <View style={[styles.host, { paddingBottom: Math.max(insets.bottom, 10) }]} pointerEvents="box-none">
      <Glass variant="float" radius={30} intensity={56}>
        <View style={styles.pill}>
          {visible.map((route) => {
            const focused = route.key === currentKey;
            const item = tabs[route.name] ?? { label: route.name, Icon: Home };
            const label =
              route.name === "guardians" ? (role === "guardian" ? "People" : "Guardians") : item.label;
            const badge = route.name === "alerts" ? openAlerts : 0;
            return (
              <TabItem
                key={route.key}
                testID={`tab-${route.name}`}
                focused={focused}
                label={label}
                Icon={item.Icon}
                badge={badge}
                onPress={() => {
                  void selectionFeedback();
                  const event = emitter.emit({
                    type: "tabPress",
                    target: route.key,
                    canPreventDefault: true,
                  });
                  if (!focused && !event.defaultPrevented) {
                    navigateToTab(route.key);
                  }
                }}
              />
            );
          })}
        </View>
      </Glass>
    </View>
  );
}

export function useDockOffset() {
  const insets = useSafeAreaInsets();
  return 86 + Math.max(insets.bottom, 10);
}

export function openSettings() {
  router.push("/settings");
}

const styles = StyleSheet.create({
  host: {
    paddingHorizontal: 18,
    paddingTop: 4,
  },
  pill: {
    height: 64,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 4,
  },
  item: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 52,
  },
  itemInner: {
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
    width: "100%",
    paddingVertical: 6,
    borderRadius: 18,
  },
  activeHalo: {
    ...StyleSheet.absoluteFill,
    borderRadius: 18,
    opacity: 0.85,
  },
  badge: {
    position: "absolute",
    top: 4,
    right: "28%",
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
});
