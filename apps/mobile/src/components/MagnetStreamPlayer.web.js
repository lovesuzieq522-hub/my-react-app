import { createElement, useEffect, useRef, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import Hls from "hls.js";

function isHls(url, explicitType) {
  return explicitType === "hls" || /\.m3u8(\?|$)/i.test(url || "");
}

export default function MagnetStreamPlayer({
  streamUrl,
  contentType,
  title,
  ready,
  statusText
}) {
  const videoRef = useRef(null);
  const hlsRef = useRef(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const element = videoRef.current;

    function destroyHls() {
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    }

    if (!element) return undefined;

    if (!streamUrl || !ready) {
      destroyHls();
      element.pause();
      element.removeAttribute("src");
      element.load();
      setError("");
      return undefined;
    }

    let cancelled = false;
    setError("");

    async function attach() {
      destroyHls();
      const useHls = isHls(streamUrl, contentType);

      try {
        if (useHls && Hls.isSupported()) {
          const hls = new Hls({ enableWorker: true });
          hlsRef.current = hls;
          hls.loadSource(streamUrl);
          hls.attachMedia(element);
          await new Promise((resolve, reject) => {
            hls.on(Hls.Events.MANIFEST_PARSED, resolve);
            hls.on(Hls.Events.ERROR, (_, data) => {
              if (data.fatal) reject(new Error(data.type));
            });
          });
          if (!cancelled) await element.play().catch(() => undefined);
          return;
        }

        if (
          useHls &&
          element.canPlayType("application/vnd.apple.mpegurl")
        ) {
          element.src = streamUrl;
          element.load();
          if (!cancelled) await element.play().catch(() => undefined);
          return;
        }

        element.src = streamUrl;
        element.load();
        if (!cancelled) await element.play().catch(() => undefined);
      } catch (err) {
        if (!cancelled) {
          setError(err.message || "播放失败，请确认已转码完成");
        }
      }
    }

    attach();

    return () => {
      cancelled = true;
      destroyHls();
      element.pause();
      element.removeAttribute("src");
      element.load();
    };
  }, [streamUrl, contentType, ready]);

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
      {createElement("video", {
        ref: videoRef,
        style: styles.videoElement,
        controls: true,
        playsInline: true,
        preload: "auto",
        title: title || "磁力播放"
      })}
      {error ? (
        <View style={styles.errorBanner}>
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
  videoElement: {
    width: "100%",
    height: "100%",
    objectFit: "contain",
    backgroundColor: "#000"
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
  errorBanner: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    padding: 10,
    backgroundColor: "rgba(127,29,29,0.85)"
  },
  errorText: {
    color: "#fecaca",
    fontSize: 12,
    textAlign: "center",
    lineHeight: 17
  }
});
