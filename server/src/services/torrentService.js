import crypto from "crypto";
import fs from "fs";
import path from "path";
import parseTorrent from "parse-torrent";
import WebTorrent from "webtorrent";
import { env } from "../config/env.js";
import {
  CACHE_WAIT_BEFORE_DHT_MS,
  fetchTorrentByInfoHash,
  parseMagnet,
  sleep
} from "./torrentMetadata.js";
import {
  buildPlayableFromFile,
  isProgressivePlayableName
} from "./torrentPlayable.js";

const VIDEO_EXTS = new Set([
  ".mp4",
  ".mkv",
  ".webm",
  ".mov",
  ".m4v",
  ".avi",
  ".ts",
  ".flv",
  ".rmvb",
  ".wmv"
]);

const MIME_MAP = {
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mov": "video/quicktime",
  ".m4v": "video/x-m4v",
  ".mkv": "video/x-matroska",
  ".avi": "video/x-msvideo",
  ".ts": "video/mp2t",
  ".flv": "video/x-flv",
  ".rmvb": "application/vnd.rn-realmedia-vbr",
  ".wmv": "video/x-ms-wmv"
};

/** 兼容防和谐改后缀：.mkv1 / .mp4! / xxx.mkv.bak */
function isVideoFileName(name) {
  const lower = String(name || "").toLowerCase();
  const ext = path.extname(lower);
  if (VIDEO_EXTS.has(ext)) return true;
  if (/\.(mkv|mp4|m4v|mov|avi|wmv|flv|ts|webm|rmvb)\d+$/i.test(lower)) return true;
  if (/\.(mkv|mp4|m4v|mov|avi|wmv|flv|ts|webm|rmvb)[!_./-]/i.test(lower)) return true;
  if (
    /\.(mkv|mp4|avi|mov|rmvb)/i.test(lower) &&
    !/\.(txt|jpg|jpeg|png|gif|nfo|srt|ass|ssa|sup|idx|sub|url|torrent)$/i.test(lower)
  ) {
    return true;
  }
  return false;
}

function guessMimeFromName(name) {
  const lower = String(name || "").toLowerCase();
  if (/\.mkv/i.test(lower)) return "video/x-matroska";
  if (/\.mp4|\.m4v/i.test(lower)) return "video/mp4";
  if (/\.webm/i.test(lower)) return "video/webm";
  if (/\.mov/i.test(lower)) return "video/quicktime";
  if (/\.avi/i.test(lower)) return "video/x-msvideo";
  const ext = path.extname(lower);
  return MIME_MAP[ext] || "application/octet-stream";
}

// 偏国内可达的 Tracker；去掉经常 500/超时的 openbittorrent 等
const DEFAULT_TRACKERS = [
  "udp://tracker.opentrackr.org:1337/announce",
  "udp://open.stealth.si:80/announce",
  "udp://tracker.torrent.eu.org:451/announce",
  "udp://tracker.dler.org:6969/announce",
  "udp://tracker.gbitt.info:80/announce",
  "udp://open.tracker.cl:1337/announce",
  "udp://tracker.tiny-vps.com:6969/announce",
  "udp://tracker.openbittorrent.com:6969/announce",
  "http://tracker.bt4g.com:2095/announce",
  "http://open.acgnxtracker.com:80/announce",
  "https://tracker.nanoha.org:443/announce"
];

const METADATA_TIMEOUT_MS = 180_000;
const SESSION_TTL_MS = 2 * 60 * 60 * 1000;
const MAX_SESSIONS = 6;
const HEAD_PRIORITY_BYTES = 2 * 1024 * 1024;
const TAIL_PRIORITY_BYTES = 2 * 1024 * 1024;
const STREAM_IDLE_TIMEOUT_MS = 90_000;

const client = new WebTorrent({
  utp: false,
  maxConns: 55
});

const sessions = new Map();

client.on("error", (error) => {
  console.error("[torrent] client error", error.message || error);
});

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function isMagnetUri(value) {
  return typeof value === "string" && /^magnet:\?/i.test(value.trim());
}

