import { Video } from "../models/Video.js";

function escapeRegex(value) {
  return String(value || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildSearchFilter(query) {
  const trimmed = String(query || "").trim();
  if (!trimmed) return {};

  const regex = new RegExp(escapeRegex(trimmed), "i");
  return {
    $or: [
      { title: regex },
      { description: regex },
      { tags: { $in: [regex] } }
    ]
  };
}

export async function listVideos(req, res, next) {
  try {
    const { q = "", page = 1, pageSize = 20 } = req.query;
    const filter = { missing: { $ne: true }, ...buildSearchFilter(q) };

    const safePage = Math.max(1, Number(page) || 1);
    const safePageSize = Math.min(50, Math.max(1, Number(pageSize) || 20));

    const [items, total] = await Promise.all([
      Video.find(filter)
        .sort({ createdAt: -1 })
        .skip((safePage - 1) * safePageSize)
        .limit(safePageSize),
      Video.countDocuments(filter)
    ]);

    return res.json({
      code: 0,
      message: "success",
      data: {
        items: items.map(toClient),
        total,
        page: safePage,
        pageSize: safePageSize
      }
    });
  } catch (error) {
    return next(error);
  }
}

export async function getVideo(req, res, next) {
  try {
    const video = await Video.findById(req.params.id);
    if (!video || video.missing) {
      return res.status(404).json({ code: 404, message: "视频不存在或已下架" });
    }

    // 进入详情即累加一次播放数
    video.viewCount = (video.viewCount || 0) + 1;
    await video.save();

    return res.json({
      code: 0,
      message: "success",
      data: toClient(video, { withHls: true })
    });
  } catch (error) {
    return next(error);
  }
}

function toClient(video, { withHls = false } = {}) {
  const base = {
    id: video._id.toString(),
    title: video.title,
    description: video.description,
    durationSec: video.durationSec,
    thumbnailUrl: video.thumbnailPath ? `/media/${video.thumbnailPath}` : null,
    tags: video.tags,
    viewCount: video.viewCount,
    createdAt: video.createdAt
  };
  if (withHls && video.hlsPath) {
    base.hlsUrl = `/media/${video.hlsPath}`;
  }
  if (video.filename) {
    base.fallbackUrl = `/media/videos/${encodeURIComponent(video.filename)}`;
  }
  return base;
}
