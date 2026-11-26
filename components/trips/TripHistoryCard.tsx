import { Pressable, StyleSheet, View } from "react-native";

import { AppText } from "@/components/ui/AppText";
import { ChevronRight } from "@/components/ui/icons";
import { StatusPill } from "@/components/ui/ScoreRing";
import { useTheme } from "@/providers/ThemeProvider";
import type { SafetyStatus } from "@/types/domain";

type Props = {
  title: string;
  meta: string;
  status: SafetyStatus;
  onPress: () => void;
  testID?: string;
  index?: number;
};

export function TripHistoryCard({ title, meta, status, onPress, testID }: Props) {
  const { colors } = useTheme();

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.bgSoft }]}
    >
      <View style={styles.flex}>
        <AppText variant="strong" numberOfLines={1}>
          {title}
        </AppText>
        <AppText variant="caption" numberOfLines={2}>
          {meta}
        </AppText>
      </View>
      <StatusPill status={status} />
      <ChevronRight size={16} color={colors.inkFaint} strokeWidth={2} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 64,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  flex: {
    flex: 1,
    gap: 2,
  },
});
