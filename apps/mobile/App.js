import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import AuthScreen from "./src/components/AuthScreen";
import HomeScreen from "./src/screens/HomeScreen";
import { refreshSession } from "./src/api/authApi";
import { colors } from "./src/theme/colors";

export default function App() {
  const [booting, setBooting] = useState(true);
  const [user, setUser] = useState(null);

  useEffect(() => {
    // App 打开时尝试用 HttpOnly Cookie 中的 Refresh Token 静默换新 Access Token。
    refreshSession()
      .then(setUser)
      .catch(() => setUser(null))
      .finally(() => setBooting(false));
  }, []);

  if (booting) {
    return (
      <SafeAreaProvider>
        <View style={styles.boot}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
        <StatusBar style="dark" />
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider>
      {user ? (
        <HomeScreen user={user} onLoggedOut={() => setUser(null)} />
      ) : (
        <AuthScreen onAuthenticated={setUser} />
      )}
      <StatusBar style="dark" />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  boot: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.background
  }
});

