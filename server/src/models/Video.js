import mongoose from "mongoose";

const videoSchema = new mongoose.Schema(
  {
    // 用户自定义的展示标题,默认从文件名生成
    title: {
      type: String,
      required: true,
      trim: true
    },
    description: {
      type: String,
      default: "",
      trim: true
    },
    // 原始文件在 media/videos/ 下的文件名(不含路径),全局唯一
    filename: {
      type: String,
      required: true,
      unique: true,
      trim: true
    },
    // HLS 切片相对路径(基于 media/hls/),形如 "<id>/master.m3u8"
    hlsPath: {
      type: String,
      default: null
    },
    // 封面图相对路径(基于 media/thumbs/),形如 "<id>.jpg"
    thumbnailPath: {
      type: String,
      default: null
    },
    durationSec: {
      type: Number,
      default: 0
    },
    sizeBytes: {
      type: Number,
      default: 0
    },
    width: {
      type: Number,
      default: 0
    },
    height: {
      type: Number,
      default: 0
    },
    // 逗号分隔的标签,搜索时拆分比对
    tags: {
      type: [String],
      default: []
    },
    // 视频所有者,目前默认注册时第一个用户
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    // 启动扫描时若找不到原始文件则置为 true,前端可隐藏
    missing: {
      type: Boolean,
      default: false
    },
    viewCount: {
      type: Number,
      default: 0
    }
  },
  {
    timestamps: true
  }
);

videoSchema.index({ title: "text", description: "text", tags: "text" });

export const Video = mongoose.model("Video", videoSchema);
