import { Router } from "express";
import {
  createTorrentSession,
  deleteTorrentSession,
  downloadTorrentFile,
  getTorrentProgress,
  getTorrentSession,
  prepareTorrentPlayable,
  saveTorrentFile,
  selectTorrentFile,
  streamTorrentFile
} from "../controllers/torrentController.js";
import { requireAuth } from "../middleware/authMiddleware.js";

const router = Router();

// 会话管理需要登录；stream/download 供 <video> 直连，靠难以猜测的 sessionId 保护
router.post("/sessions", requireAuth, createTorrentSession);
router.get("/sessions/:id", requireAuth, getTorrentSession);
router.post("/sessions/:id/select", requireAuth, selectTorrentFile);
router.get("/sessions/:id/progress", requireAuth, getTorrentProgress);
router.post("/sessions/:id/save", requireAuth, saveTorrentFile);
router.post("/sessions/:id/prepare", requireAuth, prepareTorrentPlayable);
router.delete("/sessions/:id", requireAuth, deleteTorrentSession);

router.get("/:id/stream", streamTorrentFile);
router.get("/:id/download", downloadTorrentFile);

export default router;
