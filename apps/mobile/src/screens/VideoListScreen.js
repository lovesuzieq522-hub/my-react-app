import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { fetchVideos } from "../api/videoApi";
import ScreenHeader from "../components/ScreenHeader";
import SwipeBackContainer from "../components/SwipeBackContainer";
import VideoCard from "../components/VideoCard";
import { colors } from "../theme/colors";

const PAGE_SIZE = 20;

export default function VideoListScreen({ onBack, onSelectVideo }) {
  const [videos, setVideos] = useState([]);
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const requestIdRef = useRef(0);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query.trim()), 300);
    return () => clearTimeout(timer);
  }, [query]);

  const hasMore = videos.length < total;

  const loadVideos = useCallback(
    async ({ nextPage = 1, append = false, silent = false } = {}) => {
      const requestId = ++requestIdRef.current;

      try {
        if (append) {
          setLoadingMore(true);
        } else if (!silent) {
          setLoading(true);
        }

        const data = await fetchVideos({
          q: debouncedQuery,
          page: nextPage,
          pageSize: PAGE_SIZE
        });

        if (requestId !== requestIdRef.current) return;

        setTotal(data.total);
        setPage(data.page);
        setVideos((prev) => (append ? [...prev, ...data.items] : data.items));
      } catch (error) {
        if (requestId !== requestIdRef.current) return;
        Alert.alert("加载失败", error.response?.data?.message || "请稍后再试");
      } finally {
        if (requestId !== requestIdRef.current) return;
        setLoading(false);
        setRefreshing(false);
        setLoadingMore(false);
      }
    },
    [debouncedQuery]
  );

  useEffect(() => {
    loadVideos({ nextPage: 1, append: false });
  }, [loadVideos]);

  const handleRefresh = () => {
    setRefreshing(true);
    loadVideos({ nextPage: 1, append: false, silent: true });
  };

  const handleLoadMore = () => {
    if (loading || loadingMore || refreshing || !hasMore) return;
    loadVideos({ nextPage: page + 1, append: true, silent: true });
  };

  const emptyText = useMemo(() => {
    if (debouncedQuery) return "没有找到匹配的视频";
    return "暂无视频,请将文件放入 server/media/videos 后重启服务";
  }, [debouncedQuery]);

  return (
    <SwipeBackContainer onBack={onBack}>
      <SafeAreaView style={styles.safeArea}>
      <View style={styles.container}>
        <ScreenHeader title="视频中心" subtitle="浏览与搜索本地视频库" onBack={onBack} />

        <View style={styles.searchBox}>
          <Ionicons name="search-outline" size={18} color={colors.mutedText} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="搜索标题、描述或标签"
            placeholderTextColor={colors.mutedText}
            style={styles.searchInput}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
          />
          {query ? (
            <Pressable onPress={() => setQuery("")} hitSlop={8}>
              <Ionicons name="close-circle" size={18} color={colors.mutedText} />
            </Pressable>
          ) : null}
        </View>

        {loading && videos.length === 0 ? (
          <View style={styles.loadingBox}>
            <ActivityIndicator size="large" color={colors.primary} />
          </View>
        ) : (
          <FlatList
            data={videos}
            keyExtractor={(item) => item.id}
            renderItem={({ item }) => (
              <VideoCard video={item} onPress={onSelectVideo} />
            )}
            contentContainerStyle={styles.listContent}
            ItemSeparatorComponent={() => <View style={styles.separator} />}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />
            }
            onEndReached={handleLoadMore}
            onEndReachedThreshold={0.3}
            ListEmptyComponent={
              <View style={styles.emptyBox}>
                <Ionicons name="videocam-off-outline" size={42} color={colors.mutedText} />
                <Text style={styles.emptyText}>{emptyText}</Text>
              </View>
            }
            ListFooterComponent={
              loadingMore ? (
                <View style={styles.footerBox}>
                  <ActivityIndicator color={colors.primary} />
                </View>
              ) : null
            }
          />
        )}
      </View>
    </SafeAreaView>
    </SwipeBackContainer>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background
  },
  container: {
    flex: 1,
    paddingHorizontal: 18
  },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 46,
    marginBottom: 12,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card
  },
  searchInput: {
    flex: 1,
    color: colors.text,
    fontSize: 15,
    paddingVertical: 10
  },
  loadingBox: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center"
  },
  listContent: {
    paddingBottom: 28,
    flexGrow: 1
  },
  separator: {
    height: 10
  },
  emptyBox: {
    alignItems: "center",
    justifyContent: "center",
    paddingTop: 80,
    gap: 12
  },
  emptyText: {
    textAlign: "center",
    color: colors.mutedText,
    fontSize: 14,
    lineHeight: 20,
    paddingHorizontal: 24
  },
  footerBox: {
    paddingVertical: 16
  }
});
