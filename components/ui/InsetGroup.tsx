import { Children, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";

import { AppText } from "@/components/ui/AppText";
import { useTheme } from "@/providers/ThemeProvider";

type Props = {
  children: ReactNode;
  header?: string;
  footer?: string;
};

/** iOS Settings-style inset group: one raised surface, hairline between rows. */
export function InsetGroup({ children, header, footer }: Props) {
  const { colors } = useTheme();
  const rows = Children.toArray(children).filter(Boolean);

  return (
    <View style={styles.block}>
      {header ? (
        <AppText variant="caption" style={[styles.header, { color: colors.inkFaint }]}>
          {header}
        </AppText>
      ) : null}
      <View style={[styles.group, { backgroundColor: colors.bgRaised }]}>
        {rows.map((row, index) => (
          <View key={index}>
            {index > 0 ? (
              <View style={[styles.rule, { backgroundColor: colors.line }]} />
            ) : null}
            {row}
          </View>
        ))}
      </View>
      {footer ? (
        <AppText variant="caption" style={[styles.footer, { color: colors.inkFaint }]}>
          {footer}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  block: {
    marginBottom: 22,
  },
  header: {
    marginLeft: 16,
    marginBottom: 8,
    textTransform: "uppercase",
    letterSpacing: 0.2,
    fontSize: 12,
  },
  group: {
    borderRadius: 14,
    overflow: "hidden",
  },
  rule: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 16,
  },
  footer: {
    marginTop: 8,
    marginHorizontal: 16,
  },
});
