import {
  createSession,
  downloadSelectedFile,
  getSessionDto,
  getSessionProgress,
  preparePlayable,
  removeSession,
  saveSelectedToLocal,
  selectFile,
  streamSelectedFile
} from "../services/torrentService.js";

function sendError(res, error) {
  const status = error.status || 500;
  return res.status(status).json({
    code: status,
    message: error.message || "磁力链接处理失败"
  });
}

export async function createTorrentSession(req, res) {
  try {
    const magnetUri = String(req.body?.magnetUri || "").trim();
    const force = Boolean(req.body?.force);
    // 可选：直接上传 .torrent（base64），彻底绕过 Tracker/DHT 元数据
    const torrentFileBase64 = req.body?.torrentFileBase64
      ? String(req.body.torrentFileBase64)
      : "";
    const data = createSession(magnetUri, { force, torrentFileBase64 });
    return res.json({ code: 0, message: "success", data });
  } catch (error) {
    return sendError(res, error);
  }
}

export async function getTorrentSession(req, res) {
  try {
    const data = getSessionDto(req.params.id);
    return res.json({ code: 0, message: "success", data });
  } catch (error) {
    return sendError(res, error);
  }
}

export async function selectTorrentFile(req, res) {
  try {
    const data = selectFile(req.params.id, req.body?.fileIndex);
    return res.json({ code: 0, message: "success", data });
  } catch (error) {
    return sendError(res, error);
  }
}

export async function getTorrentProgress(req, res) {
  try {
    const data = getSessionProgress(req.params.id);
    return res.json({ code: 0, message: "success", data });
  } catch (error) {
    return sendError(res, error);
  }
}

export function streamTorrentFile(req, res) {
  try {
    return streamSelectedFile(req.params.id, req, res);
  } catch (error) {
    return sendError(res, error);
  }
}

export function downloadTorrentFile(req, res) {
  try {
    return downloadSelectedFile(req.params.id, req, res);
  } catch (error) {
    return sendError(res, error);
  }
}

export async function saveTorrentFile(req, res) {
  try {
    const data = await saveSelectedToLocal(req.params.id);
    return res.json({ code: 0, message: "success", data });
  } catch (error) {
    return sendError(res, error);
  }
}

export async function prepareTorrentPlayable(req, res) {
  try {
    const data = await preparePlayable(req.params.id);
    return res.json({ code: 0, message: "success", data });
  } catch (error) {
    return sendError(res, error);
  }
}

export async function deleteTorrentSession(req, res) {
  try {
    const data = removeSession(req.params.id);
    return res.json({ code: 0, message: "success", data });
  } catch (error) {
    return sendError(res, error);
  }
}
