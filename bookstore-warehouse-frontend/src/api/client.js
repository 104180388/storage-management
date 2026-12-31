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
      const sentAuthHeader =
        originalRequest.headers?.get?.('Authorization') ?? originalRequest.headers?.Authorization;
      const stored = getStoredAuth();

      // If another parallel call or tab already rotated the token, retry immediately with the fresh accessToken.
      if (sentAuthHeader && stored?.accessToken && sentAuthHeader !== `Bearer ${stored.accessToken}`) {
        originalRequest._retry = true;
        originalRequest.headers.Authorization = `Bearer ${stored.accessToken}`;
        return apiClient(originalRequest);
      }

      if (!stored?.refreshToken) {
        setStoredAuth(null);
        window.dispatchEvent(new Event('bwms:auth-expired'));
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

      const usedRefreshToken = stored.refreshToken;
      isRefreshing = true;

      try {
        const res = await axios.post(
          `${API_BASE_URL}/auth/refresh`,
          { refreshToken: usedRefreshToken },
          { timeout: 15000 }
        );
        const newAuth = res.data?.data;
        if (!newAuth?.accessToken) {
          throw new Error('Refresh response missing token');
        }

        // Guard against logout or re-login while the refresh request was in-flight.
        if (getStoredAuth()?.refreshToken !== usedRefreshToken) {
          const aborted = new Error('Session changed during token refresh');
          flushQueue(aborted, null);
          return Promise.reject(aborted);
        }

        setStoredAuth(newAuth);
        window.dispatchEvent(new CustomEvent('bwms:auth-refreshed', { detail: newAuth }));
        flushQueue(null, newAuth.accessToken);
        originalRequest.headers.Authorization = `Bearer ${newAuth.accessToken}`;
        return apiClient(originalRequest);
      } catch (refreshError) {
        const latest = getStoredAuth();

        // Another tab won the refresh-token rotation race: retry with its fresh access token instead of logging out.
        if (latest?.refreshToken && latest.refreshToken !== usedRefreshToken && latest.accessToken) {
          window.dispatchEvent(new CustomEvent('bwms:auth-refreshed', { detail: latest }));
          flushQueue(null, latest.accessToken);
          originalRequest.headers.Authorization = `Bearer ${latest.accessToken}`;
          return apiClient(originalRequest);
        }

        flushQueue(refreshError, null);
        if (latest?.refreshToken === usedRefreshToken) {
          setStoredAuth(null);
          window.dispatchEvent(new Event('bwms:auth-expired'));
        }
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
