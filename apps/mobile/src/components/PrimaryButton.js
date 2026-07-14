import { Pressable, StyleSheet, Text } from "react-native";
import { colors } from "../theme/colors";

export default function PrimaryButton({ title, onPress, disabled, variant = "primary" }) {
  return (
    <Pressable
      style={({ pressed }) => [
        styles.button,
        variant === "ghost" && styles.ghostButton,
        disabled && styles.disabledButton,
        pressed && !disabled && styles.pressedButton
      ]}
      disabled={disabled}
      onPress={onPress}
    >
      <Text style={[styles.text, variant === "ghost" && styles.ghostText]}>{title}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 46,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primary,
    paddingHorizontal: 16
  },
  ghostButton: {
    backgroundColor: "transparent",
    borderWidth: 1,
    borderColor: colors.border
  },
  disabledButton: {
    opacity: 0.55
  },
  pressedButton: {
    opacity: 0.78
  },
  text: {
    color: "#ffffff",
    fontSize: 15,
    fontWeight: "700"
  },
  ghostText: {
    color: colors.text
  }
});

