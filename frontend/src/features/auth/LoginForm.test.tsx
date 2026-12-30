import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const login = vi.fn();
vi.mock('@/features/auth/useAuth', () => ({ useAuth: () => ({ login }) }));
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() } }));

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
  login.mockResolvedValue(undefined);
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
