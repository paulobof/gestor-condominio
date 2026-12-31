import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./api/passkeyApi', () => ({ listPasskeys: vi.fn(), removePasskey: vi.fn() }));
vi.mock('./passkeyClient', async (original) => ({
  ...(await original<typeof import('./passkeyClient')>()),
  isPasskeySupported: vi.fn(),
  registerPasskey: vi.fn(),
}));
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() } }));

import { toast } from 'sonner';
import { listPasskeys, removePasskey } from './api/passkeyApi';
import { isPasskeySupported, registerPasskey, suggestDeviceName } from './passkeyClient';
import { PasskeySection } from './PasskeySection';

const phone = {
  id: 'p1',
  deviceName: 'Celular da Ana',
  createdAt: '2026-12-01T15:00:00Z',
  lastUsedAt: '2026-12-20T15:00:00Z',
};

function renderSection() {
  return render(
    <MemoryRouter>
      <PasskeySection />
    </MemoryRouter>
  );
}

async function openForm(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('button', { name: 'Cadastrar este aparelho' }));
  await user.clear(screen.getByLabelText('Nome do aparelho'));
  await user.type(screen.getByLabelText('Nome do aparelho'), 'Tablet');
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(listPasskeys).mockResolvedValue([phone]);
  vi.mocked(isPasskeySupported).mockResolvedValue(true);
});

describe('PasskeySection', () => {
  it('lista os aparelhos com cadastro e último uso', async () => {
    renderSection();
    const item = await screen.findByRole('listitem');
    expect(within(item).getByText('Celular da Ana')).toBeInTheDocument();
    expect(within(item).getByText('Cadastrado em 01/12/2026')).toBeInTheDocument();
    expect(within(item).getByText('Último uso em 20/12/2026')).toBeInTheDocument();
  });

  it('exige a senha atual para cadastrar', async () => {
    const user = userEvent.setup();
    renderSection();
    await openForm(user);
    await user.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(await screen.findByText('Informe sua senha atual')).toBeInTheDocument();
    expect(registerPasskey).not.toHaveBeenCalled();
  });

  it('cadastra o aparelho e o mostra na lista', async () => {
    vi.mocked(registerPasskey).mockResolvedValue({
      id: 'p2',
      deviceName: 'Tablet',
      createdAt: '2026-12-30T15:00:00Z',
      lastUsedAt: null,
    });
    const user = userEvent.setup();
    renderSection();
    await openForm(user);
    await user.type(screen.getByLabelText('Confirme sua senha'), 'Senha@1234');
    await user.click(screen.getByRole('button', { name: 'Continuar' }));

    expect(await screen.findByText('Ainda não usado')).toBeInTheDocument();
    expect(registerPasskey).toHaveBeenCalledWith('Senha@1234', 'Tablet');
    expect(screen.queryByLabelText('Confirme sua senha')).not.toBeInTheDocument();
  });

  it('senha errada aparece no campo', async () => {
    vi.mocked(registerPasskey).mockRejectedValue({
      response: { data: { code: 'INVALID_PASSWORD' } },
    });
    const user = userEvent.setup();
    renderSection();
    await openForm(user);
    await user.type(screen.getByLabelText('Confirme sua senha'), 'errada');
    await user.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(await screen.findByText('Senha atual incorreta.')).toBeInTheDocument();
  });

  it('cadastro expirado explica o que fazer e pede a senha de novo', async () => {
    const message = 'O cadastro da biometria expirou. Digite sua senha atual e comece de novo.';
    vi.mocked(registerPasskey).mockRejectedValue({
      response: { data: { code: 'REGISTRATION_EXPIRED', message } },
    });
    const user = userEvent.setup();
    renderSection();
    await openForm(user);
    await user.type(screen.getByLabelText('Confirme sua senha'), 'Senha@1234');
    await user.click(screen.getByRole('button', { name: 'Continuar' }));

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(screen.getByLabelText('Confirme sua senha')).toHaveValue('');
    expect(screen.getByLabelText('Nome do aparelho')).toHaveValue('Tablet');
  });

  it('remove só depois de confirmar', async () => {
    vi.mocked(removePasskey).mockResolvedValue(undefined);
    const user = userEvent.setup();
    renderSection();
    await user.click(await screen.findByRole('button', { name: 'Remover Celular da Ana' }));
    expect(removePasskey).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Remover' }));

    await waitFor(() => expect(removePasskey).toHaveBeenCalledWith('p1'));
    expect(await screen.findByText('Nenhum aparelho cadastrado.')).toBeInTheDocument();
    expect(toast.success).toHaveBeenCalled();
  });

  it('sem suporte, ainda lista e remove, mas não oferece cadastrar', async () => {
    vi.mocked(isPasskeySupported).mockResolvedValue(false);
    renderSection();
    expect(await screen.findByText('Celular da Ana')).toBeInTheDocument();
    expect(screen.getByText(/não oferece biometria para sites/i)).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Cadastrar este aparelho' })
    ).not.toBeInTheDocument();
  });
});

describe('suggestDeviceName', () => {
  it.each([
    ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', 'iPhone'],
    ['Mozilla/5.0 (Linux; Android 15; Pixel 9)', 'Celular Android'],
    ['Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 'Computador Windows'],
    ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 'Mac'],
    ['outro', 'Meu aparelho'],
  ])('%s', (ua, expected) => expect(suggestDeviceName(ua)).toBe(expected));
});
