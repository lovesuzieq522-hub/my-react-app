import { useState } from "react";
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import PrimaryButton from "./PrimaryButton";
import { createHomeModule } from "../api/homeApi";
import { iconOptions } from "../data/iconOptions";
import { colors } from "../theme/colors";

export default function ModuleForm({ onCancel, onCreated }) {
  const [projectName, setProjectName] = useState("");
  const [selectedIcon, setSelectedIcon] = useState(iconOptions[0]);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    try {
      setSubmitting(true);
      await createHomeModule({
        projectName,
        icon: selectedIcon.name,
        color: selectedIcon.color
      });
      onCreated();
    } catch (error) {
      Alert.alert("新增失败", error.response?.data?.message || "请稍后再试");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>上传模块</Text>
        <Pressable style={styles.closeButton} onPress={onCancel}>
          <Ionicons name="close" size={22} color={colors.text} />
        </Pressable>
      </View>

      <TextInput
        value={projectName}
        onChangeText={setProjectName}
        placeholder="项目名称"
        style={styles.input}
      />

      <View style={styles.iconGrid}>
        {iconOptions.map((option) => {
          const selected = selectedIcon.name === option.name;

          return (
            <Pressable
              key={option.name}
              style={[styles.iconOption, selected && styles.iconOptionSelected]}
              onPress={() => setSelectedIcon(option)}
            >
              <Ionicons name={option.name} size={24} color={option.color} />
              <Text style={styles.iconLabel}>{option.label}</Text>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.actions}>
        <PrimaryButton title="取消" variant="ghost" onPress={onCancel} />
        <PrimaryButton
          title={submitting ? "保存中..." : "保存模块"}
          disabled={submitting}
          onPress={handleSubmit}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 16
  },
  header: {
    minHeight: 40,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between"
  },
  title: {
    color: colors.text,
    fontSize: 22,
    fontWeight: "800"
  },
  closeButton: {
    width: 40,
    height: 40,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.border
  },
  input: {
    minHeight: 48,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    paddingHorizontal: 14,
    color: colors.text,
    fontSize: 15
  },
  iconGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10
  },
  iconOption: {
    width: "23%",
    minWidth: 72,
    aspectRatio: 1,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card
  },
  iconOptionSelected: {
    borderColor: colors.primary,
    backgroundColor: "#eff6ff"
  },
  iconLabel: {
    color: colors.mutedText,
    fontSize: 12
  },
  actions: {
    flexDirection: "row",
    gap: 10
  }
});

