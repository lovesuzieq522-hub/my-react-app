import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { env } from "./config/env.js";
import { connectDatabase } from "./config/database.js";
import authRoutes from "./routes/authRoutes.js";
import homeRoutes from "./routes/homeRoutes.js";
import moduleRoutes from "./routes/moduleRoutes.js";
import videoRoutes from "./routes/videoRoutes.js";
import torrentRoutes from "./routes/torrentRoutes.js";
import { scanVideoLibrary } from "./services/videoScanner.js";

const app = express();

app.use(
  helmet({
    // HLS 走浏览器原生 <video>,允许同源 <img> + 媒体即可
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: { policy: "cross-origin" }
  })
);

const corsOptions = env.corsOrigins.length
  ? {
      origin(origin, callback) {
        if (!origin || env.corsOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(new Error("CORS not allowed"));
      },
      credentials: true
    }
  : { origin: true, credentials: true };

app.use(cors(corsOptions));
// torrent base64 可能较大
app.use(express.json({ limit: "15mb" }));
app.use(cookieParser());

const isProduction = env.nodeEnv === "production";

// 全局基础限流,保护所有路由
app.use(
  rateLimit({
    windowMs: 60 * 1000,
    max: isProduction ? 120 : 1000,
    standardHeaders: true,
    legacyHeaders: false
  })
);

// 鉴权路由更严格的限流,主要防爆破和滥用 refresh
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isProduction ? 30 : 200,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    code: 429,
    message: "请求过于频繁,请稍后再试"
  }
});

app.get("/", (req, res) => {
  res.json({
    code: 0,
    message: "RN Node Home App server is running"
  });
});

// 视频原始文件与 HLS 切片以静态目录暴露
app.use(
  "/media",
  express.static(env.mediaRoot, {
    // HLS 切片必须支持 range 之外还要禁止缓存被中间层搞乱
    etag: true,
    setHeaders(res, filePath) {
      res.setHeader("Access-Control-Allow-Origin", "*");
      if (filePath.endsWith(".m3u8")) {
        res.setHeader("Cache-Control", "no-cache");
      } else if (filePath.endsWith(".ts") || filePath.endsWith(".jpg")) {
        res.setHeader("Cache-Control", "public, max-age=3600");
      }
    }
  })
);

app.use("/api/auth", authLimiter, authRoutes);
app.use("/api/home", homeRoutes);
app.use("/api/modules", moduleRoutes);
app.use("/api/videos", videoRoutes);
app.use("/api/torrents", torrentRoutes);

app.use((error, req, res, next) => {
  console.error(error);
  res.status(500).json({
    code: 500,
    message: "服务器内部错误"
  });
});

connectDatabase()
  .then(() => {
    const server = app.listen(env.port, () => {
      console.log(`Server is running at http://localhost:${env.port}`);
    });

    server.on("error", (error) => {
      if (error.code === "EADDRINUSE") {
        console.error(
          `端口 ${env.port} 已被占用,请先关闭占用该端口的进程,或在 server/.env 中修改 PORT`
        );
      } else {
        console.error("Server failed to start", error);
      }
      process.exit(1);
    });

    scanVideoLibrary().catch((err) => console.error("[video] scan failed", err));
  })
  .catch((error) => {
    console.error("MongoDB connection failed", error);
    process.exit(1);
  });
