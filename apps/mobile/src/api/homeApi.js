import { api } from "./client";

export async function fetchHomeEntries() {
  const response = await api.get("/api/home/entries");
  return response.data.data;
}

export async function createHomeModule(moduleData) {
  const response = await api.post("/api/modules", moduleData);
  return response.data.data;
}

