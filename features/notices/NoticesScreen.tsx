import { StyleSheet, View } from "react-native";

import { Page } from "@/components/layout/Page";
import { ApiStatusBanner } from "@/components/system/ApiStatusBanner";
import { AppText } from "@/components/ui/AppText";
import { ScreenState } from "@/components/ui/ScreenState";
import { timeAgo } from "@/constants/format";
import { useLiveApiRefresh } from "@/hooks/useLiveApiRefresh";
import { useTheme } from "@/providers/ThemeProvider";
import { useRideStore } from "@/stores/useRideStore";

export function NoticesScreen() {
  useLiveApiRefresh("notices");
  const { colors } = useTheme();
  const notices = useRideStore((state) => state.notices);
  const refreshing = useRideStore((state) => state.refreshing);
  const refreshNotices = useRideStore((state) => state.refreshNotices);

  return (
    <Page
      title="Notices"
      subtitle="Share and SOS write these for the open ride."
      back
      refreshing={refreshing}
      onRefresh={() => void refreshNotices().catch(() => undefined)}
    >
      <ApiStatusBanner onRetry={() => void refreshNotices().catch(() => undefined)} />
      {notices.length === 0 ? (
        <ScreenState kind="empty" title="No notices yet" body="When you share a ride or raise SOS, the note shows up here." />
      ) : (
        <View style={[styles.list, { backgroundColor: colors.bgRaised }]}>
          {notices.map((notice, index) => (
            <View
              key={notice.id}
              style={[
                styles.row,
                index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
              ]}
            >
              <AppText variant="strong">{notice.title}</AppText>
              <AppText variant="body" style={{ color: colors.inkMuted }}>
                {notice.body}
              </AppText>
              <AppText variant="caption" style={{ color: colors.inkFaint }}>
                {timeAgo(notice.at)}
                {notice.guardianNames.length > 0 ? ` · ${notice.guardianNames.join(", ")}` : ""}
              </AppText>
            </View>
          ))}
        </View>
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  list: { borderRadius: 22, overflow: "hidden" },
  row: { paddingHorizontal: 16, paddingVertical: 14, gap: 4 },
});
