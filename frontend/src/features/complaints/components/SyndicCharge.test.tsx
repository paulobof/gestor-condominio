import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock('../api/complaintsApi', async (orig) => ({
  ...(await orig<typeof import('../api/complaintsApi')>()),
  chargeSyndic: vi.fn(),
  confirmChargeByEmail: vi.fn(),
  getSyndicContact: vi.fn(),
  getSyndicEmail: vi.fn(),
  previewChargeEmail: vi.fn(),
}));

import { toast } from 'sonner';
import {
  chargeSyndic,
  confirmChargeByEmail,
  getSyndicContact,
  getSyndicEmail,
  previewChargeEmail,
} from '../api/complaintsApi';
import { SyndicCharge } from './SyndicCharge';

const NO_WHATSAPP = {
  source: 'NONE',
  available: false,
  maskedPhone: null,
  configuredPhone: null,
} as const;
const onCharged = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(previewChargeEmail).mockResolvedValue({ subject: 'Retorno', body: 'Itens #7' });
  vi.mocked(getSyndicEmail).mockResolvedValue({ to: 's@example.com', cc: ['c@example.com'] });
  vi.mocked(getSyndicContact).mockResolvedValue(NO_WHATSAPP);
  vi.mocked(confirmChargeByEmail).mockResolvedValue({ count: 2, chargedAt: '' });
});

async function open() {
  render(
    <MemoryRouter>
      <SyndicCharge ids={['a', 'b']} label="Cobrar síndica (2)" onCharged={onCharged} />
    </MemoryRouter>
  );
  await userEvent.click(screen.getByRole('button', { name: 'Cobrar síndica (2)' }));
  await screen.findByLabelText('Texto do e-mail');
}

describe('SyndicCharge', () => {
  it('abrir o e-mail não registra; só a confirmação registra', async () => {
    await open();
    await userEvent.click(screen.getByRole('link', { name: 'Abrir no e-mail' }));
    expect(confirmChargeByEmail).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: /WhatsApp/ })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Já enviei, registrar cobrança' }));
    await waitFor(() => expect(onCharged).toHaveBeenCalledTimes(1));
    expect(confirmChargeByEmail).toHaveBeenCalledWith(['a', 'b'], 'Itens #7');
    expect(chargeSyndic).not.toHaveBeenCalled();
  });

  it('texto velho: avisa e prepara de novo, sem registrar', async () => {
    await open();
    vi.mocked(confirmChargeByEmail).mockRejectedValue({
      response: { data: { message: 'Alguma reclamação mudou' } },
    });
    vi.mocked(previewChargeEmail).mockResolvedValue({ subject: 'Retorno', body: 'Itens novos' });
    await userEvent.click(screen.getByRole('button', { name: 'Já enviei, registrar cobrança' }));
    expect(await screen.findByDisplayValue('Itens novos')).toBeInTheDocument();
    expect(toast.error).toHaveBeenCalledWith('Alguma reclamação mudou');
    expect(onCharged).not.toHaveBeenCalled();
  });

  it('sem destinatário: leva ao cadastro e não oferece confirmar', async () => {
    vi.mocked(getSyndicEmail).mockResolvedValue({ to: null, cc: [] });
    await open();
    expect(screen.getByRole('link', { name: 'Cadastrar e-mails' })).toHaveAttribute(
      'href',
      '/admin/reclamacoes/encaminhar#destino'
    );
    expect(screen.queryByRole('link', { name: 'Abrir no e-mail' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Já enviei/ })).not.toBeInTheDocument();
  });

  it('com WhatsApp configurado, também cobra por ele', async () => {
    vi.mocked(getSyndicContact).mockResolvedValue({
      source: 'SETTING',
      available: true,
      maskedPhone: '••••7777',
      configuredPhone: '11988887777',
    });
    vi.mocked(chargeSyndic).mockResolvedValue({ count: 2, chargedAt: '' });
    await open();
    await userEvent.click(screen.getByRole('button', { name: 'Cobrar por WhatsApp (••••7777)' }));
    await waitFor(() => expect(chargeSyndic).toHaveBeenCalledWith(['a', 'b']));
    expect(confirmChargeByEmail).not.toHaveBeenCalled();
  });
});
