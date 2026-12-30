import axios from 'axios';

export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080/api/v1';
export const MVC_BASE_URL = import.meta.env.VITE_MVC_BASE_URL || 'http://localhost:8080';

const TOKEN_STORAGE_KEY = 'bwms_auth';

export function getStoredAuth() {
  try {
    const raw = localStorage.getItem(TOKEN_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setStoredAuth(auth) {
  if (!auth) {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  } else {
    localStorage.setItem(TOKEN_STORAGE_KEY, JSON.stringify(auth));
  }
}

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 15000,
});

apiClient.interceptors.request.use((config) => {
  const auth = getStoredAuth();
  if (auth?.accessToken) {
    config.headers.Authorization = `Bearer ${auth.accessToken}`;
  }
  return config;
});

let isRefreshing = false;
let pendingQueue = [];

function flushQueue(error, newAccessToken = null) {
  pendingQueue.forEach(({ resolve, reject }) => {
    if (error) {
      reject(error);
    } else {
      resolve(newAccessToken);
    }
  });
  pendingQueue = [];
}

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    const status = error.response?.status;
    const isAuthPath =
      originalRequest?.url?.includes('/auth/login') ||
      originalRequest?.url?.includes('/auth/refresh') ||
      originalRequest?.url?.includes('/auth/logout');

    if (status === 401 && !originalRequest?._retry && !isAuthPath) {
      const stored = getStoredAuth();
      if (!stored?.refreshToken) {
        setStoredAuth(null);
        window.dispatchEvent(new Event('bwms:unauthorized'));
        return Promise.reject(error);
      }

      originalRequest._retry = true;

      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          pendingQueue.push({ resolve, reject });
        }).then((newToken) => {
          originalRequest.headers.Authorization = `Bearer ${newToken}`;
          return apiClient(originalRequest);
        });
      }

      isRefreshing = true;

      try {
        const res = await axios.post(
          `${API_BASE_URL}/auth/refresh`,
          { refreshToken: stored.refreshToken },
          { timeout: 15000 }
        );
        const newAuth = res.data?.data;
        if (!newAuth?.accessToken) {
          throw new Error('Refresh response missing token');
        }
        setStoredAuth(newAuth);
        window.dispatchEvent(new CustomEvent('bwms:auth-refreshed', { detail: newAuth }));
        flushQueue(null, newAuth.accessToken);
        originalRequest.headers.Authorization = `Bearer ${newAuth.accessToken}`;
        return apiClient(originalRequest);
      } catch (refreshError) {
        flushQueue(refreshError, null);
        setStoredAuth(null);
        window.dispatchEvent(new Event('bwms:unauthorized'));
        return Promise.reject(refreshError);
      } finally {
        isRefreshing = false;
      }
    }

    return Promise.reject(error);
  }
);

export function extractErrorMessage(error, fallback = 'Đã xảy ra lỗi không xác định') {
  const data = error?.response?.data;
  if (data?.errors && typeof data.errors === 'object' && !Array.isArray(data.errors)) {
    const isStockDetails =
      'availableQuantity' in data.errors && 'requestedQuantity' in data.errors;
    if (!isStockDetails) {
      const entries = Object.values(data.errors).filter(Boolean);
      if (entries.length > 0) {
        return `${data.message}: ${entries.join('; ')}`;
      }
    }
  }
  return data?.message || error?.message || fallback;
}

export default apiClient;
