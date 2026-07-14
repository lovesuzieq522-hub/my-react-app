import { Router } from "express";
import { getHomeEntries } from "../controllers/homeController.js";
import { requireAuth } from "../middleware/authMiddleware.js";

const router = Router();

router.get("/entries", requireAuth, getHomeEntries);

export default router;

