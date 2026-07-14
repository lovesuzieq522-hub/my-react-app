import { Platform } from "react-native";

// Web 可以访问 localhost；Expo Go 真机需要在 .env 中配置电脑局域网 IP。
export const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_BASE_URL ||
  (Platform.OS === "web" ? "http://localhost:3000" : "http://127.0.0.1:3000");

