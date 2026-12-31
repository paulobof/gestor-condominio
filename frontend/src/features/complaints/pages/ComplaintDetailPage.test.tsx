import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const navigateMock = vi.fn();
vi.mock('react-router-dom', async (orig) => {
  const actual = await orig<typeof import('react-router-dom')>();
  return { ...actual, useNavigate: () => navigateMock };
});
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock('../api/complaintsApi', async (orig) => {
  const actual = await orig<typeof import('../api/complaintsApi')>();
  return {
    ...actual,
    getComplaint: vi.fn(),
    cancelComplaint: vi.fn(),
    reopenComplaint: vi.fn(),
    rateComplaint: vi.fn(),
  };
});

import { ComplaintDetailPage } from './ComplaintDetailPage';
import {
  cancelComplaint,
  getComplaint,
  rateComplaint,
  reopenComplaint,
  type Complaint,
} from '../api/complaintsApi';

const open: Complaint = {
  id: 'c1',
  code: 5,
  typeId: 't',
  typeName: 'Limpeza',
  subtypeId: 's',
  subtypeName: 'Garagem',
  locationId: 'l',
  locationName: 'Garagem',
  locationDetail: null,
  description: 'Óleo no piso',
  status: 'OPEN',
  dueDate: null,
  rejectionReason: null,
  resolutionNote: null,
  syndicResponse: null,
  syndicResponseAt: null,
  createdAt: '2026-10-10T12:00:00Z',
  forwardedAt: null,
  resolvedAt: null,
  editable: true,
  mine: true,
  photos: [],
};

function renderAt(id: string) {
  return render(
    <MemoryRouter initialEntries={[`/reclamacoes/${id}`]}>
      <Routes>
        <Route path="/reclamacoes/:id" element={<ComplaintDetailPage />} />
      </Routes>
    </MemoryRouter>
  );
}

beforeEach(() => vi.clearAllMocks());

describe('ComplaintDetailPage', () => {
  it('autor de reclamação aberta pode editar e cancelar (com confirmação)', async () => {
    vi.mocked(getComplaint).mockResolvedValue(open);
    renderAt('c1');
    expect(await screen.findByRole('link', { name: /editar/i })).toHaveAttribute(
      'href',
      '/reclamacoes/c1/editar'
    );
    await userEvent.click(screen.getByRole('button', { name: /cancelar reclamação/i }));
    await userEvent.click(screen.getByRole('button', { name: /sim, cancelar/i }));
    await waitFor(() => expect(cancelComplaint).toHaveBeenCalledWith('c1'));
    expect(navigateMock).toHaveBeenCalledWith('/reclamacoes', { replace: true });
  });

  it('reclamação não editável não mostra ações', async () => {
    vi.mocked(getComplaint).mockResolvedValue({ ...open, status: 'FORWARDED', editable: false });
    renderAt('c1');
    await screen.findByText('Óleo no piso');
    expect(screen.queryByRole('button', { name: /cancelar reclamação/i })).not.toBeInTheDocument();
  });

  it('mostra a resposta da síndica com a data', async () => {
    vi.mocked(getComplaint).mockResolvedValue({
      ...open,
      status: 'FORWARDED',
      editable: false,
      syndicResponse: 'Orçamento aprovado, pintor vem dia 30.',
      syndicResponseAt: '2026-10-24T12:00:00Z',
    });
    renderAt('c1');
    expect(await screen.findByRole('heading', { name: 'Resposta da síndica' })).toBeInTheDocument();
    expect(screen.getByText('Orçamento aprovado, pintor vem dia 30.')).toBeInTheDocument();
    expect(screen.getByText('Atualizada em 24/10/2026')).toBeInTheDocument();
  });

  it('mostra nota de resolução', async () => {
    vi.mocked(getComplaint).mockResolvedValue({
      ...open,
      status: 'RESOLVED',
      editable: false,
      resolutionNote: 'Limpo pela equipe',
    });
    renderAt('c1');
    expect(await screen.findByText('Resolução: Limpo pela equipe')).toBeInTheDocument();
  });

  it('mostra datas de instante no fuso de São Paulo', async () => {
    vi.mocked(getComplaint).mockResolvedValue({ ...open, createdAt: '2026-10-18T02:30:00Z' });
    renderAt('c1');
    expect(await screen.findByText('Aberta em 17/10/2026')).toBeInTheDocument();
  });

  it('autor cancela também depois de aceita (antes de encaminhar), sem poder editar', async () => {
    vi.mocked(getComplaint).mockResolvedValue({ ...open, status: 'READY', editable: false });
    renderAt('c1');
    expect(await screen.findByRole('button', { name: /cancelar reclamação/i })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /editar/i })).not.toBeInTheDocument();
  });

  it('aceita: situação clara e sem a data de um envio anterior', async () => {
    vi.mocked(getComplaint).mockResolvedValue({
      ...open,
      status: 'READY',
      forwardedAt: '2026-10-18T12:00:00Z',
    });
    renderAt('c1');
    expect(await screen.findByText('Aceita – aguardando envio à síndica')).toBeInTheDocument();
    expect(screen.queryByText(/Encaminhada em/)).toBeNull();
  });

  it('vizinho da unidade vê, mas não tem ações', async () => {
    vi.mocked(getComplaint).mockResolvedValue({
      ...open,
      status: 'RESOLVED',
      editable: false,
      mine: false,
    });
    renderAt('c1');
    await screen.findByText('Óleo no piso');
    expect(screen.queryByRole('button', { name: /cancelar/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /reabrir/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('group', { name: /nota/i })).not.toBeInTheDocument();
  });

  it('autor reabre reprovada informando o motivo', async () => {
    const disapproved = {
      ...open,
      status: 'DISAPPROVED' as const,
      editable: false,
      disapprovalReason: 'Área privativa',
    };
    vi.mocked(getComplaint).mockResolvedValue(disapproved);
    vi.mocked(reopenComplaint).mockResolvedValue({ ...open, reopenReason: 'Não é privativa' });
    renderAt('c1');
    expect(await screen.findByText('Motivo da reprovação: Área privativa')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /reabrir reclamação/i }));
    const confirm = screen.getByRole('button', { name: /^reabrir$/i });
    expect(confirm).toBeDisabled();
    await userEvent.type(screen.getByLabelText(/motivo da reabertura/i), 'Não é privativa');
    await userEvent.click(confirm);
    await waitFor(() => expect(reopenComplaint).toHaveBeenCalledWith('c1', 'Não é privativa'));
  });

  it('autor avalia a solução de 1 a 5 com comentário', async () => {
    vi.mocked(getComplaint).mockResolvedValue({ ...open, status: 'RESOLVED', editable: false });
    vi.mocked(rateComplaint).mockResolvedValue({ ...open, status: 'RESOLVED', ratingScore: 4 });
    renderAt('c1');
    const group = await screen.findByRole('group', { name: /nota/i });
    expect(group).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: '4 de 5' }));
    await userEvent.type(screen.getByLabelText(/comentário/i), 'Rápido');
    await userEvent.click(screen.getByRole('button', { name: /salvar avaliação/i }));
    await waitFor(() => expect(rateComplaint).toHaveBeenCalledWith('c1', 4, 'Rápido'));
  });
});
