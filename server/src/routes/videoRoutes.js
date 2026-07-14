import { Router } from "express";
import { getVideo, listVideos } from "../controllers/videoController.js";
import { requireAuth } from "../middleware/authMiddleware.js";

const router = Router();

router.get("/", requireAuth, listVideos);
router.get("/:id", requireAuth, getVideo);

export default router;
