import { Platform } from "react-native";
import { clearAccessToken, getAccessToken, setAccessToken } from "./tokenStore";

const STORAGE_KEY = "rn_node_home_app_auth_session";

export function persistAuthSession({ accessToken, user }) {
  setAccessToken(accessToken);
  if (Platform.OS !== "web" || typeof localStorage === "undefined") {
    return;
  }
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      accessToken,
      user
    })
  );
}

export function loadAuthSession() {
  if (Platform.OS !== "web" || typeof localStorage === "undefined") {
    const token = getAccessToken();
    return token ? { accessToken: token, user: null } : null;
  }

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.accessToken) return null;
    setAccessToken(parsed.accessToken);
    return parsed;
  } catch {
    return null;
  }
}

export function clearAuthSession() {
  clearAccessToken();
  if (Platform.OS === "web" && typeof localStorage !== "undefined") {
    localStorage.removeItem(STORAGE_KEY);
  }
}
