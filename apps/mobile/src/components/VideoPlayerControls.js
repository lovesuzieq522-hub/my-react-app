import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "../theme/colors";
import { formatDuration } from "../utils/formatDuration";
import VideoProgressBar from "./VideoProgressBar";

const PLAYBACK_RATES = [0.5, 0.75, 1, 1.25, 1.5, 2];

export default function VideoPlayerControls({
  currentTime,
  duration,
  isPlaying,
  playbackRate,
  onTogglePlay,
  onSeekBySeconds,
  onScrubStart,
  onScrubEnd,
  onCyclePlaybackRate,
  onEnterFullscreen,
  onExitFullscreen,
  onReplay,
  variant = "light"
}) {
  const totalDuration = duration || 0;
  const ended = totalDuration > 0 && currentTime >= totalDuration - 0.35;
  const isDark = variant === "dark";
  const textColor = isDark ? "#f8fafc" : colors.mutedText;
  const iconColor = isDark ? "#ffffff" : colors.text;

  return (
    <View style={styles.controlsBox}>
      <VideoProgressBar
        currentTime={currentTime}
        duration={totalDuration}
        variant={variant}
        onScrubStart={onScrubStart}
        onScrubEnd={onScrubEnd}
      />

      <View style={styles.timeRow}>
        <Text style={[styles.timeText, { color: textColor }]}>{formatDuration(currentTime)}</Text>
        <Text style={[styles.timeText, { color: textColor }]}>{formatDuration(totalDuration)}</Text>
      </View>

      <View style={styles.controlRow}>
        <Pressable style={styles.controlButton} onPress={() => onSeekBySeconds(-10)}>
          <Ionicons name="play-back" size={20} color={iconColor} />
          <Text style={[styles.controlLabel, { color: textColor }]}>10s</Text>
        </Pressable>

        <Pressable
          style={styles.playButton}
          onPress={() => {
            if (ended && onReplay) {
              onReplay();
              return;
            }
            onTogglePlay();
          }}
        >
          <Ionicons
            name={ended ? "refresh" : isPlaying ? "pause" : "play"}
            size={24}
            color="#fff"
          />
        </Pressable>

        <Pressable style={styles.controlButton} onPress={() => onSeekBySeconds(10)}>
          <Ionicons name="play-forward" size={20} color={iconColor} />
          <Text style={[styles.controlLabel, { color: textColor }]}>10s</Text>
        </Pressable>

        <Pressable style={styles.controlButton} onPress={onCyclePlaybackRate}>
          <Ionicons name="speedometer-outline" size={20} color={iconColor} />
          <Text style={[styles.controlLabel, { color: textColor }]}>{playbackRate}x</Text>
        </Pressable>

        {onExitFullscreen ? (
          <Pressable style={styles.controlButton} onPress={onExitFullscreen}>
            <Ionicons name="contract-outline" size={20} color={iconColor} />
            <Text style={[styles.controlLabel, { color: textColor }]}>退出</Text>
          </Pressable>
        ) : (
          <Pressable style={styles.controlButton} onPress={onEnterFullscreen}>
            <Ionicons name="expand-outline" size={20} color={iconColor} />
            <Text style={[styles.controlLabel, { color: textColor }]}>全屏</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

export { PLAYBACK_RATES };

const styles = StyleSheet.create({
  controlsBox: {
    marginTop: 8,
    gap: 8
  },
  timeRow: {
    flexDirection: "row",
    justifyContent: "space-between"
  },
  timeText: {
    fontSize: 12,
    fontVariant: ["tabular-nums"]
  },
  controlRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8
  },
  controlButton: {
    minWidth: 52,
    alignItems: "center",
    gap: 4
  },
  controlLabel: {
    fontSize: 11
  },
  playButton: {
    width: 52,
    height: 52,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primary
  }
});
