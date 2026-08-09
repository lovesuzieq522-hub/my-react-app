import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { useEvent } from "expo";
import { useVideoPlayer, VideoView } from "expo-video";
import { safePlayerCall } from "../utils/safeVideoPlayer";

function resolveContentType(url, explicitType) {
  if (explicitType === "hls" || /\.m3u8(\?|$)/i.test(url || "")) {
    return "hls";
  }
  return "progressive";
}

export default function MagnetStreamPlayer({
  streamUrl,
  contentType,
  title,
  ready,
  statusText
}) {
  const [error, setError] = useState("");
  const player = useVideoPlayer(null, (instance) => {
    instance.timeUpdateEventInterval = 0.5;
  });
  const { status } = useEvent(player, "statusChange", { status: player.status });

  useEffect(() => {
    let cancelled = false;

    async function load() {
      if (!streamUrl || !ready) {
        setError("");
        return;
      }

      try {
        setError("");
        const type = resolveContentType(streamUrl, contentType);
        await player.replaceAsync({ uri: streamUrl, contentType: type });
        if (cancelled) return;
        safePlayerCall(player, (instance) => instance.play());
      } catch (err) {
        if (!cancelled) {
          setError(err.message || "无法开始播放，可先等待转码完成");
        }
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [streamUrl, contentType, ready, player]);

  if (!streamUrl) {
    return (
      <View style={styles.placeholder}>
        <Text style={styles.placeholderText}>
          选择视频后等待下载完成，系统会自动转成可播放格式
        </Text>
      </View>
    );
  }

  if (!ready) {
    return (
      <View style={styles.placeholder}>
        <ActivityIndicator size="large" color="#ffffff" />
        <Text style={styles.placeholderText}>
          {statusText || "准备播放中…"}
          {title ? `\n${title}` : ""}
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.box}>
      <VideoView
        player={player}
        style={styles.video}
        contentFit="contain"
        nativeControls
        allowsFullscreen
      />
      {status === "loading" ? (
        <View style={styles.overlay}>
          <ActivityIndicator size="large" color="#ffffff" />
          <Text style={styles.overlayText}>播放缓冲中…</Text>
        </View>
      ) : null}
      {error ? (
        <View style={styles.overlay}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    borderRadius: 8,
    overflow: "hidden",
    backgroundColor: "#000",
    aspectRatio: 16 / 9,
    position: "relative"
  },
  video: {
    width: "100%",
    height: "100%"
  },
  placeholder: {
    borderRadius: 8,
    backgroundColor: "#111827",
    aspectRatio: 16 / 9,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 20,
    gap: 10
  },
  placeholderText: {
    color: "#d1d5db",
    fontSize: 14,
    textAlign: "center",
    lineHeight: 20
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.35)",
    paddingHorizontal: 16
  },
  overlayText: {
    marginTop: 10,
    color: "#ffffff",
    fontSize: 13,
    textAlign: "center",
    lineHeight: 18
  },
  errorText: {
    color: "#fecaca",
    fontSize: 13,
    textAlign: "center",
    lineHeight: 18
  }
});
