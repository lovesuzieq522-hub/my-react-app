import mongoose from "mongoose";

const USERNAME_PATTERN = /^[\p{L}\p{N}_]{2,20}$/u;

const userSchema = new mongoose.Schema(
  {
    identifier: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true
    },
    // 用户名(昵称):注册时设置,2-20 位,允许中英文/数字/下划线,全局唯一
    username: {
      type: String,
      required: true,
      trim: true
    },
    passwordHash: {
      type: String,
      required: true
    }
  },
  {
    timestamps: true
  }
);

// 用户名查询时按原始大小写匹配,避免 alice 和 Alice 被当成两个账号
userSchema.index(
  { username: 1 },
  { unique: true, collation: { locale: "en", strength: 2 } }
);

userSchema.statics.normalizeUsername = function normalizeUsername(value) {
  return String(value || "").trim();
};

userSchema.statics.isValidUsername = function isValidUsername(value) {
  return typeof value === "string" && USERNAME_PATTERN.test(value);
};

// 通过任意登录凭证(邮箱/手机号/用户名)查找用户
userSchema.statics.findByLoginKey = function findByLoginKey(key) {
  const value = String(key || "").trim();
  if (!value) return Promise.resolve(null);

  if (value.includes("@")) {
    return this.findOne({ identifier: value.toLowerCase() });
  }

  // 11 位中国大陆手机号走 identifier
  if (/^1[3-9]\d{9}$/.test(value)) {
    return this.findOne({ identifier: value });
  }

  // 其余输入按用户名处理,精确匹配(用户名是唯一字段)
  return this.findOne({ username: value });
};

export const User = mongoose.model("User", userSchema);
