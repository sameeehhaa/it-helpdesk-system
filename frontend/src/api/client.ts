/**
 * Shared Axios instance.
 *
 * - Base URL comes from VITE_API_URL.
 * - The short-lived access token is kept in memory only (never localStorage) and
 *   attached by the request interceptor.
 * - The refresh token lives in an httpOnly cookie; on a 401 the response
 *   interceptor refreshes once (single-flight) and retries the request.
 * - Every failure is converted to an ApiError so callers handle one error type.
 */
import axios, { type AxiosError, type InternalAxiosRequestConfig } from 'axios';
import type { ApiSuccess } from '../types/api';
import type { TokenData } from '../types/user';
import { toApiError } from './errors';

export const API_URL: string = import.meta.env.VITE_API_URL || 'http://localhost:8000/api/v1';

let accessToken: string | null = null;
let sessionExpiredHandler: (() => void) | null = null;
let refreshInFlight: Promise<TokenData> | null = null;

export const tokenStore = {
  get: () => accessToken,
  set: (token: string | null) => {
    accessToken = token;
  },
  clear: () => {
    accessToken = null;
  },
};

/** Called when the session can no longer be renewed (AuthProvider logs the user out). */
export function setSessionExpiredHandler(handler: (() => void) | null): void {
  sessionExpiredHandler = handler;
}

export const apiClient = axios.create({
  baseURL: API_URL,
  timeout: 15000,
  withCredentials: true, // send the httpOnly refresh cookie to /auth endpoints
  headers: {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  },
  // FastAPI expects repeated keys for lists: ?status=open&status=assigned
  paramsSerializer: { indexes: null },
});

const AUTH_PATHS_WITHOUT_RETRY = ['/auth/login', '/auth/register', '/auth/refresh', '/auth/logout'];

interface RetriableConfig extends InternalAxiosRequestConfig {
  _retried?: boolean;
}

/** Exchange the refresh cookie for a new access token. Concurrent callers share one request. */
export function refreshAccessToken(): Promise<TokenData> {
  if (!refreshInFlight) {
    refreshInFlight = apiClient
      .post<ApiSuccess<TokenData>>('/auth/refresh')
      .then((response) => {
        tokenStore.set(response.data.data.access_token);
        return response.data.data;
      })
      .finally(() => {
        refreshInFlight = null;
      });
  }
  return refreshInFlight;
}

apiClient.interceptors.request.use((config) => {
  const token = tokenStore.get();
  if (token) config.headers.set('Authorization', `Bearer ${token}`);
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const config = error.config as RetriableConfig | undefined;
    const isAuthPath = AUTH_PATHS_WITHOUT_RETRY.some((path) => config?.url?.endsWith(path));

    if (error.response?.status === 401 && config && !config._retried && !isAuthPath) {
      config._retried = true;
      try {
        const { access_token } = await refreshAccessToken();
        config.headers.set('Authorization', `Bearer ${access_token}`);
        return apiClient(config);
      } catch {
        tokenStore.clear();
        sessionExpiredHandler?.();
      }
    }
    return Promise.reject(toApiError(error));
  },
);

/** Remove empty values so they are not sent as query parameters. */
export function cleanParams<T extends object>(params: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(params).filter(
      ([, value]) =>
        value !== undefined &&
        value !== null &&
        value !== '' &&
        !(Array.isArray(value) && value.length === 0),
    ),
  ) as Partial<T>;
}
