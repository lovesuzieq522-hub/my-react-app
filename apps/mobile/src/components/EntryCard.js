import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "../theme/colors";

export default function EntryCard({ entry, onPress }) {
  return (
    <Pressable
      style={({ pressed }) => [
        styles.card,
        pressed && styles.cardPressed
      ]}
      onPress={() => onPress(entry)}
    >
      <View style={[styles.iconBox, { backgroundColor: `${entry.color}18` }]}>
        <Ionicons name={entry.icon} size={26} color={entry.color} />
      </View>

      <View style={styles.textBox}>
        <Text style={styles.title}>{entry.title}</Text>
        <Text style={styles.description}>{entry.description}</Text>
      </View>

      <Ionicons name="chevron-forward" size={20} color={colors.mutedText} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    minHeight: 92,
    borderRadius: 8,
    padding: 16,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    flexDirection: "row",
    alignItems: "center",
    gap: 12
  },
  cardPressed: {
    opacity: 0.78
  },
  iconBox: {
    width: 46,
    height: 46,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center"
  },
  textBox: {
    flex: 1,
    gap: 4
  },
  title: {
    fontSize: 16,
    fontWeight: "700",
    color: colors.text
  },
  description: {
    fontSize: 13,
    lineHeight: 18,
    color: colors.mutedText
  }
});

