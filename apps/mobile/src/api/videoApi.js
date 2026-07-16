import { api } from "./client";

export async function fetchVideos({ q = "", page = 1, pageSize = 20 } = {}) {
  const response = await api.get("/api/videos", {
    params: { q, page, pageSize }
  });
  return response.data.data;
}

export async function fetchVideoDetail(id) {
  const response = await api.get(`/api/videos/${id}`);
  return response.data.data;
}
