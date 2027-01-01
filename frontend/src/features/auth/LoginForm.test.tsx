import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const login = vi.fn();
const loginWithPasskey = vi.fn();
vi.mock('@/features/auth/useAuth', () => ({ useAuth: () => ({ login, loginWithPasskey }) }));
vi.mock('sonner', () => ({
  toast: Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn(), info: vi.fn() }),
}));
vi.mock('@/features/passkey/passkeyClient', async (original) => ({
  ...(await original<typeof import('@/features/passkey/passkeyClient')>()),
  isPasskeySupported: vi.fn(),
}));

import { toast } from 'sonner';
import { isPasskeySupported } from '@/features/passkey/passkeyClient';
import { LoginForm } from './LoginForm';

const onSuccess = vi.fn();

function renderForm() {
  return render(
    <MemoryRouter>
      <LoginForm onSuccess={onSuccess} />
    </MemoryRouter>
  );
}

async function fillAndSubmit(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText('E-mail'), 'ana@example.com');
  await user.type(screen.getByLabelText('Senha'), 'Senha@1234');
  await user.click(screen.getByRole('button', { name: 'Entrar' }));
}

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  login.mockResolvedValue(undefined);
  loginWithPasskey.mockResolvedValue(undefined);
  vi.mocked(isPasskeySupported).mockResolvedValue(false);
});

describe('LoginForm — Permanecer conectado', () => {
  it('vem desmarcado e entra sem permanecer conectado', async () => {
    const user = userEvent.setup();
    renderForm();
    expect(screen.getByRole('checkbox', { name: /permanecer conectado/i })).not.toBeChecked();

    await fillAndSubmit(user);

    await waitFor(() => expect(login).toHaveBeenCalledWith('ana@example.com', 'Senha@1234', false));
    await waitFor(() => expect(onSuccess).toHaveBeenCalled());
  });

  it('marcado, envia a escolha no login', async () => {
    const user = userEvent.setup();
    renderForm();
    await user.click(screen.getByRole('checkbox', { name: /permanecer conectado/i }));

    await fillAndSubmit(user);

    await waitFor(() => expect(login).toHaveBeenCalledWith('ana@example.com', 'Senha@1234', true));
  });
});

describe('LoginForm — biometria', () => {
  const passkeyButton = () => screen.findByRole('button', { name: 'Entrar com biometria' });

  it('não mostra o botão nem oferece quando o aparelho não suporta', async () => {
    const user = userEvent.setup();
    renderForm();
    await fillAndSubmit(user);
    await waitFor(() => expect(onSuccess).toHaveBeenCalled());

    expect(screen.queryByRole('button', { name: 'Entrar com biometria' })).not.toBeInTheDocument();
    expect(toast).not.toHaveBeenCalled();
  });

  it('entra sem e-mail nem senha, respeitando "Permanecer conectado"', async () => {
    vi.mocked(isPasskeySupported).mockResolvedValue(true);
    const user = userEvent.setup();
    renderForm();
    await user.click(screen.getByRole('checkbox', { name: /permanecer conectado/i }));
    await user.click(await passkeyButton());

    await waitFor(() => expect(onSuccess).toHaveBeenCalled());
    expect(loginWithPasskey).toHaveBeenCalledWith(true);
    expect(login).not.toHaveBeenCalled();
  });

  it('cancelar a biometria só avisa; recusa do servidor orienta a usar a senha', async () => {
    vi.mocked(isPasskeySupported).mockResolvedValue(true);
    const user = userEvent.setup();
    renderForm();

    loginWithPasskey.mockRejectedValueOnce(
      Object.assign(new Error('x'), { name: 'NotAllowedError' })
    );
    await user.click(await passkeyButton());
    await waitFor(() => expect(toast.info).toHaveBeenCalled());
    expect(toast.error).not.toHaveBeenCalled();

    loginWithPasskey.mockRejectedValueOnce({ response: { status: 401 } });
    await user.click(await passkeyButton());
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        'Não foi possível entrar com biometria. Use e-mail e senha.'
      )
    );
    expect(onSuccess).not.toHaveBeenCalled();
  });

  it('depois do login com senha, oferece a ativação uma única vez', async () => {
    vi.mocked(isPasskeySupported).mockResolvedValue(true);
    const user = userEvent.setup();
    const { unmount } = renderForm();
    await passkeyButton();
    await fillAndSubmit(user);
    await waitFor(() => expect(toast).toHaveBeenCalledTimes(1));
    unmount();

    renderForm();
    await passkeyButton();
    await fillAndSubmit(user);
    await waitFor(() => expect(onSuccess).toHaveBeenCalledTimes(2));
    expect(toast).toHaveBeenCalledTimes(1);
  });
});

describe('LoginForm — por que não entrou', () => {
  const rejectWith = (status: number, code: string, message?: string) =>
    login.mockRejectedValueOnce({ response: { status, data: { code, message } } });

  it('credencial inválida: mensagem genérica, sem dizer se o e-mail existe', async () => {
    rejectWith(401, 'INVALID_CREDENTIALS');
    const user = userEvent.setup();
    renderForm();
    await fillAndSubmit(user);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('E-mail ou senha inválidos.');
    expect(onSuccess).not.toHaveBeenCalled();
  });

  it('cadastro pendente: explica quem aprova', async () => {
    rejectWith(403, 'ACCOUNT_PENDING', 'Seu cadastro ainda está aguardando aprovação.');
    const user = userEvent.setup();
    renderForm();
    await fillAndSubmit(user);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/aguardando aprovação/i);
    expect(alert).toHaveTextContent(/responsável pela sua unidade/i);
  });

  it('cadastro recusado: mostra o motivo enviado pelo servidor', async () => {
    rejectWith(403, 'ACCOUNT_REJECTED', 'Seu cadastro não foi aprovado. Motivo: Unidade errada');
    const user = userEvent.setup();
    renderForm();
    await fillAndSubmit(user);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Motivo: Unidade errada');
  });

  it('erro de campo fica ligado ao input por aria-describedby', async () => {
    const user = userEvent.setup();
    renderForm();
    await user.click(screen.getByRole('button', { name: 'Entrar' }));

    const email = screen.getByLabelText('E-mail');
    await waitFor(() => expect(email).toHaveAttribute('aria-describedby', 'email-error'));
    expect(document.getElementById('email-error')).toHaveTextContent('Informe seu e-mail');
    expect(screen.getByLabelText('Senha')).toHaveAttribute('aria-describedby', 'password-error');
  });
});
