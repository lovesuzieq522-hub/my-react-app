import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import EntryCard from "../components/EntryCard";
import ModuleForm from "../components/ModuleForm";
import PrimaryButton from "../components/PrimaryButton";
import SwipeBackContainer from "../components/SwipeBackContainer";
import { fetchHomeEntries } from "../api/homeApi";
import { logout } from "../api/authApi";
import MagnetPlayer from "../components/MagnetPlayer";
import VideoListScreen from "./VideoListScreen";
import VideoPlayerScreen from "./VideoPlayerScreen";
import { colors } from "../theme/colors";

export default function HomeScreen({ user, onLoggedOut }) {
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModuleForm, setShowModuleForm] = useState(false);
  const [route, setRoute] = useState({ name: "home" });

  const loadEntries = useCallback(async () => {
    try {
      setLoading(true);
      const data = await fetchHomeEntries();
      setEntries(data);
    } catch (error) {
      Alert.alert("加载失败", error.response?.data?.message || "请稍后再试");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadEntries();
  }, [loadEntries]);

  const handleEntryPress = (entry) => {
    if (entry.type === "action" && entry.id === "upload") {
      setShowModuleForm(true);
      return;
    }

    if (entry.id === "videos") {
      handleOpenVideos();
      return;
    }

    if (entry.id === "magnet") {
      handleOpenMagnet();
      return;
    }


    Alert.alert(entry.title, "这个入口已经准备好,后续可以接具体页面。");
  };

  const handleLogout = () => {
    debugger;
    Alert.alert("退出登录", "确定要退出当前账号吗?", [
      { text: "取消", style: "cancel" },
      {
        text: "退出",
        style: "destructive",
        onPress: async () => {
          try {
            await logout();
          } finally {
            onLoggedOut();
          }
        },
      },
    ]);
  };

  const handleModuleCreated = async () => {
    setShowModuleForm(false);
    await loadEntries();
  };

  const handleBackHome = useCallback(() => {
    setRoute({ name: "home" });
  }, []);

  const handleOpenVideos = useCallback(() => {
    setRoute({ name: "videos" });
  }, []);

  const handleOpenMagnet = useCallback(() => {
    setRoute({ name: "magnet" });
  }, []);


  const handleSelectVideo = useCallback((video) => {
    setRoute({ name: "video", id: video.id });
  }, []);

  const handleBackToVideos = useCallback(() => {
    setRoute({ name: "videos" });
  }, []);

  const displayName = user.username || user.identifier;

  if (route.name === "videos") {
    return (
      <VideoListScreen
        onBack={handleBackHome}
        onSelectVideo={handleSelectVideo}
      />
    );
  }

  if (route.name === "video") {
    return (
      <VideoPlayerScreen
        key={route.id}
        videoId={route.id}
        onBack={handleBackToVideos}
      />
    );
  }

  if (route.name === "magnet") {
    return <MagnetPlayer onBack={handleBackHome} />;
  }


  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.container}>
        <View style={styles.header}>
          <View style={styles.headerText}>
            <Text style={styles.title}>你好,{displayName}</Text>
            <Text style={styles.subtitle}>{user.identifier}</Text>
          </View>
          <PrimaryButton title="退出" variant="ghost" onPress={handleLogout} />
        </View>

        {showModuleForm ? (
          <SwipeBackContainer onBack={() => setShowModuleForm(false)}>
            <ModuleForm
              onCancel={() => setShowModuleForm(false)}
              onCreated={handleModuleCreated}
            />
          </SwipeBackContainer>
        ) : loading ? (
          <View style={styles.loadingBox}>
            <ActivityIndicator size="large" color={colors.primary} />
          </View>
        ) : (
          <FlatList
            data={entries}
            keyExtractor={(item) => item.id}
            renderItem={({ item }) => (
              <EntryCard entry={item} onPress={handleEntryPress} />
            )}
            contentContainerStyle={styles.listContent}
            ItemSeparatorComponent={() => <View style={styles.separator} />}
            showsVerticalScrollIndicator={false}
          />
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  container: {
    flex: 1,
    paddingHorizontal: 18,
  },
  header: {
    minHeight: 82,
    paddingTop: 18,
    paddingBottom: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  headerText: {
    flex: 1,
  },
  title: {
    fontSize: 24,
    fontWeight: "800",
    color: colors.text,
  },
  subtitle: {
    marginTop: 6,
    fontSize: 13,
    color: colors.mutedText,
  },
  loadingBox: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  listContent: {
    paddingBottom: 28,
  },
  separator: {
    height: 12,
  },
});
