import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "../theme/colors";
import { formatDuration } from "../utils/formatDuration";
import { resolveMediaUrl } from "../utils/mediaUrl";

export default function VideoCard({ video, onPress }) {
  const thumbnailUri = resolveMediaUrl(video.thumbnailUrl);

  return (
    <Pressable
      style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
      onPress={() => onPress(video)}
    >
      <View style={styles.thumbnailBox}>
        {thumbnailUri ? (
          <Image source={{ uri: thumbnailUri }} style={styles.thumbnail} resizeMode="cover" />
        ) : (
          <View style={styles.thumbnailFallback}>
            <Ionicons name="film-outline" size={28} color={colors.mutedText} />
          </View>
        )}
        {video.durationSec > 0 ? (
          <View style={styles.durationBadge}>
            <Text style={styles.durationText}>{formatDuration(video.durationSec)}</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.infoBox}>
        <Text style={styles.title} numberOfLines={2}>
          {video.title}
        </Text>
        {video.description ? (
          <Text style={styles.description} numberOfLines={2}>
            {video.description}
          </Text>
        ) : null}
        <View style={styles.metaRow}>
          <Ionicons name="eye-outline" size={14} color={colors.mutedText} />
          <Text style={styles.metaText}>{video.viewCount || 0} 次播放</Text>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    gap: 12,
    padding: 12,
    borderRadius: 8,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border
  },
  cardPressed: {
    opacity: 0.82
  },
  thumbnailBox: {
    width: 128,
    height: 76,
    borderRadius: 8,
    overflow: "hidden",
    backgroundColor: "#eef2f7",
    position: "relative"
  },
  thumbnail: {
    width: "100%",
    height: "100%"
  },
  thumbnailFallback: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center"
  },
  durationBadge: {
    position: "absolute",
    right: 6,
    bottom: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    backgroundColor: "rgba(0,0,0,0.72)"
  },
  durationText: {
    color: "#fff",
    fontSize: 11,
    fontWeight: "700"
  },
  infoBox: {
    flex: 1,
    gap: 4,
    justifyContent: "center"
  },
  title: {
    fontSize: 15,
    fontWeight: "700",
    color: colors.text
  },
  description: {
    fontSize: 12,
    lineHeight: 17,
    color: colors.mutedText
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 2
  },
  metaText: {
    fontSize: 12,
    color: colors.mutedText
  }
});