function enrichMagnetUri(magnetUri) {
  let result = magnetUri.trim();
  for (const tracker of DEFAULT_TRACKERS) {
    const encoded = encodeURIComponent(tracker);
    if (result.includes(encoded) || result.includes(tracker)) continue;
    result += `&tr=${encoded}`;
  }
  return result;
}

function mimeFromName(name) {
  return guessMimeFromName(name);
}

function needsTailMetadata(name) {
  const ext = path.extname(name || "").toLowerCase();
  return ext === ".mp4" || ext === ".m4v" || ext === ".mov";
}

function formatFiles(torrent) {
  return torrent.files.map((file, index) => ({
    index,
    name: file.name,
    path: file.path,
    length: file.length,
    isVideo: isVideoFileName(file.name)
  }));
}

function arePiecesComplete(torrent, from, to) {
  if (!torrent?.bitfield) return false;
  for (let i = from; i <= to; i += 1) {
    if (!torrent.bitfield.get(i)) return false;
  }
  return true;
}

function prioritizeStreaming(torrent, file) {
  // 先取消整包乱下，只拉选中文件；并优先头尾分片（mp4 常见 moov 在尾部）
  torrent.files.forEach((item) => {
    if (item === file) {
      item.select(1);
    } else {
      item.deselect();
    }
  });

  const pieceLength = torrent.pieceLength || 256 * 1024;
  const start = file._startPiece;
  const end = file._endPiece;
  const headCount = Math.max(1, Math.ceil(HEAD_PRIORITY_BYTES / pieceLength));
  const tailCount = Math.max(1, Math.ceil(TAIL_PRIORITY_BYTES / pieceLength));

  torrent.critical(start, Math.min(start + headCount - 1, end));
  if (end > start) {
    torrent.critical(Math.max(end - tailCount + 1, start), end);
  }
}

function getSelectedFile(session) {
  if (session.selectedIndex == null || !session.torrent?.files) return null;
  return session.torrent.files[session.selectedIndex] || null;
}

function isStreamReady(session) {
  const file = getSelectedFile(session);
  const torrent = session.torrent;
  if (!file || !torrent?.ready || !torrent.bitfield) return false;
  if (file.done) return true;
  if (file.downloaded < 128 * 1024) return false;

  const pieceLength = torrent.pieceLength || 256 * 1024;
  const start = file._startPiece;
  const end = file._endPiece;
  const headCount = Math.max(1, Math.ceil((1024 * 1024) / pieceLength));
  const headReady = arePiecesComplete(
    torrent,
    start,
    Math.min(start + headCount - 1, end)
  );

  if (!needsTailMetadata(file.name)) {
    return headReady || file.progress >= 0.03;
  }

  const tailCount = Math.max(1, Math.ceil((768 * 1024) / pieceLength));
  const tailReady = arePiecesComplete(
    torrent,
    Math.max(end - tailCount + 1, start),
    end
  );
  return headReady && tailReady;
}

function getPlayableDto(session) {
  const playable = session.playable;
  if (!playable) {
    return {
      playableStatus: "idle",
      playableError: null,
      playUrl: null,
      playContentType: null
    };
  }
  return {
    playableStatus: playable.status,
    playableError: playable.error || null,
    playUrl: playable.url || null,
    playContentType: playable.type || null
  };
}

