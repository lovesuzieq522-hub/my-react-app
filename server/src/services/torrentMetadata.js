import parseTorrent from "parse-torrent";

const FETCH_TIMEOUT_MS = 10_000;
const CACHE_WAIT_BEFORE_DHT_MS = 3_000;
const CACHE_TOTAL_MS = 20_000;

function buildTorrentUrls(infoHashHex) {
  const hex = String(infoHashHex || "").toLowerCase();
  const HEX = hex.toUpperCase();
  return [
    `https://itorrents.org/torrent/${HEX}.torrent`,
    `http://itorrents.org/torrent/${HEX}.torrent`,
    `https://itorrents.org/torrent/${hex}.torrent`,
    `http://itorrents.org/torrent/${hex}.torrent`,
    `https://torrage.info/torrent.php?h=${HEX}`,
    `https://btcache.me/torrent/${hex}`,
    `https://watercache.nanoha.org/torrent/${hex}.torrent`,
    `https://asnet.pw/torrent/${HEX}.torrent`,
    `http://torrent-cache.bitcomet.net:4080/get_torrent?hash=${hex}`,
    `https://btdig.com/torrent/${HEX}.torrent`
  ];
}

async function fetchArrayBuffer(url, timeoutMs = FETCH_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      redirect: "follow",
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 rn-node-home-app/1.0",
        Accept: "application/x-bittorrent,application/octet-stream,*/*",
        Referer: "https://itorrents.org/"
      }
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const buffer = Buffer.from(await response.arrayBuffer());
    if (!buffer.length || buffer.length < 16) {
      throw new Error("empty body");
    }
    const head = buffer.subarray(0, 20).toString("utf8").toLowerCase();
    if (head.includes("<!doctype") || head.includes("<html") || head.includes("<?xml")) {
      throw new Error("html response");
    }
    return buffer;
  } finally {
    clearTimeout(timer);
  }
}

async function validateTorrentBuffer(buffer, expectedInfoHash) {
  const parsed = await parseTorrent(buffer);
  if (!parsed?.infoHash) {
    throw new Error("invalid torrent");
  }
  if (
    expectedInfoHash &&
    String(parsed.infoHash).toLowerCase() !== String(expectedInfoHash).toLowerCase()
  ) {
    throw new Error(
      `infoHash mismatch got=${parsed.infoHash} expect=${expectedInfoHash}`
    );
  }
  return { buffer, parsed };
}

export async function fetchTorrentByInfoHash(infoHashHex) {
  const urls = buildTorrentUrls(infoHashHex);
  const startedAt = Date.now();

  return await new Promise((resolve) => {
    let remaining = urls.length;
    let settled = false;

    const finish = (result) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };

    const budgetTimer = setTimeout(() => finish(null), CACHE_TOTAL_MS);

    for (const url of urls) {
      fetchArrayBuffer(url)
        .then((buffer) => validateTorrentBuffer(buffer, infoHashHex))
        .then((result) => {
          if (settled) return;
          clearTimeout(budgetTimer);
          console.log(
            `[torrent-meta] hit ${url} in ${Date.now() - startedAt}ms size=${result.buffer.length}`
          );
          finish(result);
        })
        .catch((error) => {
          remaining -= 1;
          console.warn(`[torrent-meta] miss ${url} -> ${error.message || error}`);
          if (remaining <= 0) {
            clearTimeout(budgetTimer);
            finish(null);
          }
        });
    }
  });
}

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export { CACHE_WAIT_BEFORE_DHT_MS };

export async function parseMagnet(magnetUri) {
  const parsed = await parseTorrent(String(magnetUri || "").trim());
  if (!parsed?.infoHash) {
    const error = new Error("无法从磁力链接解析 infoHash");
    error.status = 400;
    throw error;
  }
  return parsed;
}

export async function resolveMagnetInput(magnetUri, trackers = []) {
  const parsedMagnet = await parseMagnet(magnetUri);
  const infoHash = String(parsedMagnet.infoHash).toLowerCase();
  const cached = await fetchTorrentByInfoHash(infoHash);

  if (cached) {
    return {
      mode: "torrent-file",
      infoHash,
      addInput: cached.buffer,
      nameHint: cached.parsed.name || null,
      announce: [...(cached.parsed.announce || []), ...trackers]
    };
  }

  let enriched = String(magnetUri).trim();
  for (const tracker of trackers) {
    const encoded = encodeURIComponent(tracker);
    if (!enriched.includes(encoded) && !enriched.includes(tracker)) {
      enriched += `&tr=${encoded}`;
    }
  }

  return {
    mode: "magnet",
    infoHash,
    addInput: enriched,
    nameHint: parsedMagnet.name || null,
    announce: trackers
  };
}
