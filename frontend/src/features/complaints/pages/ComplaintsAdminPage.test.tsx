import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

vi.mock('../api/complaintsApi', async (orig) => {
  const actual = await orig<typeof import('../api/complaintsApi')>();
  return {
    ...actual,
    adminQueue: vi.fn(),
    confirmChargeByEmail: vi.fn(),
    getSyndicContact: vi.fn(),
    getSyndicEmail: vi.fn(),
    previewChargeEmail: vi.fn(),
  };
});

import { ComplaintsAdminPage } from './ComplaintsAdminPage';
import {
  adminQueue,
  confirmChargeByEmail,
  getSyndicContact,
  getSyndicEmail,
  previewChargeEmail,
  STATUS_LABEL,
  type Complaint,
} from '../api/complaintsApi';

const c: Complaint = {
  id: 'c1',
  code: 7,
  typeId: 't',
  typeName: 'Manutenção',
  subtypeId: 's',
  subtypeName: 'Elétrica',
  locationId: 'l',
  locationName: 'Garagem',
  locationDetail: null,
  description: 'Lâmpada queimada',
  status: 'OPEN',
  dueDate: null,
  rejectionReason: null,
  resolutionNote: null,
  syndicResponse: null,
  syndicResponseAt: null,
  createdAt: '2026-10-10T12:00:00Z',
  forwardedAt: null,
  resolvedAt: null,
  editable: false,
  photos: [],
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(adminQueue).mockResolvedValue({
    content: [{ complaint: c, authorName: 'Ana Souza', unitCode: 'T2-51' }],
    totalElements: 1,
    totalPages: 1,
    number: 0,
  });
});

describe('ComplaintsAdminPage', () => {
  it('lista pendentes com autor e unidade', async () => {
    render(
      <MemoryRouter>
        <ComplaintsAdminPage />
      </MemoryRouter>
    );
    expect(await screen.findByText(/Ana Souza · T2-51/)).toBeInTheDocument();
    expect(adminQueue).toHaveBeenCalledWith(['OPEN', 'IN_REVIEW'], 0);
  });

  it('troca de aba consulta o status correspondente', async () => {
    render(
      <MemoryRouter>
        <ComplaintsAdminPage />
      </MemoryRouter>
    );
    await screen.findByText(/Ana Souza/);
    await userEvent.click(screen.getByRole('tab', { name: 'Encaminhadas' }));
    expect(adminQueue).toHaveBeenLastCalledWith(['FORWARDED'], 0);
  });

  it('aba "Aceitas" traz as que aguardam envio e leva à tela de encaminhar', async () => {
    vi.mocked(adminQueue).mockResolvedValue({
      content: [{ complaint: { ...c, status: 'READY' }, authorName: 'Ana Souza', unitCode: null }],
      totalElements: 1,
      totalPages: 1,
      number: 0,
    });
    render(
      <MemoryRouter>
        <ComplaintsAdminPage />
      </MemoryRouter>
    );
    await screen.findByText(/Ana Souza/);
    expect(screen.queryByRole('link', { name: 'Preparar e-mail' })).toBeNull();
    await userEvent.click(screen.getByRole('tab', { name: 'Aceitas' }));
    expect(adminQueue).toHaveBeenLastCalledWith(['READY'], 0);
    expect(await screen.findByRole('link', { name: 'Preparar e-mail' })).toHaveAttribute(
      'href',
      '/admin/reclamacoes/encaminhar'
    );
  });

  it('as abas cobrem todos os status, sem repetir', async () => {
    render(
      <MemoryRouter>
        <ComplaintsAdminPage />
      </MemoryRouter>
    );
    await screen.findByText(/Ana Souza/);
    vi.mocked(adminQueue).mockClear();
    for (const t of screen.getAllByRole('tab')) await userEvent.click(t);
    await userEvent.click(screen.getAllByRole('tab')[0]);
    const seen = vi.mocked(adminQueue).mock.calls.flatMap(([statuses]) => statuses);
    expect([...seen].sort()).toEqual(Object.keys(STATUS_LABEL).sort());
  });

  it('tem atalho para encaminhar à síndica', async () => {
    render(
      <MemoryRouter>
        <ComplaintsAdminPage />
      </MemoryRouter>
    );
    expect(screen.getByRole('link', { name: /encaminhar à síndica/i })).toHaveAttribute(
      'href',
      '/admin/reclamacoes/encaminhar'
    );
  });

  it('"Carregar mais" acrescenta a próxima página e some no fim', async () => {
    vi.mocked(adminQueue)
      .mockResolvedValueOnce({
        content: [{ complaint: c, authorName: 'Ana Souza', unitCode: 'T2-51' }],
        totalElements: 2,
        totalPages: 2,
        number: 0,
      })
      .mockResolvedValueOnce({
        content: [
          { complaint: { ...c, id: 'c2', code: 8 }, authorName: 'Beto Lima', unitCode: 'T1-10' },
        ],
        totalElements: 2,
        totalPages: 2,
        number: 1,
      });
    render(
      <MemoryRouter>
        <ComplaintsAdminPage />
      </MemoryRouter>
    );
    await screen.findByText(/Ana Souza/);
    await userEvent.click(screen.getByRole('button', { name: 'Carregar mais' }));
    expect(await screen.findByText(/Beto Lima/)).toBeInTheDocument();
    expect(screen.getByText(/Ana Souza/)).toBeInTheDocument();
    expect(adminQueue).toHaveBeenLastCalledWith(['OPEN', 'IN_REVIEW'], 1);
    expect(screen.queryByRole('button', { name: 'Carregar mais' })).not.toBeInTheDocument();
  });

  it('encaminhadas: cobra em lote as sem resposta e mostra a última cobrança', async () => {
    const page = (content: object[]) => ({ content, totalElements: 2, totalPages: 1, number: 0 });
    vi.mocked(adminQueue).mockResolvedValue(
      page([
        {
          complaint: { ...c, status: 'FORWARDED', lastChargedAt: '2026-12-28T15:00:00Z' },
        },
        {
          complaint: {
            ...c,
            id: 'c2',
            code: 8,
            status: 'FORWARDED',
            syndicResponse: 'Ok',
            dueDate: '2999-01-01',
          },
        },
      ]) as never
    );
    vi.mocked(previewChargeEmail).mockResolvedValue({ subject: 'Retorno', body: 'Item #7' });
    vi.mocked(getSyndicEmail).mockResolvedValue({ to: 's@example.com', cc: [] });
    vi.mocked(getSyndicContact).mockRejectedValue(new Error('fora'));
    vi.mocked(confirmChargeByEmail).mockResolvedValue({
      count: 1,
      chargedAt: '2026-12-30T12:00:00Z',
    });
    render(
      <MemoryRouter>
        <ComplaintsAdminPage />
      </MemoryRouter>
    );
    await userEvent.click(await screen.findByRole('tab', { name: 'Encaminhadas' }));
    expect(await screen.findByText('Última cobrança em 28/12/2026')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Cobrar síndica (1)' }));
    await userEvent.click(
      await screen.findByRole('button', { name: 'Já enviei, registrar cobrança' })
    );
    expect(confirmChargeByEmail).toHaveBeenCalledWith(['c1'], 'Item #7');
  });
});