function getProgress(session) {
  const torrent = session.torrent;
  const file = getSelectedFile(session);
  const streamReady = isStreamReady(session);
  const selectedName = file?.name || "";

  return {
    status: session.status,
    error: session.error || null,
    resolvePhase: session.resolvePhase || null,
    resolveMode: session.resolveMode || null,
    infoHash: session.infoHash || torrent?.infoHash || null,
    progress: torrent?.progress || 0,
    downloadSpeed: torrent?.downloadSpeed || 0,
    uploadSpeed: torrent?.uploadSpeed || 0,
    numPeers: torrent?.numPeers || 0,
    downloaded: torrent?.downloaded || 0,
    length: torrent?.length || 0,
    timeRemaining: torrent?.timeRemaining || 0,
    ready: Boolean(torrent?.ready),
    done: Boolean(file?.done || torrent?.done),
    fileDownloaded: file?.downloaded || 0,
    fileLength: file?.length || 0,
    fileProgress: file?.progress || 0,
    streamReady,
    // 原始封装未必能被 Expo/浏览器直接播（尤其 mkv）
    directPlayable: isProgressivePlayableName(selectedName) && streamReady,
    selectedIndex: session.selectedIndex,
    ...getPlayableDto(session)
  };
}

function toSessionDto(session) {
  const ready = session.status === "ready";
  const playable = getPlayableDto(session);
  return {
    sessionId: session.id,
    magnetUri: session.magnetUri,
    status: session.status,
    error: session.error || null,
    name: ready ? session.torrent?.name || null : null,
    infoHash: session.torrent?.infoHash || null,
    files: ready ? session.files : [],
    selectedIndex: session.selectedIndex,
    streamUrl:
      ready && session.selectedIndex != null
        ? `/api/torrents/${session.id}/stream`
        : null,
    downloadUrl:
      ready && session.selectedIndex != null
        ? `/api/torrents/${session.id}/download`
        : null,
    playUrl: playable.playUrl,
    playContentType: playable.playContentType,
    progress: getProgress(session)
  };
}

function resolveSelectedFilePath(session, file) {
  return path.join(session.downloadPath, file.path);
}

function bindFileDoneAutoPrepare(session, file) {
  if (!file || file._autoPrepareBound) return;
  file._autoPrepareBound = true;

  const kick = () => {
    if (session.selectedIndex == null) return;
    const selected = session.torrent.files[session.selectedIndex];
    if (selected !== file) return;
    preparePlayable(session.id).catch((error) => {
      console.warn("[torrent] auto prepare failed", error.message || error);
    });
  };

  if (file.done) {
    setTimeout(kick, 300);
    return;
  }

  file.once("done", kick);
}

function touch(session) {
  session.lastAccess = Date.now();
}

function destroySession(sessionId, { removeData = true } = {}) {
  const session = sessions.get(sessionId);
  if (!session) return;

  if (session.metadataTimer) {
    clearTimeout(session.metadataTimer);
    session.metadataTimer = null;
  }

  sessions.delete(sessionId);

  if (session.torrent) {
    try {
      session.torrent.destroy({ destroyStore: removeData });
    } catch (error) {
      console.warn("[torrent] destroy failed", error.message || error);
    }
  }

  if (removeData && session.downloadPath) {
    fs.rm(session.downloadPath, { recursive: true, force: true }, () => undefined);
  }
}

function cleanupExpiredSessions() {
  const now = Date.now();
  for (const [id, session] of sessions.entries()) {
    if (now - session.lastAccess > SESSION_TTL_MS) {
      destroySession(id);
    }
  }
}

setInterval(cleanupExpiredSessions, 5 * 60 * 1000).unref?.();

function findExistingByMagnet(magnetUri) {
  const normalized = magnetUri.trim();
  const enriched = enrichMagnetUri(normalized);
  const hashMatch = /btih:([a-z0-9]+)/i.exec(normalized);
  const hash = hashMatch ? hashMatch[1].toLowerCase() : null;

  for (const session of sessions.values()) {
    if (session.magnetUri === normalized || session.enrichedMagnet === enriched) {
      return session;
    }
    if (hash && session.infoHash && session.infoHash === hash) {
      return session;
    }
    // base32 vs hex 可能不同写法，交给已解析的 infoHash 比较更稳
    if (hash && session.infoHash && session.infoHash.length === 40 && hash.length === 40) {
      if (session.infoHash === hash) return session;
    }
  }
  return null;
}

