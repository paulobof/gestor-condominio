import { act, render, screen, waitFor } from '@testing-library/react';
import { useContext } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('./api/authApi', () => ({
  refresh: vi.fn(),
  login: vi.fn(),
  logout: vi.fn(),
  me: vi.fn(),
}));
vi.mock('@/lib/api', async (original) => ({
  ...(await original<typeof import('@/lib/api')>()),
  setAccessToken: vi.fn(),
  setUnauthorizedHandler: vi.fn(),
}));
vi.mock('sonner', () => ({ toast: Object.assign(vi.fn(), { error: vi.fn() }) }));

import { AxiosError } from 'axios';
import { toast } from 'sonner';
import { setUnauthorizedHandler } from '@/lib/api';
import * as authApi from './api/authApi';
import { AuthContext, AuthProvider } from './AuthProvider';

const user = {
  id: 'u1',
  fullName: 'Ana Silva',
  greetingName: 'Ana',
  email: 'ana@x.com',
  unitId: null,
  isUnitMaster: false,
  roles: [],
  authorities: [],
  mustChangePassword: false,
};

let ctx: React.ContextType<typeof AuthContext> = null;

function Probe() {
  ctx = useContext(AuthContext);
  return (
    <span>
      {ctx?.status}:{ctx?.user?.greetingName ?? 'sem-usuario'}
    </span>
  );
}

const httpError = (status: number) =>
  new AxiosError(
    'erro',
    undefined,
    undefined,
    {},
    {
      status,
      data: {},
      statusText: '',
      headers: {},
      config: {} as never,
    }
  );
const offline = () => new AxiosError('Network Error', 'ERR_NETWORK', undefined, {});

function renderProvider() {
  return render(
    <AuthProvider>
      <Probe />
    </AuthProvider>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  ctx = null;
});

describe('AuthProvider.refreshUser', () => {
  it('recarrega o usuário logado via /auth/me', async () => {
    vi.mocked(authApi.refresh).mockResolvedValue({ accessToken: 't', user });
    vi.mocked(authApi.me).mockResolvedValue({ ...user, greetingName: 'Aninha' });

    renderProvider();
    expect(await screen.findByText('authenticated:Ana')).toBeInTheDocument();

    await act(async () => {
      await ctx?.refreshUser?.();
    });

    await waitFor(() => expect(screen.getByText('authenticated:Aninha')).toBeInTheDocument());
    expect(authApi.me).toHaveBeenCalledTimes(1);
  });
});

describe('AuthProvider — sessão e rede', () => {
  it('sessão recusada ao abrir o app: entra como visitante, sem aviso de expiração', async () => {
    vi.mocked(authApi.refresh).mockRejectedValue(httpError(401));
    renderProvider();
    expect(await screen.findByText('unauthenticated:sem-usuario')).toBeInTheDocument();
    expect(authApi.refresh).toHaveBeenCalledTimes(1);
    expect(ctx?.sessionExpired).toBe(false);
  });

  it('sem rede ao abrir o app: tenta de novo e entra quando a conexão volta', async () => {
    vi.mocked(authApi.refresh)
      .mockRejectedValueOnce(offline())
      .mockRejectedValueOnce(httpError(503))
      .mockResolvedValue({ accessToken: 't', user });
    renderProvider();
    expect(
      await screen.findByText('authenticated:Ana', undefined, { timeout: 10_000 })
    ).toBeInTheDocument();
    expect(authApi.refresh).toHaveBeenCalledTimes(3);
  });

  it('sem rede de vez: não desloga à toa e oferece tentar de novo', async () => {
    vi.mocked(authApi.refresh).mockRejectedValue(offline());
    renderProvider();
    await waitFor(() => expect(toast.error).toHaveBeenCalled(), { timeout: 10_000 });
    expect(vi.mocked(toast.error).mock.calls[0][0]).toBe('Sem conexão, tente de novo.');
    const action = (
      vi.mocked(toast.error).mock.calls[0][1] as unknown as { action: { onClick: () => void } }
    ).action;

    vi.mocked(authApi.refresh).mockResolvedValue({ accessToken: 't', user });
    act(() => action.onClick());
    expect(await screen.findByText('authenticated:Ana')).toBeInTheDocument();
  });

  it('sessão expirada no meio do uso: avisa e marca a expiração', async () => {
    vi.mocked(authApi.refresh).mockResolvedValue({ accessToken: 't', user });
    renderProvider();
    await screen.findByText('authenticated:Ana');

    const handler = vi.mocked(setUnauthorizedHandler).mock.calls.at(-1)![0];
    act(() => handler());

    expect(await screen.findByText('unauthenticated:sem-usuario')).toBeInTheDocument();
    expect(ctx?.sessionExpired).toBe(true);
    expect(toast).toHaveBeenCalledWith('Sua sessão expirou. Entre novamente.', expect.anything());
  });
});
