import { HomeModule } from "../models/HomeModule.js";

const allowedIconPattern = /^[a-z0-9-]+$/;
const allowedColorPattern = /^#[0-9a-fA-F]{6}$/;

export async function createModule(req, res, next) {
  try {
    const projectName = String(req.body.projectName || "").trim();
    const icon = String(req.body.icon || "apps-outline").trim();
    const color = String(req.body.color || "#2563eb").trim();

    if (!projectName) {
      return res.status(400).json({ code: 400, message: "项目名称不能为空" });
    }

    if (!allowedIconPattern.test(icon)) {
      return res.status(400).json({ code: 400, message: "图标名称格式不正确" });
    }

    if (!allowedColorPattern.test(color)) {
      return res.status(400).json({ code: 400, message: "颜色格式不正确" });
    }

    const moduleItem = await HomeModule.create({
      owner: req.user.sub,
      projectName,
      icon,
      color
    });

    return res.status(201).json({
      code: 0,
      message: "模块已新增",
      data: {
        id: moduleItem._id.toString(),
        projectName: moduleItem.projectName,
        icon: moduleItem.icon,
        color: moduleItem.color
      }
    });
  } catch (error) {
    return next(error);
  }
}

