import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import validator from "validator";
import { env } from "../config/env.js";
import { User } from "../models/User.js";
import { RefreshToken } from "../models/RefreshToken.js";
import {
  clearRefreshTokenCookie,
  createNewFamily,
  createNewJti,
  createRefreshTokenValue,
  getRefreshTokenExpiresAt,
  hashRefreshToken,
  setRefreshTokenCookie,
  signAccessToken,
} from "../utils/tokens.js";

// 永远不向用户透露账号是否存在的占位 hash
const PLACEHOLDER_PASSWORD_HASH = bcrypt.hashSync(
  "placeholder-not-a-real-account",
  10,
);

const PASSWORD_MIN_LENGTH = 8;
const PASSWORD_MAX_LENGTH = 64;
const IDENTIFIER_MAX_LENGTH = 254;

function normalizeIdentifier(identifier) {
  return String(identifier || "")
    .trim()
    .toLowerCase();
}

function detectIdentifierKind(identifier) {
  if (validator.isEmail(identifier)) {
    return "email";
  }
  // 中国大陆 11 位手机号,其它地区号码暂不开放
  if (validator.isMobilePhone(identifier, "zh-CN")) {
    return "phone";
  }
  return null;
}

function isValidIdentifier(identifier) {
  if (identifier.length > IDENTIFIER_MAX_LENGTH) {
    return false;
  }
  return detectIdentifierKind(identifier) !== null;
}

function isValidPassword(password) {
  return (
    typeof password === "string" &&
    password.length >= PASSWORD_MIN_LENGTH &&
    password.length <= PASSWORD_MAX_LENGTH
  );
}

function userPayload(user) {
  return {
    id: user._id.toString(),
    identifier: user.identifier,
    username: user.username,
  };
}

async function issueTokens(res, user, { family, jti, replacedBy = null }) {
  const accessToken = signAccessToken(user);
  const refreshToken = createRefreshTokenValue(user, family, jti);

  const created = await RefreshToken.create({
    user: user._id,
    tokenHash: hashRefreshToken(refreshToken),
    family,
    expiresAt: getRefreshTokenExpiresAt(),
    replacedBy,
  });

  setRefreshTokenCookie(res, refreshToken);

  return { accessToken, refreshTokenRecord: created };
}

export async function register(req, res, next) {
  try {
    const identifier = normalizeIdentifier(req.body.identifier);
    const username = User.normalizeUsername(req.body.username);
    const password = String(req.body.password || "");
    const confirmPassword = String(req.body.confirmPassword || "");

    if (!identifier) {
      return res.status(400).json({ code: 400, message: "请输入邮箱或手机号" });
    }

    if (!isValidIdentifier(identifier)) {
      return res
        .status(400)
        .json({ code: 400, message: "邮箱或手机号格式不正确" });
    }

    if (!username) {
      return res.status(400).json({ code: 400, message: "请输入用户名" });
    }

    if (!User.isValidUsername(username)) {
      return res
        .status(400)
        .json({
          code: 400,
          message: "用户名为 2-20 位,仅支持中英文/数字/下划线",
        });
    }

    if (!password) {
      return res.status(400).json({ code: 400, message: "请输入密码" });
    }

    if (!isValidPassword(password)) {
      return res
        .status(400)
        .json({
          code: 400,
          message: `密码需要 ${PASSWORD_MIN_LENGTH}-${PASSWORD_MAX_LENGTH} 位`,
        });
    }

    if (confirmPassword && confirmPassword !== password) {
      return res
        .status(400)
        .json({ code: 400, message: "两次输入的密码不一致" });
    }

    // 用户名 / identifier 任一冲突都视为注册失败,但文案要分别精准
    const usernameTaken = await User.exists({ username });
    if (usernameTaken) {
      return res
        .status(409)
        .json({ code: 409, message: "该用户名已被占用,请换一个" });
    }

    const exists = await User.exists({ identifier });
    if (exists) {
      // 故意用模糊文案,既不泄露存在性,也提示用户去登录
      return res
        .status(409)
        .json({ code: 409, message: "该账号已注册或无法再次注册" });
    }

    // 永远只保存哈希后的密码,绝不能把明文密码写入数据库
    const passwordHash = await bcrypt.hash(password, 12);
    const user = await User.create({ identifier, username, passwordHash });

    const family = createNewFamily();
    const jti = createNewJti();
    const { accessToken } = await issueTokens(res, user, { family, jti });

    return res.status(201).json({
      code: 0,
      message: "注册成功",
      data: {
        accessToken,
        user: userPayload(user),
      },
    });
  } catch (error) {
    // 11000 是 Mongo 唯一键冲突的兜底(并发注册同一用户名/identifier)
    if (error && error.code === 11000) {
      return res
        .status(409)
        .json({ code: 409, message: "该用户名或账号已被占用" });
    }
    return next(error);
  }
}

