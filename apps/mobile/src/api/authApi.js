import { api } from "./client";
import { clearAuthSession, persistAuthSession } from "./authSession";

function saveAuthPayload(payload) {
  persistAuthSession(payload);
  return payload.user;
}

export async function register(identifier, password, username) {
  const response = await api.post("/api/auth/register", {
    identifier,
    password,
    username
  });
  return saveAuthPayload(response.data.data);
}

export async function login(identifier, password) {
  const response = await api.post("/api/auth/login", { identifier, password });
  return saveAuthPayload(response.data.data);
}

export async function refreshSession() {
  const response = await api.post("/api/auth/refresh");
  return saveAuthPayload(response.data.data);
}

export async function logout() {
  await api.post("/api/auth/logout");
  clearAuthSession();
}

export async function fetchCurrentUser() {
  const response = await api.get("/api/auth/me");
  return response.data.data;
}
