import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, "..", "..");

function failFastProductionDefaults(env) {
  const isProduction = env.nodeEnv === "production";
  const usingDefaultAccess =
    !process.env.ACCESS_TOKEN_SECRET ||
    process.env.ACCESS_TOKEN_SECRET === "dev-access-token-secret";
  const usingDefaultRefresh =
    !process.env.REFRESH_TOKEN_SECRET ||
    process.env.REFRESH_TOKEN_SECRET === "dev-refresh-token-secret";

  if (isProduction && (usingDefaultAccess || usingDefaultRefresh)) {
    throw new Error(
      "ACCESS_TOKEN_SECRET / REFRESH_TOKEN_SECRET must be set in production"
    );
  }

  if (isProduction && !env.cookieSecure) {
    throw new Error("COOKIE_SECURE must be true in production");
  }
}

// 所有后端配置集中在 env,真正上线时务必在 .env 里写真实密钥,不要提交到仓库
export const env = (() => {
  const nodeEnv = process.env.NODE_ENV || "development";
  const resolved = {
    nodeEnv,
    port: Number(process.env.PORT || 3000),
    mongoUri:
      process.env.MONGO_URI || "mongodb://127.0.0.1:27017/rn_node_home_app",
    accessTokenSecret:
      process.env.ACCESS_TOKEN_SECRET || "dev-access-token-secret",
    refreshTokenSecret:
      process.env.REFRESH_TOKEN_SECRET || "dev-refresh-token-secret",
    accessTokenExpiresIn: process.env.ACCESS_TOKEN_EXPIRES_IN || "15m",
    refreshTokenDays: Number(process.env.REFRESH_TOKEN_DAYS || 7),
    cookieSecure: process.env.COOKIE_SECURE === "true",
    corsOrigins: (process.env.CORS_ORIGINS || "")
      .split(",")
      .map((origin) => origin.trim())
      .filter(Boolean),
    // 视频模块相关
    mediaRoot: path.resolve(
      process.env.MEDIA_ROOT || path.join(projectRoot, "media")
    ),
    ffmpegPath:
      process.env.FFMPEG_PATH ||
      "D:\\ffmpeg\\ffmpeg-8.0-essentials_build\\bin\\ffmpeg.exe",
    hlsSegmentSeconds: Number(process.env.HLS_SEGMENT_SECONDS || 4)
  };

  failFastProductionDefaults(resolved);
  return resolved;
})();