export async function login(req, res, next) {
  try {
    // 登录支持三种凭证:邮箱 / 手机号 / 用户名,自动识别
    const loginKey = String(
      req.body.identifier ?? req.body.username ?? "",
    ).trim();
    const password = String(req.body.password || "");

    if (!loginKey) {
      return res
        .status(400)
        .json({ code: 400, message: "请输入邮箱/手机号/用户名" });
    }

    if (!password) {
      return res.status(400).json({ code: 400, message: "请输入密码" });
    }

    const user = await User.findByLoginKey(loginKey);

    // 统一在账号不存在的情况下也跑一遍 bcrypt,防止通过响应时间/状态码枚举账号
    const passwordMatched = user
      ? await bcrypt.compare(password, user.passwordHash)
      : await bcrypt.compare(password, PLACEHOLDER_PASSWORD_HASH);

    if (!user || !passwordMatched) {
      return res
        .status(401)
        .json({ code: 401, message: "账号或密码错误,请重新输入" });
    }

    const family = createNewFamily();
    const jti = createNewJti();
    const { accessToken } = await issueTokens(res, user, { family, jti });

    return res.json({
      code: 0,
      message: "登录成功",
      data: {
        accessToken,
        user: userPayload(user),
      },
    });
  } catch (error) {
    return next(error);
  }
}

export async function refresh(req, res, next) {
  try {
    const refreshToken = req.cookies.refreshToken;

    if (!refreshToken) {
      return res
        .status(401)
        .json({ code: 401, message: "登录已过期,请重新登录" });
    }

    let payload;
    try {
      payload = jwt.verify(refreshToken, env.refreshTokenSecret);
    } catch (error) {
      clearRefreshTokenCookie(res);
      return res
        .status(401)
        .json({ code: 401, message: "登录已过期,请重新登录" });
    }

    const storedToken = await RefreshToken.findOne({
      tokenHash: hashRefreshToken(refreshToken),
    }).populate("user");

    if (!storedToken || !storedToken.user) {
      clearRefreshTokenCookie(res);
      return res
        .status(401)
        .json({ code: 401, message: "登录已过期,请重新登录" });
    }

    const now = new Date();
    if (storedToken.revokedAt || storedToken.expiresAt <= now) {
      clearRefreshTokenCookie(res);
      return res
        .status(401)
        .json({ code: 401, message: "登录已过期,请重新登录" });
    }

    // 旧 token 已经被用来刷过一次 → 视为可能的 token 泄露,整族撤销
    if (storedToken.replacedBy) {
      await RefreshToken.updateMany(
        { family: storedToken.family, revokedAt: null },
        { revokedAt: now },
      );
      clearRefreshTokenCookie(res);
      return res
        .status(401)
        .json({ code: 401, message: "检测到异常登录,已退出,请重新登录" });
    }

    // 旋转 refresh token:旧卡作废,签发新卡
    storedToken.revokedAt = now;
    const { refreshTokenRecord: newRecord } = await issueTokens(
      res,
      storedToken.user,
      {
        family: storedToken.family,
        jti: createNewJti(),
        replacedBy: null,
      },
    );
    storedToken.replacedBy = newRecord._id;
    await storedToken.save();

    const accessToken = signAccessToken(storedToken.user);

    return res.json({
      code: 0,
      message: "刷新成功",
      data: {
        accessToken,
        user: userPayload(storedToken.user),
      },
    });
  } catch (error) {
    return next(error);
  }
}

export async function me(req, res, next) {
  try {
    const user = await User.findById(req.user.sub);
    if (!user) {
      return res.status(401).json({ code: 401, message: "登录已过期,请重新登录" });
    }

    return res.json({
      code: 0,
      message: "success",
      data: userPayload(user)
    });
  } catch (error) {
    return next(error);
  }
}

export async function logout(req, res, next) {
  try {
    const refreshToken = req.cookies.refreshToken;

    if (refreshToken) {
      await RefreshToken.updateOne(
        { tokenHash: hashRefreshToken(refreshToken), revokedAt: null },
        { revokedAt: new Date() },
      );
    }

    clearRefreshTokenCookie(res);
    return res.json({ code: 0, message: "已退出登录" });
  } catch (error) {
    return next(error);
  }
}
