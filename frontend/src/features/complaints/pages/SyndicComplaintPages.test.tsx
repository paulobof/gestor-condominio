import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { stubScreen } from '@/test-screen';

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock('../api/complaintsApi', async (orig) => {
  const actual = await orig<typeof import('../api/complaintsApi')>();
  return {
    ...actual,
    syndicList: vi.fn(),
    syndicDetail: vi.fn(),
    syndicSetDueDate: vi.fn(),
    syndicDisapprove: vi.fn(),
    syndicRespond: vi.fn(),
    syndicResolve: vi.fn(),
  };
});

import { SyndicComplaintsPage } from './SyndicComplaintsPage';
import { SyndicComplaintDetailPage } from './SyndicComplaintDetailPage';
import {
  syndicDetail,
  syndicDisapprove,
  syndicList,
  syndicResolve,
  syndicSetDueDate,
  type Complaint,
} from '../api/complaintsApi';

const fwd: Complaint = {
  id: 'c1',
  code: 12,
  typeId: 't',
  typeName: 'Manutenção',
  subtypeId: 's',
  subtypeName: 'Pintura',
  locationId: 'l',
  locationName: 'Torre 2',
  locationDetail: null,
  description: 'Parede descascando',
  status: 'FORWARDED',
  dueDate: null,
  rejectionReason: null,
  resolutionNote: null,
  syndicResponse: null,
  syndicResponseAt: null,
  createdAt: '2026-12-01T12:00:00Z',
  forwardedAt: '2026-12-02T12:00:00Z',
  resolvedAt: null,
  editable: false,
  photos: [],
};

function renderDetail() {
  return render(
    <MemoryRouter initialEntries={['/sindica/reclamacoes/c1']}>
      <Routes>
        <Route path="/sindica/reclamacoes/:id" element={<SyndicComplaintDetailPage />} />
      </Routes>
    </MemoryRouter>
  );
}

beforeEach(() => vi.clearAllMocks());

afterEach(() => vi.unstubAllGlobals());

describe('telas da síndica', () => {
  it('lista só o que veio do backend (encaminhadas), sem autor', async () => {
    vi.mocked(syndicList).mockResolvedValue({
      content: [fwd],
      totalElements: 1,
      totalPages: 1,
      number: 0,
    });
    render(
      <MemoryRouter>
        <SyndicComplaintsPage />
      </MemoryRouter>
    );
    expect(await screen.findByText('Manutenção › Pintura')).toBeInTheDocument();
    expect(screen.getByText('Prazo: A síndica ainda não definiu')).toBeInTheDocument();
  });

  it('no computador é tabela, sem coluna de autor nem de cobrança', async () => {
    stubScreen(true);
    vi.mocked(syndicList).mockResolvedValue({
      content: [fwd],
      totalElements: 1,
      totalPages: 1,
      number: 0,
    });
    render(
      <MemoryRouter>
        <SyndicComplaintsPage />
      </MemoryRouter>
    );
    await screen.findByRole('table', { name: 'Reclamações encaminhadas à síndica' });
    expect(syndicList).toHaveBeenCalledWith(0, 100);
    expect(screen.getByText('Sem resposta')).toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: 'Quem reclamou' })).toBeNull();
    expect(screen.queryByRole('columnheader', { name: 'Última cobrança' })).toBeNull();
  });

  it('aceita com prazo e marca como resolvida', async () => {
    vi.mocked(syndicDetail).mockResolvedValue(fwd);
    vi.mocked(syndicSetDueDate).mockResolvedValue({ ...fwd, dueDate: '2027-01-10' });
    vi.mocked(syndicResolve).mockResolvedValue({ ...fwd, status: 'RESOLVED' });
    renderDetail();
    await userEvent.type(await screen.findByLabelText('Prazo para resolver'), '2027-01-10');
    await userEvent.click(screen.getByRole('button', { name: 'Aceitar com este prazo' }));
    await waitFor(() => expect(syndicSetDueDate).toHaveBeenCalledWith('c1', '2027-01-10'));
    await userEvent.type(screen.getByLabelText(/Observação da solução/), 'Pintado');
    await userEvent.click(screen.getByRole('button', { name: 'Marcar como resolvida' }));
    await waitFor(() => expect(syndicResolve).toHaveBeenCalledWith('c1', 'Pintado'));
    expect(screen.queryByRole('button', { name: 'Reprovar' })).not.toBeInTheDocument();
  });

  it('reprovar exige motivo', async () => {
    vi.mocked(syndicDetail).mockResolvedValue(fwd);
    vi.mocked(syndicDisapprove).mockResolvedValue({ ...fwd, status: 'DISAPPROVED' });
    renderDetail();
    await userEvent.click(await screen.findByRole('button', { name: 'Reprovar' }));
    const confirm = screen.getByRole('button', { name: 'Confirmar reprovação' });
    expect(confirm).toBeDisabled();
    await userEvent.type(screen.getByLabelText('Motivo da reprovação'), 'Área privativa');
    await userEvent.click(confirm);
    await waitFor(() => expect(syndicDisapprove).toHaveBeenCalledWith('c1', 'Área privativa'));
  });

  it('fora de encaminhada (404) mostra não encontrada', async () => {
    vi.mocked(syndicDetail).mockRejectedValue(new Error('404'));
    renderDetail();
    expect(await screen.findByText('Reclamação não encontrada.')).toBeInTheDocument();
  });
});