function markSessionReady(session) {
  session.status = "ready";
  session.files = formatFiles(session.torrent);
  session.error = null;
  session.resolvePhase = "ready";
  if (session.metadataTimer) {
    clearTimeout(session.metadataTimer);
    session.metadataTimer = null;
  }
}

function startMetadataTimeout(session) {
  if (session.metadataTimer) {
    clearTimeout(session.metadataTimer);
  }
  session.metadataTimer = setTimeout(() => {
    if (session.status !== "resolving") return;
    session.status = "error";
    session.resolvePhase = "error";
    session.error =
      "解析超时：种子缓存与 DHT 都未拿到元数据。请点「强制重新解析」，或换一条带 Tracker 的完整磁链";
    console.warn(
      "[torrent] metadata timeout",
      session.id,
      `mode=${session.resolveMode} peers=${session.torrent?.numPeers || 0}`
    );
  }, METADATA_TIMEOUT_MS);
}

function attachTorrentInput(session, addInput, announce = DEFAULT_TRACKERS) {
  // 清掉同 infoHash 残留
  try {
    if (session.infoHash) {
      const leftover = client.get(session.infoHash);
      if (leftover) leftover.destroy({ destroyStore: true });
    }
  } catch {
    // ignore
  }

  let torrent;
  try {
    torrent = client.add(addInput, {
      path: session.downloadPath,
      deselect: true,
      strategy: "sequential",
      announce
    });
  } catch (error) {
    console.warn("[torrent] add retry after destroy leftover", error.message || error);
    try {
      const leftover = client.get(addInput);
      if (leftover) leftover.destroy({ destroyStore: true });
    } catch {
      // ignore
    }
    torrent = client.add(addInput, {
      path: session.downloadPath,
      deselect: true,
      strategy: "sequential",
      announce
    });
  }

  session.torrent = torrent;

  torrent.on("metadata", () => {
    console.log(
      `[torrent] metadata ${session.id} mode=${session.resolveMode} peers=${torrent.numPeers}`
    );
  });

  torrent.on("ready", () => {
    if (session.status === "error") return;
    markSessionReady(session);
    console.log(
      `[torrent] ready ${session.id} mode=${session.resolveMode} files=${session.files.length} name=${torrent.name} peers=${torrent.numPeers}`
    );
  });

  torrent.on("error", (error) => {
    session.status = "error";
    session.resolvePhase = "error";
    session.error = error.message || "磁力任务失败";
    console.error("[torrent] torrent error", session.id, session.error);
  });

  torrent.on("warning", (warning) => {
    const msg = warning?.message || String(warning);
    if (!session._warnedTrackers) session._warnedTrackers = new Set();
    const key = msg.slice(0, 80);
    if (session._warnedTrackers.has(key)) return;
    session._warnedTrackers.add(key);
    console.warn("[torrent] tracker warning", session.id, msg);
  });

  // torrent-file 模式通常立刻 ready；magnet 才需要长超时
  if (session.resolveMode === "magnet") {
    startMetadataTimeout(session);
  } else {
    startMetadataTimeout(session);
  }
}

