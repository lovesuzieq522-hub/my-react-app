import { HomeModule } from "../models/HomeModule.js";

const defaultEntries = [
  {
    id: "profile",
    title: "个人中心",
    description: "管理个人资料、账号信息和基础设置。",
    icon: "person-circle-outline",
    color: "#2563eb",
    type: "system"
  },
  {
    id: "messages",
    title: "消息通知",
    description: "查看系统通知、提醒和待处理事项。",
    icon: "notifications-outline",
    color: "#16a34a",
    type: "system"
  },
  {
    id: "videos",
    title: "视频中心",
    description: "浏览、搜索并播放 media/videos 中的视频。",
    icon: "play-circle-outline",
    color: "#7c3aed",
    type: "system"
  },
  {
    id: "magnet",
    title: "磁力播放",
    description: "输入磁力链接，通过本地服务器在线播放或下载。",
    icon: "magnet-outline",
    color: "#0f766e",
    type: "system"
  },
  {
    id: "upload",
    title: "上传模块",
    description: "新增项目名称并从图标库中选择图标。",
    icon: "cloud-upload-outline",
    color: "#f97316",
    type: "action"
  }
];

export async function getHomeEntries(req, res, next) {
  try {
    const modules = await HomeModule.find({ owner: req.user.sub }).sort({ createdAt: -1 });
    const customEntries = modules.map((moduleItem) => ({
      id: moduleItem._id.toString(),
      title: moduleItem.projectName,
      description: "来自上传模块的自定义项目入口。",
      icon: moduleItem.icon,
      color: moduleItem.color,
      type: "custom"
    }));

    return res.json({
      code: 0,
      message: "success",
      data: [...defaultEntries, ...customEntries]
    });
  } catch (error) {
    return next(error);
  }
}

