import { useMemo, type ReactNode } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { ChevronLeft } from "@/components/ui/icons";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useDockOffset } from "@/components/layout/DockTabBar";
import { AppText } from "@/components/ui/AppText";
import { ScreenGradient } from "@/components/ui/ScreenGradient";
import { useReduceMotion } from "@/hooks/useReduceMotion";
import { useTheme } from "@/providers/ThemeProvider";

type Props = {
  title: string;
  subtitle?: string;
  children: ReactNode;
  back?: boolean;
  action?: ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
  /** Turn off while a map inside the page is being pinched. */
  scrollEnabled?: boolean;
};

export function Page({
  title,
  subtitle,
  children,
  back = false,
  action,
  refreshing = false,
  onRefresh,
  scrollEnabled = true,
}: Props) {
  const insets = useSafeAreaInsets();
  const dock = useDockOffset();
  const { colors } = useTheme();
  const reduceMotion = useReduceMotion();
  const styles = useMemo(
    () =>
      StyleSheet.create({
        fill: {
          flex: 1,
        },
        header: {
          paddingHorizontal: 16,
          paddingBottom: back ? 8 : 18,
          minHeight: back ? 44 : undefined,
          flexDirection: "row",
          alignItems: back ? "center" : "flex-end",
          justifyContent: "space-between",
          gap: 12,
        },
        headerText: {
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
          flex: 1,
        },
        flex: {
          flex: 1,
          gap: 3,
        },
        backHit: {
          width: 44,
          height: 44,
          borderRadius: 22,
          alignItems: "center",
          justifyContent: "center",
        },
      }),
    [back],
  );

  return (
    <ScreenGradient style={[styles.fill, { paddingTop: insets.top + 6 }]}>
      <View style={styles.header}>
        <View style={styles.headerText}>
          {back ? (
            <Pressable
              accessibilityLabel="Go back"
              onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))}
              style={styles.backHit}
              hitSlop={8}
            >
              <ChevronLeft size={22} color={colors.ink} strokeWidth={2} />
            </Pressable>
          ) : null}
          <View style={styles.flex}>
            <AppText variant={back ? "strong" : "display"} numberOfLines={1}>
              {title}
            </AppText>
            {subtitle ? (
              <AppText variant="caption" numberOfLines={2}>
                {subtitle}
              </AppText>
            ) : null}
          </View>
        </View>
        {action}
      </View>
      <Animated.View
        entering={reduceMotion ? undefined : FadeInDown.duration(360).springify().damping(18)}
        style={{ flex: 1 }}
      >
        <ScrollView
          scrollEnabled={scrollEnabled}
          nestedScrollEnabled
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={{
            paddingBottom: back ? insets.bottom + 32 : dock + 18,
            paddingHorizontal: 16,
          }}
          showsVerticalScrollIndicator={false}
          refreshControl={
            onRefresh ? (
              <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.inkMuted} />
            ) : undefined
          }
        >
          {children}
        </ScrollView>
      </Animated.View>
    </ScreenGradient>
  );
}