async function bootstrapSession(session, magnetUri) {
  try {
    session.resolvePhase = "fetching-torrent";
    const parsed = await parseMagnet(magnetUri);
    session.infoHash = String(parsed.infoHash).toLowerCase();
    session.enrichedMagnet = enrichMagnetUri(magnetUri);
    console.log(
      `[torrent] bootstrap ${session.id} infoHash=${session.infoHash} cache+dht parallel`
    );

    let cacheApplied = false;

    const applyTorrentFile = (buffer, announce) => {
      if (cacheApplied || session.status === "ready" || session.status === "error") {
        return;
      }
      cacheApplied = true;

      // 若已开磁链任务，先停掉再加载完整 .torrent（同 infoHash 不能双开）
      if (session.torrent) {
        try {
          session.torrent.destroy({ destroyStore: false });
        } catch {
          // ignore
        }
        session.torrent = null;
      }

      try {
        fs.writeFileSync(path.join(session.downloadPath, "source.torrent"), buffer);
      } catch {
        // ignore
      }

      session.resolveMode = "torrent-file";
      session.resolvePhase = "adding-torrent-file";
      console.log(`[torrent] apply torrent-file ${session.id}`);
      attachTorrentInput(session, buffer, announce);
    };

    const cachePromise = fetchTorrentByInfoHash(session.infoHash)
      .then((cached) => {
        if (!cached) return;
        applyTorrentFile(cached.buffer, [
          ...(cached.parsed.announce || []),
          ...DEFAULT_TRACKERS
        ]);
      })
      .catch((error) => {
        console.warn("[torrent] cache resolve failed", error.message || error);
      });

    // 不等缓存全部结束：3 秒后并行开 DHT，避免国内 Tracker 全超时还干等
    await sleep(CACHE_WAIT_BEFORE_DHT_MS);

    if (
      !cacheApplied &&
      session.status !== "ready" &&
      session.status !== "error" &&
      !session.torrent
    ) {
      session.resolveMode = "magnet";
      session.resolvePhase = "dht-magnet";
      console.log(`[torrent] start magnet fallback ${session.id}`);
      attachTorrentInput(session, session.enrichedMagnet, DEFAULT_TRACKERS);
    }

    await cachePromise;

    // 缓存与 DHT 都没挂上任务时，最后兜底再开一次磁链
    if (
      !session.torrent &&
      session.status !== "ready" &&
      session.status !== "error"
    ) {
      session.resolveMode = "magnet";
      session.resolvePhase = "dht-magnet";
      attachTorrentInput(session, session.enrichedMagnet, DEFAULT_TRACKERS);
    }
  } catch (error) {
    session.status = "error";
    session.resolvePhase = "error";
    session.error = error.message || "解析磁力链接失败";
    console.error("[torrent] bootstrap failed", session.id, session.error);
  }
}

/**
 * 立即返回 resolving；后台先拉 .torrent 缓存，失败再走 DHT 磁链。
 * 也可直接带 torrentFileBase64，跳过一切元数据发现。
 * @param {{ force?: boolean, torrentFileBase64?: string }} [options]
 */
export function createSession(magnetUri, options = {}) {
  const hasTorrentFile = Boolean(options.torrentFileBase64);
  if (!hasTorrentFile && !isMagnetUri(magnetUri)) {
    const error = new Error("请输入有效的磁力链接（以 magnet:? 开头），或上传 .torrent 文件");
    error.status = 400;
    throw error;
  }

  cleanupExpiredSessions();

  const force = Boolean(options.force);
  const existing = magnetUri ? findExistingByMagnet(magnetUri) : null;

  // 解析中直接复用，绝不销毁（上传新 torrent 文件时除外）
  if (existing?.status === "resolving" && !force && !hasTorrentFile) {
    touch(existing);
    console.log(
      `[torrent] reuse resolving ${existing.id} phase=${existing.resolvePhase} age=${Date.now() - existing.createdAt}ms`
    );
    return toSessionDto(existing);
  }

  if (existing?.status === "ready" && existing.torrent?.ready && !force && !hasTorrentFile) {
    touch(existing);
    return toSessionDto(existing);
  }

  if (existing) {
    console.warn("[torrent] replace session", existing.id, existing.status, { force });
    destroySession(existing.id);
  }

  if (sessions.size >= MAX_SESSIONS) {
    const oldest = [...sessions.values()].sort(
      (a, b) => a.lastAccess - b.lastAccess
    )[0];
    if (oldest) destroySession(oldest.id);
  }

  const sessionId = crypto.randomUUID();
  const downloadPath = path.join(env.mediaRoot, "torrents", sessionId);
  ensureDir(downloadPath);

  const session = {
    id: sessionId,
    magnetUri: magnetUri ? magnetUri.trim() : "",
    enrichedMagnet: magnetUri ? enrichMagnetUri(magnetUri) : "",
    infoHash: null,
    resolveMode: null,
    resolvePhase: "queued",
    torrent: null,
    downloadPath,
    files: [],
    selectedIndex: null,
    playable: null,
    status: "resolving",
    error: null,
    metadataTimer: null,
    _warnedTrackers: new Set(),
    createdAt: Date.now(),
    lastAccess: Date.now()
  };
  sessions.set(sessionId, session);

  if (hasTorrentFile) {
    bootstrapFromTorrentFile(session, options.torrentFileBase64);
  } else {
    bootstrapSession(session, magnetUri.trim());
  }

  console.log(`[torrent] created resolving ${sessionId}`);
  return toSessionDto(session);
}

