export function safePlayerCall(player, fn) {
  if (!player) return;
  try {
    fn(player);
  } catch (error) {
    console.warn("[video] player call skipped:", error?.message || error);
  }
}

export function isProgressiveFriendlyUrl(url) {
  return /\.(mp4|mov|m4v)(\?.*)?$/i.test(url || "");
}

export function buildPlaybackPlan(detail, resolveMediaUrl) {
  const hlsUrl = resolveMediaUrl(detail.hlsUrl);
  const fallbackUrl = resolveMediaUrl(detail.fallbackUrl);

  if (fallbackUrl && isProgressiveFriendlyUrl(fallbackUrl)) {
    return {
      primary: { uri: fallbackUrl, contentType: "progressive" },
      secondary: hlsUrl ? { uri: hlsUrl, contentType: "hls" } : null
    };
  }

  if (hlsUrl) {
    return {
      primary: { uri: hlsUrl, contentType: "hls" },
      secondary: fallbackUrl ? { uri: fallbackUrl, contentType: "auto" } : null
    };
  }

  if (fallbackUrl) {
    return {
      primary: { uri: fallbackUrl, contentType: "auto" },
      secondary: null
    };
  }

  return null;
}
