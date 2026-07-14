import { Router } from "express";
import { createModule } from "../controllers/moduleController.js";
import { requireAuth } from "../middleware/authMiddleware.js";

const router = Router();

router.post("/", requireAuth, createModule);

export default router;

