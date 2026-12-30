import axios, { AxiosError, type AxiosAdapter, type InternalAxiosRequestConfig } from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { refresh } from '@/features/auth/api/authApi';
import { api, setAccessToken, setUnauthorizedHandler } from './api';

type Reply = { status: number; data?: unknown };

const session = { accessToken: 'novo', user: { id: 'u1' } };
const rotated: Reply = { status: 401, data: { code: 'SESSION_ROTATED' } };
const invalid: Reply = { status: 401, data: { code: 'SESSION_INVALID' } };
const onUnauthorized = vi.fn();
let refreshReplies: Reply[];
let refreshCalls: number;

const adapter: AxiosAdapter = async (config: InternalAxiosRequestConfig) => {
  let reply: Reply;
  if (config.url?.endsWith('/auth/refresh')) {
    refreshCalls++;
    await new Promise((resolve) => setTimeout(resolve, 50)); // rede
    reply = refreshReplies.shift() ?? invalid;
  } else {
    reply =
      config.headers.Authorization === 'Bearer novo'
        ? { status: 200, data: 'ok' }
        : { status: 401, data: {} };
  }
  const response = { ...reply, data: reply.data, statusText: '', headers: {}, config };
  if (reply.status >= 400) throw new AxiosError('erro', undefined, config, null, response);
  return response;
};

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true, advanceTimeDelta: 100 });
  vi.clearAllMocks();
  axios.defaults.adapter = adapter;
  api.defaults.adapter = adapter;
  refreshReplies = [];
  refreshCalls = 0;
  setAccessToken('vencido');
  setUnauthorizedHandler(onUnauthorized);
});

afterEach(() => vi.useRealTimers());

describe('renovação da sessão', () => {
  it('ao abrir o app, outra aba renovou junto: repete uma vez e entra', async () => {
    refreshReplies = [rotated, { status: 200, data: session }];
    await expect(refresh()).resolves.toEqual(session);
    expect(refreshCalls).toBe(2);
  });

  it('no meio do uso, repete a renovação e refaz a chamada original', async () => {
    refreshReplies = [rotated, { status: 200, data: session }];
    expect((await api.get('/avisos')).data).toBe('ok');
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it('repete só uma vez', async () => {
    refreshReplies = [rotated, rotated, { status: 200, data: session }];
    await expect(api.get('/avisos')).rejects.toBeInstanceOf(AxiosError);
    expect(refreshCalls).toBe(2);
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it('sessão inválida não é repetida', async () => {
    refreshReplies = [invalid, { status: 200, data: session }];
    await expect(refresh()).rejects.toBeInstanceOf(AxiosError);
    expect(refreshCalls).toBe(1);
  });

  it('chamadas simultâneas na mesma aba compartilham uma renovação', async () => {
    refreshReplies = [{ status: 200, data: session }];
    await Promise.all([refresh(), api.get('/avisos'), api.get('/tags')]);
    expect(refreshCalls).toBe(1);
  });
});
