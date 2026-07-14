import jwt from "jsonwebtoken";
import { env } from "../config/env.js";

export function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : null;

  if (!token) {
    return res.status(401).json({
      code: 401,
      message: "缺少 Access Token"
    });
  }

  try {
    req.user = jwt.verify(token, env.accessTokenSecret);
    return next();
  } catch (error) {
    return res.status(401).json({
      code: 401,
      message: "Access Token 无效或已过期"
    });
  }
}

