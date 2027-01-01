import axios, { AxiosError, type AxiosAdapter, type InternalAxiosRequestConfig } from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { toast } from 'sonner';
import { refresh } from '@/features/auth/api/authApi';
import { api, hasPendingRequests, setAccessToken, setUnauthorizedHandler } from './api';

vi.mock('sonner', () => ({ toast: { error: vi.fn() } }));

type Reply = { status: number; data?: unknown } | 'offline' | 'timeout';

const session = { accessToken: 'novo', user: { id: 'u1' } };
const rotated: Reply = { status: 401, data: { code: 'SESSION_ROTATED' } };
const invalid: Reply = { status: 401, data: { code: 'SESSION_INVALID' } };
const forbidden: Reply = { status: 403, data: {} };
const serverDown: Reply = { status: 503, data: {} };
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
  if (reply === 'offline') throw new AxiosError('Network Error', 'ERR_NETWORK', config, {});
  if (reply === 'timeout')
    throw new AxiosError(config.timeoutErrorMessage, 'ECONNABORTED', config, {});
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

describe('rede e sessão', () => {
  it('chamadas à API desistem depois de 25s', () => {
    expect(api.defaults.timeout).toBe(25_000);
  });

  it('sessão recusada na renovação (401): desloga', async () => {
    refreshReplies = [invalid];
    await expect(api.get('/avisos')).rejects.toBeInstanceOf(AxiosError);
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it('sessão recusada na renovação (403): desloga', async () => {
    refreshReplies = [forbidden];
    await expect(api.get('/avisos')).rejects.toBeInstanceOf(AxiosError);
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['sem rede', 'offline' as const],
    ['servidor fora', serverDown],
    ['tempo esgotado', 'timeout' as const],
  ])('renovação falhou por %s: mantém a sessão e avisa', async (_, reply) => {
    refreshReplies = [reply];
    await expect(api.get('/avisos')).rejects.toBeInstanceOf(AxiosError);
    expect(onUnauthorized).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith(expect.any(String), { id: 'connection' });
  });

  it('chamada comum sem rede avisa "Sem conexão, tente de novo."', async () => {
    setAccessToken('novo');
    api.defaults.adapter = async (config) => {
      throw new AxiosError('Network Error', 'ERR_NETWORK', config, {});
    };
    await expect(api.get('/avisos')).rejects.toBeInstanceOf(AxiosError);
    expect(toast.error).toHaveBeenCalledWith('Sem conexão, tente de novo.', { id: 'connection' });
  });

  it('cancelamento não é falta de conexão', async () => {
    api.defaults.adapter = async (config) => {
      throw new AxiosError('canceled', 'ERR_CANCELED', config, {});
    };
    await expect(api.get('/avisos')).rejects.toBeInstanceOf(AxiosError);
    expect(toast.error).not.toHaveBeenCalled();
  });
});

describe('chamadas em andamento', () => {
  it('conta enquanto a chamada não termina, com sucesso ou erro', async () => {
    setAccessToken('novo');
    const ok = api.get('/avisos');
    expect(hasPendingRequests()).toBe(true);
    await ok;
    expect(hasPendingRequests()).toBe(false);

    refreshReplies = [invalid];
    setAccessToken('vencido');
    await expect(api.get('/avisos')).rejects.toBeInstanceOf(AxiosError);
    expect(hasPendingRequests()).toBe(false);
  });
});
