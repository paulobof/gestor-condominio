import axios, { AxiosError, AxiosInstance, InternalAxiosRequestConfig } from 'axios';
import type { LoginResponse } from '@/features/auth/api/authApi';

type RefreshedSession = LoginResponse;

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? '/api';

let accessToken: string | null = null;
let refreshPromise: Promise<RefreshedSession> | null = null;
let onUnauthorized: (() => void) | null = null;

export function setAccessToken(token: string | null) {
  accessToken = token;
}

export function setUnauthorizedHandler(handler: () => void) {
  onUnauthorized = handler;
}

export const api: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' },
});

api.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
  return config;
});

api.interceptors.response.use(
  (r) => r,
  async (error: AxiosError) => {
    const original = error.config as InternalAxiosRequestConfig & { _retried?: boolean };
    if (
      error.response?.status === 401 &&
      !original?._retried &&
      !original.url?.includes('/auth/refresh') &&
      !original.url?.includes('/auth/login')
    ) {
      original._retried = true;
      try {
        const { accessToken: newToken } = await refreshSession();
        if (newToken) {
          original.headers.Authorization = `Bearer ${newToken}`;
          return api.request(original);
        }
      } catch {
        // fall through
      }
      if (onUnauthorized) onUnauthorized();
    }
    return Promise.reject(error);
  }
);

/** Espera a resposta da outra aba gravar o cookie novo antes de repetir. */
const ROTATED_RETRY_DELAY_MS = 500;

async function postRefresh(): Promise<RefreshedSession> {
  const send = () =>
    axios.post<RefreshedSession>(`${API_BASE_URL}/auth/refresh`, {}, { withCredentials: true });
  try {
    return (await send()).data;
  } catch (err) {
    const code = (err as AxiosError<{ code?: string }>).response?.data?.code;
    if (code !== 'SESSION_ROTATED') throw err;
    await new Promise((resolve) => setTimeout(resolve, ROTATED_RETRY_DELAY_MS));
    return (await send()).data;
  }
}

/**
 * Renova a sessão pelo cookie. Uma chamada por vez nesta aba; se outra aba renovou no mesmo
 * instante, repete uma única vez, já com o cookie que ela recebeu.
 */
export function refreshSession(): Promise<RefreshedSession> {
  refreshPromise ??= postRefresh()
    .then((session) => {
      if (session.accessToken) setAccessToken(session.accessToken);
      return session;
    })
    .finally(() => {
      refreshPromise = null;
    });
  return refreshPromise;
}