async function bootstrapFromTorrentFile(session, torrentFileBase64) {
  try {
    session.resolvePhase = "adding-torrent-file";
    session.resolveMode = "torrent-upload";
    const raw = String(torrentFileBase64 || "").replace(/^data:.*?;base64,/, "");
    const buffer = Buffer.from(raw, "base64");
    if (!buffer.length) {
      throw new Error("torrent 文件为空");
    }

    const parsed = await parseTorrent(buffer);
    session.infoHash = String(parsed.infoHash).toLowerCase();
    if (!session.magnetUri) {
      session.magnetUri = `magnet:?xt=urn:btih:${session.infoHash}`;
      session.enrichedMagnet = enrichMagnetUri(session.magnetUri);
    }

    fs.writeFileSync(path.join(session.downloadPath, "source.torrent"), buffer);
    attachTorrentInput(session, buffer, [
      ...(parsed.announce || []),
      ...DEFAULT_TRACKERS
    ]);
  } catch (error) {
    session.status = "error";
    session.resolvePhase = "error";
    session.error = error.message || "无效的 torrent 文件";
    console.error("[torrent] upload bootstrap failed", session.id, session.error);
  }
}

export function getSession(sessionId) {
  const session = sessions.get(sessionId);
  if (!session) {
    const error = new Error("会话不存在或已过期");
    error.status = 404;
    throw error;
  }
  touch(session);
  return session;
}

export function getSessionDto(sessionId) {
  return toSessionDto(getSession(sessionId));
}

export function selectFile(sessionId, fileIndex) {
  const session = getSession(sessionId);

  if (session.status === "resolving") {
    const error = new Error("仍在解析元数据，请稍后再选文件");
    error.status = 409;
    throw error;
  }
  if (session.status === "error") {
    const error = new Error(session.error || "磁力任务已失败");
    error.status = 400;
    throw error;
  }

  const index = Number(fileIndex);
  if (!Number.isInteger(index) || index < 0 || index >= session.files.length) {
    const error = new Error("无效的文件索引");
    error.status = 400;
    throw error;
  }

  session.selectedIndex = index;
  session.playable = null;
  const file = session.torrent.files[index];

  try {
    prioritizeStreaming(session.torrent, file);
  } catch (error) {
    console.warn("[torrent] prioritize failed", error.message || error);
  }

  bindFileDoneAutoPrepare(session, file);

  return toSessionDto(session);
}

/**
 * 文件下完后转码/remux，生成 Expo 与浏览器可播地址。
 */
