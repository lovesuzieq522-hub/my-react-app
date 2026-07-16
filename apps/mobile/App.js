import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import AuthScreen from "./src/components/AuthScreen";
import HomeScreen from "./src/screens/HomeScreen";
import { fetchCurrentUser, refreshSession } from "./src/api/authApi";
import { loadAuthSession, persistAuthSession } from "./src/api/authSession";
import { getAccessToken } from "./src/api/tokenStore";
import { colors } from "./src/theme/colors";

export default function App() {
  const [booting, setBooting] = useState(true);
  const [user, setUser] = useState(null);

  useEffect(() => {
    async function boot() {
      try {
        const refreshedUser = await refreshSession();
        setUser(refreshedUser);
        return;
      } catch {
        const stored = loadAuthSession();
        if (!stored?.accessToken) return;

        try {
          const currentUser = await fetchCurrentUser();
          setUser(currentUser);
          persistAuthSession({ accessToken: getAccessToken(), user: currentUser });
        } catch {
          if (stored.user) {
            setUser(stored.user);
          }
        }
      } finally {
        setBooting(false);
      }
    }

    boot();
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

