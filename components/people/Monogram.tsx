import { View } from "react-native";

import { AppText } from "@/components/ui/AppText";
import { useTheme } from "@/providers/ThemeProvider";

export function monogramLetters(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "·";
  return parts
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

/** One ink disc for every person. Colour is not used to tell people apart. */
export function Monogram({ name, size = 44 }: { name: string; size?: number }) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.ink,
      }}
    >
      <AppText
        variant="strong"
        style={{ color: colors.bg, fontSize: Math.max(13, Math.round(size * 0.34)) }}
      >
        {monogramLetters(name)}
      </AppText>
    </View>
  );
}