export async function preparePlayable(sessionId) {
  const session = getSession(sessionId);
  if (session.status !== "ready") {
    const error = new Error(session.error || "种子尚未就绪");
    error.status = 409;
    throw error;
  }

  const file = getSelectedFile(session);
  if (!file) {
    const error = new Error("请先选择要播放的文件");
    error.status = 400;
    throw error;
  }

  if (session.playable?.status === "ready" && session.playable.url) {
    return toSessionDto(session);
  }
  if (session.playable?.status === "processing") {
    return toSessionDto(session);
  }

  if (!file.done) {
    prioritizeStreaming(session.torrent, file);
    const error = new Error(
      `文件尚未下完（${Math.round((file.progress || 0) * 100)}%），请先等待下载完成再转码播放`
    );
    error.status = 409;
    throw error;
  }

  const inputPath = resolveSelectedFilePath(session, file);
  if (!fs.existsSync(inputPath)) {
    const error = new Error("本地缓存文件不存在，请重新选择文件并等待下载完成");
    error.status = 404;
    throw error;
  }

  const outputDir = path.join(session.downloadPath, "_playable");
  session.playable = {
    status: "processing",
    error: null,
    url: null,
    type: null
  };

  try {
    const result = await buildPlayableFromFile(inputPath, outputDir, file.name);
    const url = `/media/torrents/${session.id}/_playable/${result.relativeFile}`;
    session.playable = {
      status: "ready",
      error: null,
      url,
      type: result.type,
      codecs: result.codecs
    };
    console.log(
      `[torrent] playable ready ${session.id} type=${result.type} url=${url}`
    );
    return toSessionDto(session);
  } catch (error) {
    session.playable = {
      status: "error",
      error: error.message || "转码失败",
      url: null,
      type: null
    };
    const err = new Error(session.playable.error);
    err.status = 500;
    throw err;
  }
}

export function getSessionProgress(sessionId) {
  const session = getSession(sessionId);
  return {
    sessionId: session.id,
    ...getProgress(session)
  };
}

function parseRange(rangeHeader, size) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(String(rangeHeader || "").trim());
  if (!match) return null;

  let start = match[1] === "" ? null : Number(match[1]);
  let end = match[2] === "" ? null : Number(match[2]);

  if (start == null && end == null) return null;
  if (Number.isNaN(start) || Number.isNaN(end)) return null;

  if (start == null) {
    const suffix = end;
    if (suffix <= 0) return null;
    start = Math.max(size - suffix, 0);
    end = size - 1;
  } else if (end == null) {
    // 播放器常见 open-ended range：限制单次窗口，避免一次拉整文件导致卡死
    end = Math.min(size - 1, start + 1024 * 1024 - 1);
  }

  if (start < 0 || end < start || start >= size) return null;
  end = Math.min(end, size - 1);
  return { start, end };
}

function pipeWithIdleTimeout(stream, req, res, idleMs = STREAM_IDLE_TIMEOUT_MS) {
  let idleTimer = null;

  const armIdle = () => {
    if (idleTimer) clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      const error = new Error("传输超时：长时间无数据，可能没有可用 Peers");
      stream.destroy(error);
      if (!res.headersSent) {
        res.status(504).json({ code: 504, message: error.message });
      } else {
        res.destroy(error);
      }
    }, idleMs);
  };

  armIdle();

  stream.on("data", () => {
    armIdle();
  });

  const cleanup = () => {
    if (idleTimer) clearTimeout(idleTimer);
  };

  stream.on("error", (error) => {
    cleanup();
    console.error("[torrent] stream error", error.message || error);
    if (!res.headersSent) {
      res.status(500).json({
        code: 500,
        message: error.message || "读取种子数据失败"
      });
    } else {
      res.destroy(error);
    }
  });

  stream.on("end", cleanup);
  stream.on("close", cleanup);
  req.on("close", () => {
    cleanup();
    stream.destroy();
  });

  stream.pipe(res);
}

export function streamSelectedFile(sessionId, req, res) {
  const session = getSession(sessionId);
  if (session.status !== "ready") {
    return res.status(409).json({
      code: 409,
      message: session.error || "种子尚未就绪"
    });
  }
  if (session.selectedIndex == null) {
    return res.status(400).json({ code: 400, message: "请先选择要播放的文件" });
  }

  const file = session.torrent.files[session.selectedIndex];
  prioritizeStreaming(session.torrent, file);

  // 未就绪时直接告诉播放器，避免 createReadStream 永久挂起造成“一直缓冲”
  if (!isStreamReady(session) && !file.done) {
    return res.status(425).json({
      code: 425,
      message: "缓冲不足：正在优先下载文件头/尾，请稍候再播",
      data: getProgress(session)
    });
  }

  const contentType = mimeFromName(file.name);
  const size = file.length;

  res.setHeader("Accept-Ranges", "bytes");
  res.setHeader("Content-Type", contentType);
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Cache-Control", "no-store");

  const range = parseRange(req.headers.range, size);

  if (range) {
    res.status(206);
    res.setHeader("Content-Range", `bytes ${range.start}-${range.end}/${size}`);
    res.setHeader("Content-Length", range.end - range.start + 1);
    const stream = file.createReadStream({ start: range.start, end: range.end });
    return pipeWithIdleTimeout(stream, req, res);
  }

  res.status(200);
  res.setHeader("Content-Length", size);
  const stream = file.createReadStream();
  return pipeWithIdleTimeout(stream, req, res);
}

