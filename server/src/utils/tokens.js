import crypto from "crypto";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";

export function signAccessToken(user) {
  return jwt.sign(
    {
      sub: user._id.toString()
    },
    env.accessTokenSecret,
    {
      expiresIn: env.accessTokenExpiresIn
    }
  );
}

export function createRefreshTokenValue(user, family, jti) {
  return jwt.sign(
    {
      sub: user._id.toString(),
      family,
      jti
    },
    env.refreshTokenSecret,
    {
      expiresIn: `${env.refreshTokenDays}d`
    }
  );
}

export function createNewFamily() {
  return crypto.randomBytes(16).toString("hex");
}

export function createNewJti() {
  return crypto.randomBytes(16).toString("hex");
}

export function hashRefreshToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function getRefreshTokenExpiresAt() {
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + env.refreshTokenDays);
  return expiresAt;
}

export function setRefreshTokenCookie(res, token) {
  res.cookie("refreshToken", token, {
    httpOnly: true,
    secure: env.cookieSecure,
    sameSite: env.cookieSecure ? "none" : "lax",
    path: "/api/auth",
    maxAge: env.refreshTokenDays * 24 * 60 * 60 * 1000
  });
}

export function clearRefreshTokenCookie(res) {
  res.clearCookie("refreshToken", {
    httpOnly: true,
    secure: env.cookieSecure,
    sameSite: env.cookieSecure ? "none" : "lax",
    path: "/api/auth"
  });
}
