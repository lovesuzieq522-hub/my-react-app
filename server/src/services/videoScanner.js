import { promises as fs } from "fs";
import path from "path";
import mongoose from "mongoose";
import ffmpeg from "fluent-ffmpeg";
import { env } from "../config/env.js";
import { User } from "../models/User.js";
import { Video } from "../models/Video.js";

// 允许的原始视频扩展名
const VIDEO_EXTENSIONS = new Set([".mp4", ".mov", ".mkv", ".webm", ".m4v"]);

function setFfmpegPath() {
  // 优先使用系统/配置中的 ffmpeg
  ffmpeg.setFfmpegPath(env.ffmpegPath);
}

function ensureDir(dir) {
  return fs.mkdir(dir, { recursive: true });
}

function probeMedia(filePath) {
  return new Promise((resolve, reject) => {
    ffmpeg.ffprobe(filePath, (err, data) => {
      if (err) return reject(err);
      const videoStream = (data.streams || []).find((s) => s.codec_type === "video");
      resolve({
        duration: Number(data.format?.duration || 0),
        size: Number(data.format?.size || 0),
        width: Number(videoStream?.width || 0),
        height: Number(videoStream?.height || 0)
      });
    });
  });
}

function makeThumbnail(inputPath, outputPath) {
  return new Promise((resolve, reject) => {
    ffmpeg(inputPath)
      .on("end", () => resolve())
      .on("error", (err) => reject(err))
      .screenshots({
        timestamps: ["00:00:01.000"],
        filename: path.basename(outputPath),
        folder: path.dirname(outputPath),
        size: "640x?"
      });
  });
}

function transcodeToHls(inputPath, outputDir, segmentSeconds, useCopy = true) {
  return new Promise((resolve, reject) => {
    ensureDir(outputDir).then(() => {
      const masterPath = path.join(outputDir, "master.m3u8");
      const outputOptions = useCopy
        ? [
            "-codec: copy",
            "-start_number 0",
            `-hls_time ${segmentSeconds}`,
            "-hls_list_size 0",
            "-f hls"
          ]
        : [
            "-c:v libx264",
            "-c:a aac",
            "-start_number 0",
            `-hls_time ${segmentSeconds}`,
            "-hls_list_size 0",
            "-f hls"
          ];

      ffmpeg(inputPath)
        .outputOptions(outputOptions)
        .output(masterPath)
        .on("end", () => resolve(masterPath))
        .on("error", async (err) => {
          if (useCopy) {
            try {
              const retriedPath = await transcodeToHls(
                inputPath,
                outputDir,
                segmentSeconds,
                false
              );
              return resolve(retriedPath);
            } catch (retryErr) {
              return reject(retryErr);
            }
          }
          reject(err);
        })
        .run();
    }, reject);
  });
}

function humanizeFilename(name) {
  const base = name.replace(/\.[^.]+$/, "");
  return (
    base
      .replace(/[_-]+/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 60) || name
  );
}

function toPosix(relativePath) {
  return relativePath.split(path.sep).join("/");
}

// 对单个原始视频做切片 + 缩略图 + 写元数据
async function processOne(filename, ownerId) {
  const absInput = path.join(env.mediaRoot, "videos", filename);
  const stat = await fs.stat(absInput);

  // 已存在则保留 ID,避免切片目录被反复换名
  const existing = await Video.findOne({ filename });
  const videoId = existing?._id || new mongoose.Types.ObjectId();
  const hlsDir = path.join(env.mediaRoot, "hls", videoId.toString());
  const thumbAbs = path.join(env.mediaRoot, "thumbs", `${videoId}.jpg`);

  await ensureDir(hlsDir);
  const masterPath = await transcodeToHls(absInput, hlsDir, env.hlsSegmentSeconds);
  // 缩略图失败也不阻塞主流程
  try {
    await makeThumbnail(absInput, thumbAbs);
  } catch (err) {
    console.warn(`[video] thumbnail failed: ${filename}`, err.message);
  }

  const meta = await probeMedia(absInput).catch(() => ({
    duration: 0,
    size: stat.size,
    width: 0,
    height: 0
  }));

  const relativeHls = toPosix(path.relative(env.mediaRoot, masterPath));
  const relativeThumb = toPosix(path.relative(env.mediaRoot, thumbAbs));

  const update = {
    title: existing?.title || humanizeFilename(filename),
    description: existing?.description || "",
    tags: existing?.tags || [],
    filename,
    hlsPath: relativeHls,
    thumbnailPath: relativeThumb,
    durationSec: meta.duration,
    sizeBytes: meta.size,
    width: meta.width,
    height: meta.height,
    owner: ownerId,
    missing: false
  };

  await Video.findOneAndUpdate({ filename }, update, {
    upsert: true,
    returnDocument: "after",
    setDefaultsOnInsert: true
  });
}

// 扫描 media/videos/ 目录,新增的自动处理,被删的标记 missing
export async function scanVideoLibrary() {
  setFfmpegPath();
  const videosDir = path.join(env.mediaRoot, "videos");
  await ensureDir(videosDir);

  // 找一位默认 owner(第一个注册用户);若还没有用户,等下次扫描
  const owner = await User.findOne().sort({ createdAt: 1 });
  if (!owner) {
    console.log("[video] no users yet, skip scan");
    return;
  }

  const entries = await fs.readdir(videosDir, { withFileTypes: true });
  const files = entries
    .filter((e) => e.isFile())
    .map((e) => e.name)
    .filter((name) => VIDEO_EXTENSIONS.has(path.extname(name).toLowerCase()));

  const present = new Set(files);

  for (const filename of files) {
    try {
      await processOne(filename, owner._id);
      console.log(`[video] processed ${filename}`);
    } catch (err) {
      console.error(`[video] failed ${filename}:`, err.message);
    }
  }

  // 标记已被删除的
  const result = await Video.updateMany(
    { filename: { $nin: [...present] }, missing: false },
    { $set: { missing: true } }
  );
  if (result.modifiedCount) {
    console.log(`[video] marked missing: ${result.modifiedCount}`);
  }
}
