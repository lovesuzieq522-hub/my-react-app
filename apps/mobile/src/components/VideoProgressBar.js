import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Animated, PanResponder, StyleSheet, Text, View } from "react-native";
import { colors } from "../theme/colors";
import { formatDuration } from "../utils/formatDuration";

const THUMB_SIZE = 12;
const THUMB_SIZE_ACTIVE = 18;
const TRACK_HEIGHT = 3;
const TRACK_HEIGHT_ACTIVE = 6;

export default function VideoProgressBar({
  currentTime,
  duration,
  variant = "light",
  onScrubStart,
  onScrubEnd
}) {
  const totalDuration = duration || 0;
  const isDark = variant === "dark";
  const trackRef = useRef(null);
  const trackWidthRef = useRef(0);
  const trackPageXRef = useRef(0);
  const isScrubbingRef = useRef(false);
  const ratioAnim = useRef(new Animated.Value(0)).current;
  const [trackWidth, setTrackWidth] = useState(0);
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [previewLabel, setPreviewLabel] = useState("0:00");

  const accentColor = isDark ? "#60a5fa" : colors.primary;
  const trackColor = isDark ? "rgba(255,255,255,0.22)" : "rgba(15,23,42,0.12)";
  const thumbSize = isScrubbing ? THUMB_SIZE_ACTIVE : THUMB_SIZE;
  const trackHeight = isScrubbing ? TRACK_HEIGHT_ACTIVE : TRACK_HEIGHT;
  const progressRatio = totalDuration > 0 ? Math.min(1, currentTime / totalDuration) : 0;

  useEffect(() => {
    if (isScrubbingRef.current) return;
    ratioAnim.setValue(progressRatio);
  }, [progressRatio, ratioAnim]);

  const measureTrack = useCallback(() => {
    trackRef.current?.measureInWindow((x, _y, width) => {
      trackPageXRef.current = x;
      trackWidthRef.current = width;
      setTrackWidth(width);
    });
  }, []);

  const ratioFromPageX = useCallback((pageX) => {
    const width = trackWidthRef.current;
    if (width <= 0) return 0;
    return Math.min(1, Math.max(0, (pageX - trackPageXRef.current) / width));
  }, []);

  const updateScrubVisual = useCallback(
    (ratio) => {
      ratioAnim.setValue(ratio);
      setPreviewLabel(formatDuration(ratio * totalDuration));
    },
    [ratioAnim, totalDuration]
  );

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => totalDuration > 0,
        onMoveShouldSetPanResponder: () => totalDuration > 0,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (event) => {
          measureTrack();
          isScrubbingRef.current = true;
          setIsScrubbing(true);
          onScrubStart?.();
          updateScrubVisual(ratioFromPageX(event.nativeEvent.pageX));
        },
        onPanResponderMove: (event) => {
          updateScrubVisual(ratioFromPageX(event.nativeEvent.pageX));
        },
        onPanResponderRelease: (event) => {
          const ratio = ratioFromPageX(event.nativeEvent.pageX);
          isScrubbingRef.current = false;
          setIsScrubbing(false);
          updateScrubVisual(ratio);
          onScrubEnd?.(ratio);
        },
        onPanResponderTerminate: () => {
          isScrubbingRef.current = false;
          setIsScrubbing(false);
        }
      }),
    [measureTrack, onScrubEnd, onScrubStart, ratioFromPageX, totalDuration, updateScrubVisual]
  );

  const fillWidth = useMemo(
    () =>
      ratioAnim.interpolate({
        inputRange: [0, 1],
        outputRange: [0, Math.max(trackWidth, 1)],
        extrapolate: "clamp"
      }),
    [ratioAnim, trackWidth]
  );

  const thumbTranslateX = useMemo(
    () =>
      ratioAnim.interpolate({
        inputRange: [0, 1],
        outputRange: [0, Math.max(trackWidth - thumbSize, 0)],
        extrapolate: "clamp"
      }),
    [ratioAnim, thumbSize, trackWidth]
  );

  const bubbleTranslateX = useMemo(
    () =>
      ratioAnim.interpolate({
        inputRange: [0, 1],
        outputRange: [0, Math.max(trackWidth - 72, 0)],
        extrapolate: "clamp"
      }),
    [ratioAnim, trackWidth]
  );

  const onTrackLayout = useCallback(
    (event) => {
      const width = event.nativeEvent.layout.width;
      trackWidthRef.current = width;
      setTrackWidth(width);
      measureTrack();
    },
    [measureTrack]
  );

  return (
    <View style={styles.wrapper}>
      <Animated.View
        pointerEvents="none"
        style={[
          styles.previewBubble,
          {
            opacity: isScrubbing ? 1 : 0,
            transform: [
              { translateX: bubbleTranslateX },
              { translateY: isScrubbing ? 0 : 8 },
              { scale: isScrubbing ? 1 : 0.92 }
            ]
          }
        ]}
      >
        <Text style={styles.previewText}>{previewLabel}</Text>
        <Text style={styles.previewDivider}>/</Text>
        <Text style={styles.previewTotal}>{formatDuration(totalDuration)}</Text>
      </Animated.View>

      <View
        ref={trackRef}
        style={styles.trackHitArea}
        onLayout={onTrackLayout}
        {...panResponder.panHandlers}
      >
        <View style={[styles.track, { height: trackHeight, backgroundColor: trackColor }]}>
          <Animated.View
            style={[styles.trackFill, { width: fillWidth, backgroundColor: accentColor }]}
          />
        </View>
        <Animated.View
          style={[
            styles.thumb,
            {
              width: thumbSize,
              height: thumbSize,
              borderRadius: thumbSize / 2,
              backgroundColor: accentColor,
              transform: [{ translateX: thumbTranslateX }, { translateY: -thumbSize / 2 }]
            }
          ]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: "relative",
    paddingTop: 30
  },
  previewBubble: {
    position: "absolute",
    top: 0,
    left: 0,
    minWidth: 96,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    backgroundColor: "rgba(0,0,0,0.82)"
  },
  previewText: {
    color: "#ffffff",
    fontSize: 13,
    fontWeight: "700",
    fontVariant: ["tabular-nums"]
  },
  previewDivider: {
    color: "rgba(255,255,255,0.55)",
    fontSize: 12
  },
  previewTotal: {
    color: "rgba(255,255,255,0.82)",
    fontSize: 12,
    fontVariant: ["tabular-nums"]
  },
  trackHitArea: {
    height: 36,
    justifyContent: "center"
  },
  track: {
    width: "100%",
    borderRadius: 999,
    overflow: "hidden"
  },
  trackFill: {
    height: "100%",
    borderRadius: 999
  },
  thumb: {
    position: "absolute",
    top: "50%",
    borderWidth: 2,
    borderColor: "#ffffff",
    shadowColor: "#000",
    shadowOpacity: 0.2,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 3
  }
});
