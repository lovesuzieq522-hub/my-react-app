import axios from "axios";
import { API_BASE_URL } from "../config/apiConfig";
import { clearAuthSession } from "./authSession";
import { getAccessToken, setAccessToken } from "./tokenStore";

export const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true
});

let refreshPromise = null;

api.interceptors.request.use((config) => {
  const token = getAccessToken();

  // Access Token 只放在内存中，每次请求前动态塞进 Authorization。
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    const status = error.response?.status;
    const isAuthRequest = originalRequest?.url?.startsWith("/api/auth");

    if (status !== 401 || originalRequest?._retry || isAuthRequest) {
      return Promise.reject(error);
    }

    originalRequest._retry = true;

    try {
      // 多个请求同时 401 时，只发起一次刷新请求。
      refreshPromise =
        refreshPromise ||
        api.post("/api/auth/refresh").then((response) => response.data.data.accessToken);

      const newAccessToken = await refreshPromise;
      setAccessToken(newAccessToken);
      originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
      return api(originalRequest);
    } catch (refreshError) {
      clearAuthSession();
      return Promise.reject(refreshError);
    } finally {
      refreshPromise = null;
    }
  }
);

