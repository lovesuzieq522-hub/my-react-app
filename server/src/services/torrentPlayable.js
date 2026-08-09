import { promises as fs } from "fs";
import path from "path";
import ffmpeg from "fluent-ffmpeg";
import { env } from "../config/env.js";

ffmpeg.setFfmpegPath(env.ffmpegPath);

const PROGRESSIVE_EXTS = new Set([".mp4", ".m4v", ".mov", ".webm"]);

export function isProgressivePlayableName(name) {
  const lower = String(name || "").toLowerCase();
  const ext = path.extname(lower);
  if (PROGRESSIVE_EXTS.has(ext)) return true;
  // 防和谐后缀如 .mp41 仍可能是 mp4
  return /\.(mp4|m4v|mov)\d*$/i.test(lower);
}

function probeCodecs(filePath) {
  return new Promise((resolve, reject) => {
    ffmpeg.ffprobe(filePath, (err, data) => {
      if (err) return reject(err);
      const video = (data.streams || []).find((s) => s.codec_type === "video");
      const audio = (data.streams || []).find((s) => s.codec_type === "audio");
      resolve({
        videoCodec: video?.codec_name || "",
        audioCodec: audio?.codec_name || "",
        duration: Number(data.format?.duration || 0)
      });
    });
  });
}

function remuxFaststartMp4(inputPath, outputPath) {
  return new Promise((resolve, reject) => {
    ffmpeg(inputPath)
      .outputOptions([
        "-c:v copy",
        "-c:a copy",
        "-movflags",
        "+faststart",
        "-f",
        "mp4"
      ])
      .output(outputPath)
      .on("end", () => resolve(outputPath))
      .on("error", reject)
      .run();
  });
}

function transcodeToHls(inputPath, outputDir, segmentSeconds = env.hlsSegmentSeconds) {
  return new Promise((resolve, reject) => {
    const masterPath = path.join(outputDir, "master.m3u8");
    const segmentPattern = path.join(outputDir, "seg_%03d.ts");

    ffmpeg(inputPath)
      .outputOptions([
        "-c:v libx264",
        "-preset veryfast",
        "-profile:v main",
        "-level 4.0",
        "-pix_fmt yuv420p",
        "-c:a aac",
        "-b:a 128k",
        "-ac 2",
        "-start_number 0",
        `-hls_time ${segmentSeconds}`,
        "-hls_list_size 0",
        "-hls_segment_filename",
        segmentPattern,
        "-f hls"
      ])
      .output(masterPath)
      .on("end", () => resolve(masterPath))
      .on("error", reject)
      .run();
  });
}

/**
 * 把已下完的种子文件转成 Expo/浏览器可播格式。
 * 优先：H.264/AAC 的 mp4 remux（快）；否则转 HLS。
 */
export async function buildPlayableFromFile(inputPath, outputDir, originalName) {
  await fs.mkdir(outputDir, { recursive: true });

  const ext = path.extname(originalName || inputPath).toLowerCase();
  let codecs;
  try {
    codecs = await probeCodecs(inputPath);
  } catch (error) {
    throw new Error(`无法识别视频格式: ${error.message}`);
  }

  const canRemuxMp4 =
    (ext === ".mp4" || ext === ".m4v" || ext === ".mov") &&
    ["h264", "avc1"].includes(codecs.videoCodec) &&
    (!codecs.audioCodec || ["aac", "mp3"].includes(codecs.audioCodec));

  if (canRemuxMp4) {
    const mp4Path = path.join(outputDir, "play.mp4");
    try {
      await remuxFaststartMp4(inputPath, mp4Path);
      return {
        type: "mp4",
        relativeFile: "play.mp4",
        codecs
      };
    } catch (error) {
      console.warn("[torrent-playable] remux failed, fallback HLS", error.message);
    }
  }

  await transcodeToHls(inputPath, outputDir);
  return {
    type: "hls",
    relativeFile: "master.m3u8",
    codecs
  };
}
