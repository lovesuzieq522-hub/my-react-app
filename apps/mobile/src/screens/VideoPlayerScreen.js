import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useEvent, useEventListener } from "expo";
import * as ScreenOrientation from "expo-screen-orientation";
import { useVideoPlayer, VideoView } from "expo-video";
import { Ionicons } from "@expo/vector-icons";
import { fetchVideoDetail } from "../api/videoApi";
import ScreenHeader from "../components/ScreenHeader";
import SwipeBackContainer from "../components/SwipeBackContainer";
import VideoPlayerControls, { PLAYBACK_RATES } from "../components/VideoPlayerControls";
import { colors } from "../theme/colors";
import { resolveMediaUrl } from "../utils/mediaUrl";
import { buildPlaybackPlan, safePlayerCall } from "../utils/safeVideoPlayer";

export default function VideoPlayerScreen({ videoId, onBack }) {
  const fallbackTriedRef = useRef(false);
  const isScrubbingRef = useRef(false);
  const wasPlayingRef = useRef(false);
  const [video, setVideo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackError, setPlaybackError] = useState("");
  const [isFullscreen, setIsFullscreen] = useState(false);

  const player = useVideoPlayer(null, (instance) => {
    instance.timeUpdateEventInterval = 0.25;
  });

  const { isPlaying } = useEvent(player, "playingChange", { isPlaying: player.playing });
  const { status } = useEvent(player, "statusChange", { status: player.status });

  useEventListener(player, "timeUpdate", ({ currentTime: time }) => {
    if (isScrubbingRef.current) return;
    setCurrentTime(time);
    safePlayerCall(player, (instance) => {
      if (instance.duration > 0) {
        setDuration(instance.duration);
      }
    });
  });

  useEventListener(player, "playToEnd", () => {
    const total = duration || video?.durationSec || 0;
    if (total > 0) {
      setCurrentTime(total);
      setDuration(total);
    }
  });

  const exitFullscreen = useCallback(async () => {
    setIsFullscreen(false);
    try {
      await ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP);
    } catch {
      // ignore orientation lock errors in Expo Go
    }
  }, []);

  const enterFullscreen = useCallback(async () => {
    try {
      await ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE);
    } catch {
      // ignore orientation lock errors in Expo Go
    }
    setIsFullscreen(true);
  }, []);

  useEffect(() => {
    return () => {
      ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => undefined);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function startPlayback(source) {
      await player.replaceAsync(source);
      safePlayerCall(player, (instance) => instance.play());
    }

    async function loadWithPlan(detail) {
      const plan = buildPlaybackPlan(detail, resolveMediaUrl);
      if (!plan) {
        throw new Error("没有可播放的视频地址");
      }

      try {
        await startPlayback(plan.primary);
      } catch (primaryError) {
        if (!plan.secondary) throw primaryError;
        console.warn("[video] primary source failed, trying secondary", primaryError);
        await startPlayback(plan.secondary);
      }
    }

    async function loadVideo() {
      try {
        setLoading(true);
        setPlaybackError("");
        fallbackTriedRef.current = false;
        const detail = await fetchVideoDetail(videoId);
        if (cancelled) return;

        setVideo(detail);
        await loadWithPlan(detail);
      } catch (error) {
        if (cancelled) return;
        const message = error.response?.data?.message || error.message || "无法获取视频详情";
        setPlaybackError(message);
        Alert.alert("加载失败", message, [{ text: "返回", onPress: onBack }]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadVideo();

    return () => {
      cancelled = true;
    };
  }, [videoId, player, onBack]);

  useEffect(() => {
    safePlayerCall(player, (instance) => {
      instance.playbackRate = playbackRate;
    });
  }, [playbackRate, player]);

  useEffect(() => {
    if (status !== "error" || !video || fallbackTriedRef.current) return;

    const plan = buildPlaybackPlan(video, resolveMediaUrl);
    if (!plan?.secondary) return;

    fallbackTriedRef.current = true;

    (async () => {
      try {
        await player.replaceAsync(plan.secondary);
        safePlayerCall(player, (instance) => instance.play());
        setPlaybackError("");
      } catch (error) {
        console.warn("[video] runtime fallback failed", error);
      }
    })();
  }, [status, video, player]);

  const totalDuration = duration || video?.durationSec || 0;

  const handleReplay = () => {
    safePlayerCall(player, (instance) => {
      if (typeof instance.replay === "function") {
        instance.replay();
        return;
      }
      instance.currentTime = 0;
      instance.play();
    });
  };

  const togglePlay = () => {
    const ended = totalDuration > 0 && currentTime >= totalDuration - 0.35;
    if (ended) {
      handleReplay();
      return;
    }

    safePlayerCall(player, (instance) => {
      if (instance.playing) {
        instance.pause();
      } else {
        instance.play();
      }
    });
  };

  const seekBySeconds = (offset) => {
    if (!totalDuration) return;
    safePlayerCall(player, (instance) => {
      instance.currentTime = Math.min(totalDuration, Math.max(0, currentTime + offset));
    });
  };

  const seekToRatio = (ratio) => {
    if (!totalDuration) return;
    const nextTime = Math.min(totalDuration, Math.max(0, ratio * totalDuration));
    setCurrentTime(nextTime);
    safePlayerCall(player, (instance) => {
      instance.currentTime = nextTime;
    });
  };

  const handleScrubStart = useCallback(() => {
    isScrubbingRef.current = true;
    safePlayerCall(player, (instance) => {
      wasPlayingRef.current = instance.playing;
      if (instance.playing) {
        instance.pause();
      }
    });
  }, [player]);

  const handleScrubEnd = useCallback(
    (ratio) => {
      isScrubbingRef.current = false;
      if (!totalDuration) return;
      const nextTime = Math.min(totalDuration, Math.max(0, ratio * totalDuration));
      setCurrentTime(nextTime);
      safePlayerCall(player, (instance) => {
        instance.currentTime = nextTime;
      });
      if (wasPlayingRef.current) {
        safePlayerCall(player, (instance) => instance.play());
      }
    },
    [player, totalDuration]
  );

  const cyclePlaybackRate = () => {
    const currentIndex = PLAYBACK_RATES.indexOf(playbackRate);
    const nextIndex = currentIndex >= 0 ? (currentIndex + 1) % PLAYBACK_RATES.length : 2;
    setPlaybackRate(PLAYBACK_RATES[nextIndex]);
  };

  const handleBack = () => {
    if (isFullscreen) {
      exitFullscreen();
      return;
    }
    onBack();
  };

  const isBuffering = status === "loading";

  const controlProps = {
    currentTime,
    duration: totalDuration,
    isPlaying,
    playbackRate,
    onTogglePlay: togglePlay,
    onReplay: handleReplay,
    onSeekBySeconds: seekBySeconds,
    onScrubStart: handleScrubStart,
    onScrubEnd: handleScrubEnd,
    onCyclePlaybackRate: cyclePlaybackRate
  };

  const renderVideoSurface = (surfaceStyle) => (
    <>
      <VideoView
        player={player}
        style={surfaceStyle}
        contentFit="contain"
        nativeControls={false}
        allowsFullscreen={false}
      />
      {isBuffering ? (
        <View style={styles.bufferOverlay}>
          <ActivityIndicator size="large" color="#ffffff" />
        </View>
      ) : null}
    </>
  );

  return (
    <SwipeBackContainer onBack={handleBack} enabled={!isFullscreen}>
      <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <ScreenHeader title={video?.title || "视频播放"} onBack={handleBack} />

        {loading ? (
          <View style={styles.loadingBox}>
            <ActivityIndicator size="large" color={colors.primary} />
          </View>
        ) : playbackError ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{playbackError}</Text>
          </View>
        ) : !video?.hlsUrl && !video?.fallbackUrl ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>该视频尚未完成转码,请重启 server 后重试</Text>
          </View>
        ) : (
          <>
            {!isFullscreen ? (
              <View style={styles.playerBox}>{renderVideoSurface(styles.video)}</View>
            ) : (
              <View style={styles.playerPlaceholder} />
            )}

            {!isFullscreen ? (
              <VideoPlayerControls
                {...controlProps}
                onEnterFullscreen={enterFullscreen}
              />
            ) : null}

            <View style={styles.detailBox}>
              <Text style={styles.detailTitle}>{video.title}</Text>
              {video.description ? (
                <Text style={styles.detailDescription}>{video.description}</Text>
              ) : null}
              <View style={styles.metaRow}>
                <Text style={styles.metaText}>{video.viewCount || 0} 次播放</Text>
                {video.durationSec > 0 ? (
                  <Text style={styles.metaText}>时长 {Math.round(video.durationSec)} 秒</Text>
                ) : null}
              </View>
            </View>
          </>
        )}
      </ScrollView>

      <Modal
        visible={isFullscreen}
        animationType="fade"
        supportedOrientations={["landscape", "landscape-left", "landscape-right"]}
        onRequestClose={exitFullscreen}
      >
        <View style={styles.fullscreenRoot}>
          <StatusBar hidden />
          <View style={styles.fullscreenVideoBox}>{renderVideoSurface(styles.fullscreenVideo)}</View>

          <Pressable style={styles.fullscreenCloseButton} onPress={exitFullscreen}>
            <Ionicons name="close" size={28} color="#ffffff" />
          </Pressable>

          <SafeAreaView style={styles.fullscreenControls} edges={["bottom", "left", "right"]}>
            <VideoPlayerControls
              {...controlProps}
              variant="dark"
              onExitFullscreen={exitFullscreen}
            />
          </SafeAreaView>
        </View>
      </Modal>
    </SafeAreaView>
    </SwipeBackContainer>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background
  },
  scrollContent: {
    paddingHorizontal: 18,
    paddingBottom: 28
  },
  loadingBox: {
    minHeight: 220,
    alignItems: "center",
    justifyContent: "center"
  },
  errorBox: {
    minHeight: 180,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24
  },
  errorText: {
    textAlign: "center",
    color: colors.mutedText,
    fontSize: 14,
    lineHeight: 20
  },
  playerBox: {
    borderRadius: 8,
    overflow: "hidden",
    backgroundColor: "#000",
    aspectRatio: 16 / 9,
    position: "relative"
  },
  playerPlaceholder: {
    aspectRatio: 16 / 9,
    borderRadius: 8,
    backgroundColor: "#000"
  },
  video: {
    width: "100%",
    height: "100%"
  },
  bufferOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.25)"
  },
  detailBox: {
    marginTop: 18,
    gap: 8
  },
  detailTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: colors.text
  },
  detailDescription: {
    fontSize: 14,
    lineHeight: 21,
    color: colors.mutedText
  },
  metaRow: {
    flexDirection: "row",
    gap: 12
  },
  metaText: {
    fontSize: 12,
    color: colors.mutedText
  },
  fullscreenRoot: {
    flex: 1,
    backgroundColor: "#000"
  },
  fullscreenVideoBox: {
    flex: 1,
    position: "relative"
  },
  fullscreenVideo: {
    width: "100%",
    height: "100%"
  },
  fullscreenCloseButton: {
    position: "absolute",
    top: 16,
    right: 16,
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.45)"
  },
  fullscreenControls: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 20,
    paddingBottom: 12,
    backgroundColor: "rgba(0,0,0,0.55)"
  }
});
