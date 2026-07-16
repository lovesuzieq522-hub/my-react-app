import { createElement, useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import Hls from "hls.js";
import { fetchVideoDetail } from "../api/videoApi";
import ScreenHeader from "../components/ScreenHeader";
import VideoPlayerControls, { PLAYBACK_RATES } from "../components/VideoPlayerControls";
import { colors } from "../theme/colors";
import { resolveMediaUrl } from "../utils/mediaUrl";
import { buildPlaybackPlan } from "../utils/safeVideoPlayer";

export default function VideoPlayerScreen({ videoId, onBack }) {
  const videoRef = useRef(null);
  const hlsRef = useRef(null);
  const isScrubbingRef = useRef(false);
  const wasPlayingRef = useRef(false);
  const [video, setVideo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackError, setPlaybackError] = useState("");
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let timeTimer = null;

    function bindVideoEvents(element) {
      const syncDuration = () => {
        if (Number.isFinite(element.duration) && element.duration > 0) {
          setDuration(element.duration);
        }
      };

      element.onloadedmetadata = syncDuration;
      element.ondurationchange = syncDuration;
      element.ontimeupdate = () => {
        if (isScrubbingRef.current) return;
        setCurrentTime(element.currentTime || 0);
      };
      element.onplay = () => setIsPlaying(true);
      element.onpause = () => setIsPlaying(false);
      element.onended = () => {
        setIsPlaying(false);
        if (Number.isFinite(element.duration)) {
          setCurrentTime(element.duration);
        }
      };
    }

    function destroyHls() {
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    }

    async function attachSource(detail) {
      const element = videoRef.current;
      if (!element) return;

      destroyHls();

      const plan = buildPlaybackPlan(detail, resolveMediaUrl);
      if (!plan) {
        throw new Error("没有可播放的视频地址");
      }

      const tryPlay = async (source) => {
        const url = source.uri;

        if (source.contentType === "hls" && Hls.isSupported()) {
          const hls = new Hls({ enableWorker: true });
          hlsRef.current = hls;
          hls.loadSource(url);
          hls.attachMedia(element);
          await new Promise((resolve, reject) => {
            hls.on(Hls.Events.MANIFEST_PARSED, resolve);
            hls.on(Hls.Events.ERROR, (_, data) => {
              if (data.fatal) reject(new Error(data.type));
            });
          });
          await element.play();
          return;
        }

        if (
          source.contentType === "hls" &&
          element.canPlayType("application/vnd.apple.mpegurl")
        ) {
          element.src = url;
          element.load();
          await element.play();
          return;
        }

        element.src = url;
        element.load();
        await element.play();
      };

      try {
        await tryPlay(plan.primary);
      } catch (primaryError) {
        if (!plan.secondary) throw primaryError;
        console.warn("[video] web primary failed, trying secondary", primaryError);
        destroyHls();
        await tryPlay(plan.secondary);
      }
    }

    async function loadVideo() {
      try {
        setLoading(true);
        setPlaybackError("");
        const detail = await fetchVideoDetail(videoId);
        if (cancelled) return;

        setVideo(detail);
        bindVideoEvents(videoRef.current);
        await attachSource(detail);
      } catch (error) {
        if (cancelled) return;
        const message = error.response?.data?.message || error.message || "无法播放视频";
        setPlaybackError(message);
        Alert.alert("加载失败", message, [{ text: "返回", onPress: onBack }]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadVideo();

    timeTimer = setInterval(() => {
      const element = videoRef.current;
      if (!element || isScrubbingRef.current) return;
      setCurrentTime(element.currentTime || 0);
      if (Number.isFinite(element.duration) && element.duration > 0) {
        setDuration(element.duration);
      }
      setIsPlaying(!element.paused && !element.ended);
    }, 500);

    return () => {
      cancelled = true;
      clearInterval(timeTimer);
      destroyHls();
      if (videoRef.current) {
        videoRef.current.pause();
        videoRef.current.removeAttribute("src");
        videoRef.current.load();
      }
    };
  }, [videoId, onBack]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate]);

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === "Escape" && isFullscreen) {
        setIsFullscreen(false);
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [isFullscreen]);

  const totalDuration = duration || video?.durationSec || 0;

  const handleReplay = () => {
    const element = videoRef.current;
    if (!element) return;
    element.currentTime = 0;
    element.play().catch(() => undefined);
  };

  const togglePlay = () => {
    const element = videoRef.current;
    if (!element) return;

    const ended = totalDuration > 0 && currentTime >= totalDuration - 0.35;
    if (ended) {
      handleReplay();
      return;
    }

    if (element.paused) {
      element.play().catch(() => undefined);
    } else {
      element.pause();
    }
  };

  const seekBySeconds = (offset) => {
    const element = videoRef.current;
    if (!element || !totalDuration) return;
    element.currentTime = Math.min(totalDuration, Math.max(0, element.currentTime + offset));
  };

  const seekToRatio = (ratio) => {
    const element = videoRef.current;
    if (!element || !totalDuration) return;
    const nextTime = Math.min(totalDuration, Math.max(0, ratio * totalDuration));
    element.currentTime = nextTime;
    setCurrentTime(nextTime);
  };

  const handleScrubStart = useCallback(() => {
    const element = videoRef.current;
    if (!element) return;
    isScrubbingRef.current = true;
    wasPlayingRef.current = !element.paused && !element.ended;
    if (wasPlayingRef.current) {
      element.pause();
    }
  }, []);

  const handleScrubEnd = useCallback(
    (ratio) => {
      isScrubbingRef.current = false;
      seekToRatio(ratio);
      const element = videoRef.current;
      if (element && wasPlayingRef.current) {
        element.play().catch(() => undefined);
      }
    },
    [totalDuration]
  );

  const cyclePlaybackRate = () => {
    const currentIndex = PLAYBACK_RATES.indexOf(playbackRate);
    const nextIndex = currentIndex >= 0 ? (currentIndex + 1) % PLAYBACK_RATES.length : 2;
    setPlaybackRate(PLAYBACK_RATES[nextIndex]);
  };

  const enterFullscreen = useCallback(() => setIsFullscreen(true), []);
  const exitFullscreen = useCallback(() => setIsFullscreen(false), []);

  const handleBack = () => {
    if (isFullscreen) {
      exitFullscreen();
      return;
    }
    onBack();
  };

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

  return (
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
            <View style={[styles.playerBox, isFullscreen && styles.playerBoxFullscreen]}>
              {createElement("video", {
                ref: videoRef,
                style: [styles.videoElement, isFullscreen && styles.fullscreenVideo],
                playsInline: true,
                controls: false,
                preload: "metadata"
              })}

              {isFullscreen ? (
                <>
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
                </>
              ) : null}
            </View>

            {!isFullscreen ? (
              <VideoPlayerControls {...controlProps} onEnterFullscreen={enterFullscreen} />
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
    </SafeAreaView>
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
  playerBoxFullscreen: {
    position: "fixed",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 1000,
    aspectRatio: undefined,
    borderRadius: 0
  },
  videoElement: {
    width: "100%",
    height: "100%",
    objectFit: "contain",
    backgroundColor: "#000"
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
