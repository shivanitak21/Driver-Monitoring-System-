import { Pressable, ScrollView, StyleSheet, View } from "react-native";

import { DoodleAvatar } from "@/components/people/DoodleAvatar";
import { AppText } from "@/components/ui/AppText";
import { useTheme } from "@/providers/ThemeProvider";
import type { FamilyPerson } from "@/features/home/people";
import { selectionFeedback } from "@/utils/haptics";

export function PassengerStrip({
  people,
  selectedId,
  onSelect,
}: {
  people: FamilyPerson[];
  selectedId: string | null;
  onSelect: (person: FamilyPerson) => void;
}) {
  const { colors } = useTheme();
  if (people.length === 0) return null;

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.row}
    >
      {people.map((person) => {
        const selected = person.id === selectedId;
        return (
          <Pressable
            key={person.id}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            accessibilityLabel={person.name}
            onPress={() => {
              void selectionFeedback();
              onSelect(person);
            }}
            style={styles.item}
          >
            <View style={[styles.ring, { borderColor: selected ? colors.lime : "transparent" }]}>
              <DoodleAvatar name={person.name} size={72} />
            </View>
            <AppText
              variant="caption"
              numberOfLines={1}
              style={{ color: selected ? colors.ink : colors.inkMuted, maxWidth: 84, textAlign: "center" }}
            >
              {person.name.split(" ")[0]}
            </AppText>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: {
    gap: 14,
    paddingVertical: 6,
    paddingRight: 8,
  },
  item: {
    alignItems: "center",
    gap: 6,
    width: 84,
  },
  ring: {
    width: 78,
    height: 78,
    borderRadius: 39,
    borderWidth: 2.5,
    alignItems: "center",
    justifyContent: "center",
  },
});
