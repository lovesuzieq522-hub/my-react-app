import { api } from "./client";

export async function createTorrentSession(
  magnetUri,
  { force = false, torrentFileBase64 = "" } = {}
) {
  const response = await api.post("/api/torrents/sessions", {
    magnetUri,
    force,
    ...(torrentFileBase64 ? { torrentFileBase64 } : {})
  });
  return response.data.data;
}

export async function fetchTorrentSession(sessionId) {
  const response = await api.get(`/api/torrents/sessions/${sessionId}`);
  return response.data.data;
}

export async function selectTorrentFile(sessionId, fileIndex) {
  const response = await api.post(`/api/torrents/sessions/${sessionId}/select`, {
    fileIndex
  });
  return response.data.data;
}

export async function fetchTorrentProgress(sessionId) {
  const response = await api.get(`/api/torrents/sessions/${sessionId}/progress`);
  return response.data.data;
}

export async function saveTorrentToServer(sessionId) {
  const response = await api.post(
    `/api/torrents/sessions/${sessionId}/save`,
    null,
    { timeout: 0 }
  );
  return response.data.data;
}

export async function prepareTorrentPlayable(sessionId) {
  const response = await api.post(
    `/api/torrents/sessions/${sessionId}/prepare`,
    null,
    { timeout: 0 }
  );
  return response.data.data;
}

export async function deleteTorrentSession(sessionId) {
  const response = await api.delete(`/api/torrents/sessions/${sessionId}`);
  return response.data.data;
}
