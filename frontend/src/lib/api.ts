import axios, { AxiosError, AxiosInstance, InternalAxiosRequestConfig } from 'axios';
import { toast } from 'sonner';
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

/** Sem resposta nesse prazo, a chamada desiste em vez de deixar a tela carregando para sempre. */
const TIMEOUT_MS = 25_000;
export const TIMEOUT_MESSAGE = 'O servidor demorou para responder. Tente de novo.';
export const OFFLINE_MESSAGE = 'Sem conexão, tente de novo.';

export const api: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' },
  timeout: TIMEOUT_MS,
  timeoutErrorMessage: TIMEOUT_MESSAGE,
});

/** A chamada não teve resposta do servidor: sem rede ou tempo esgotado (cancelamento não conta). */
export function isConnectionError(err: unknown): boolean {
  return axios.isAxiosError(err) && !err.response && err.code !== AxiosError.ERR_CANCELED;
}

/** A sessão acabou de verdade: o servidor recusou a renovação. Só aí a pessoa é deslogada. */
export function isSessionRejected(err: unknown): boolean {
  const status = axios.isAxiosError(err) ? err.response?.status : undefined;
  return status === 401 || status === 403;
}

/** Um aviso só, mesmo com várias chamadas falhando juntas (o id substitui o anterior). */
function warnConnection(err: unknown) {
  const timedOut =
    axios.isAxiosError(err) &&
    (err.code === AxiosError.ECONNABORTED || err.code === AxiosError.ETIMEDOUT);
  toast.error(timedOut ? TIMEOUT_MESSAGE : OFFLINE_MESSAGE, { id: 'connection' });
}

/** Chamadas em andamento: a atualização do app espera zerar para não perder uma gravação. */
let inFlight = 0;

export function hasPendingRequests(): boolean {
  return inFlight > 0;
}

api.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    inFlight++;
    if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
    return config;
  },
  undefined,
  { synchronous: true }
);

api.interceptors.response.use(
  (r) => {
    inFlight--;
    return r;
  },
  async (error: AxiosError) => {
    inFlight--;
    if (isConnectionError(error)) {
      warnConnection(error);
      return Promise.reject(error);
    }
    const original = error.config as InternalAxiosRequestConfig & { _retried?: boolean };
    if (
      error.response?.status === 401 &&
      original &&
      !original._retried &&
      !original.url?.includes('/auth/refresh') &&
      !original.url?.includes('/auth/login')
    ) {
      original._retried = true;
      let newToken: string | undefined;
      try {
        newToken = (await refreshSession()).accessToken;
      } catch (refreshError) {
        // Rede, servidor fora ou tempo esgotado não derrubam a sessão: o cookie continua valendo.
        if (!isSessionRejected(refreshError)) {
          warnConnection(refreshError);
          return Promise.reject(refreshError);
        }
      }
      if (newToken) {
        original.headers.Authorization = `Bearer ${newToken}`;
        return api.request(original);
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
    axios.post<RefreshedSession>(
      `${API_BASE_URL}/auth/refresh`,
      {},
      { withCredentials: true, timeout: TIMEOUT_MS, timeoutErrorMessage: TIMEOUT_MESSAGE }
    );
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
 * Renova a sessão pelo cookie. Uma chamada por vez nesta aba (todos esperam a mesma promessa); se outra aba renovou no mesmo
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