export function downloadSelectedFile(sessionId, req, res) {
  const session = getSession(sessionId);
  if (session.status !== "ready") {
    return res.status(409).json({
      code: 409,
      message: session.error || "种子尚未就绪"
    });
  }
  if (session.selectedIndex == null) {
    return res.status(400).json({ code: 400, message: "请先选择要下载的文件" });
  }

  const file = session.torrent.files[session.selectedIndex];
  prioritizeStreaming(session.torrent, file);

  // 下载不再依赖 streamReady；只要有 peer 或已有进度就可以开始
  if (
    !file.done &&
    file.progress < 0.001 &&
    (session.torrent.numPeers || 0) === 0
  ) {
    return res.status(409).json({
      code: 409,
      message: "当前没有 Peers，无法下载。请稍候或更换有源磁链",
      data: getProgress(session)
    });
  }

  const filename = path.basename(file.name);
  res.setHeader("Content-Type", mimeFromName(file.name));
  res.setHeader(
    "Content-Disposition",
    `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`
  );
  res.setHeader("Content-Length", file.length);
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Cache-Control", "no-store");

  const stream = file.createReadStream();
  return pipeWithIdleTimeout(stream, req, res, 120_000);
}

export async function saveSelectedToLocal(sessionId) {
  const session = getSession(sessionId);
  if (session.status !== "ready") {
    const error = new Error(session.error || "种子尚未就绪");
    error.status = 409;
    throw error;
  }
  if (session.selectedIndex == null) {
    const error = new Error("请先选择要保存的文件");
    error.status = 400;
    throw error;
  }

  const file = session.torrent.files[session.selectedIndex];
  prioritizeStreaming(session.torrent, file);

  if (!file.done) {
    if ((session.torrent.numPeers || 0) === 0 && file.progress < 0.01) {
      const error = new Error("当前没有 Peers，无法保存到本地");
      error.status = 409;
      throw error;
    }

    await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(
          Object.assign(
            new Error("保存超时：文件尚未下完，请保持页面打开等待进度后再试"),
            { status: 408 }
          )
        );
      }, 10 * 60 * 1000);

      const onDone = () => {
        clearTimeout(timeout);
        resolve();
      };

      if (file.done) {
        clearTimeout(timeout);
        resolve();
        return;
      }

      file.once("done", onDone);
    });
  }

  const filename = path.basename(file.name);
  const downloadsDir = path.join(env.mediaRoot, "downloads");
  ensureDir(downloadsDir);

  const safeName = filename.replace(/[<>:"/\\|?*\u0000-\u001f]/g, "_");
  const destPath = path.join(downloadsDir, safeName);

  await new Promise((resolve, reject) => {
    const writeStream = fs.createWriteStream(destPath);
    const readStream = file.createReadStream();
    readStream.on("error", reject);
    writeStream.on("error", reject);
    writeStream.on("finish", resolve);
    readStream.pipe(writeStream);
  });

  return {
    filename: safeName,
    localPath: destPath,
    mediaUrl: `/media/downloads/${encodeURIComponent(safeName)}`,
    size: file.length
  };
}

export function removeSession(sessionId) {
  if (!sessions.has(sessionId)) {
    const error = new Error("会话不存在或已过期");
    error.status = 404;
    throw error;
  }
  destroySession(sessionId);
  return { removed: true };
}
