import type { ComponentType } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { router } from "expo-router";

import { Page } from "@/components/layout/Page";
import { Monogram } from "@/components/people/Monogram";
import { AppText } from "@/components/ui/AppText";
import { Button } from "@/components/ui/Button";
import { Bell, ChevronRight, LogOut, Settings, Users, type IconProps } from "@/components/ui/icons";
import { useTheme } from "@/providers/ThemeProvider";
import { useSessionStore } from "@/stores/useSessionStore";
import { selectionFeedback } from "@/utils/haptics";

export function ProfileScreen() {
  const { colors } = useTheme();
  const session = useSessionStore((state) => state.session);
  const clearSession = useSessionStore((state) => state.clearSession);
  const name = session?.name || "Your account";
  const guardian = session?.role === "guardian";
  const role = guardian ? "Guardian" : "Passenger";

  return (
    <Page title="You" subtitle={role}>
      <View style={[styles.hero, { backgroundColor: colors.bgRaised }]}>
        <Monogram name={name} size={64} />
        <View style={styles.flex}>
          <AppText variant="title" style={{ fontSize: 24, lineHeight: 30 }} numberOfLines={2}>
            {name}
          </AppText>
          <AppText variant="body" style={{ color: colors.inkMuted }}>
            {session?.phone || "Signed in"}
          </AppText>
          <View style={[styles.role, { backgroundColor: colors.accentSoft }]}>
            <AppText variant="caption" style={{ color: colors.accent }}>
              {role}
            </AppText>
          </View>
        </View>
      </View>

      <View style={[styles.group, { backgroundColor: colors.bgRaised }]}>
        <Row
          label={guardian ? "People" : "Guardians"}
          detail={guardian ? "Passengers linked to this number" : "Who can watch your trips"}
          icon={Users}
          tint={colors.accent}
          well={colors.accentSoft}
          onPress={() => router.push("/guardians")}
        />
        <Row
          label="Notices"
          detail="Written when a trip is shared or SOS is raised"
          icon={Bell}
          tint={colors.amber}
          well={colors.amberSoft}
          onPress={() => router.push("/notices")}
        />
        <Row
          label="Settings"
          detail="Appearance, permissions, and this phone"
          icon={Settings}
          tint={colors.ink}
          well={colors.bgSoft}
          onPress={() => router.push("/settings")}
          last
        />
      </View>

      <View style={styles.actions}>
        <Button label="Sign out" tone="ghost" onPress={clearSession} />
        <View style={styles.signHint}>
          <LogOut size={14} color={colors.inkFaint} strokeWidth={1.8} />
          <AppText variant="caption">Signing out keeps ride history on the server.</AppText>
        </View>
      </View>
    </Page>
  );
}

function Row({
  label,
  detail,
  icon: Icon,
  tint,
  well,
  onPress,
  last,
}: {
  label: string;
  detail: string;
  icon: ComponentType<IconProps>;
  tint: string;
  well: string;
  onPress: () => void;
  last?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => {
        void selectionFeedback();
        onPress();
      }}
      style={[styles.row, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line }]}
    >
      <View style={[styles.well, { backgroundColor: well }]}>
        <Icon size={18} color={tint} strokeWidth={1.8} />
      </View>
      <View style={styles.flex}>
        <AppText variant="strong">{label}</AppText>
        <AppText variant="caption" style={{ color: colors.inkMuted }}>
          {detail}
        </AppText>
      </View>
      <ChevronRight size={16} color={colors.inkFaint} strokeWidth={2} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hero: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    marginBottom: 18,
    borderRadius: 24,
    padding: 16,
  },
  flex: { flex: 1, gap: 4 },
  role: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
    alignSelf: "flex-start",
  },
  group: { borderRadius: 22, overflow: "hidden" },
  row: {
    minHeight: 68,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  well: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  actions: { marginTop: 18, gap: 10 },
  signHint: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 4 },
});
