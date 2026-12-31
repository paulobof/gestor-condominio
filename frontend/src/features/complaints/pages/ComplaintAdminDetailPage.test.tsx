import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock('../api/complaintsApi', async (orig) => {
  const actual = await orig<typeof import('../api/complaintsApi')>();
  return {
    ...actual,
    adminDetail: vi.fn(),
    adminAction: vi.fn(),
    adminReject: vi.fn(),
    adminEdit: vi.fn(),
    adminSetDueDate: vi.fn(),
    adminResolve: vi.fn(),
    adminSetSyndicResponse: vi.fn(),
    adminDisapprove: vi.fn(),
    confirmChargeByEmail: vi.fn(),
    getSyndicContact: vi.fn(),
    getSyndicEmail: vi.fn(),
    previewChargeEmail: vi.fn(),
    getCatalog: vi.fn(),
  };
});

import { ComplaintAdminDetailPage } from './ComplaintAdminDetailPage';
import {
  adminAction,
  adminDetail,
  adminReject,
  adminSetDueDate,
  adminSetSyndicResponse,
  adminDisapprove,
  confirmChargeByEmail,
  getSyndicContact,
  getSyndicEmail,
  previewChargeEmail,
  getCatalog,
  type AdminComplaintDetail,
  type ComplaintStatus,
} from '../api/complaintsApi';
import { toast } from 'sonner';

function detail(status: ComplaintStatus): AdminComplaintDetail {
  return {
    complaint: {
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
      status,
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
    },
    authorName: 'Ana Souza',
    unitCode: 'T2-51',
    events: [
      {
        kind: 'CREATED',
        actorName: 'Ana Souza',
        fromValue: null,
        toValue: 'OPEN',
        createdAt: '2026-10-10T12:00:00Z',
      },
    ],
  };
}

function renderAt() {
  return render(
    <MemoryRouter initialEntries={['/admin/reclamacoes/c1']}>
      <Routes>
        <Route path="/admin/reclamacoes/:id" element={<ComplaintAdminDetailPage />} />
      </Routes>
    </MemoryRouter>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getCatalog).mockResolvedValue({ types: [], locations: [] });
});

describe('ComplaintAdminDetailPage', () => {
  it('mostra o autor quando ele vem na resposta', async () => {
    vi.mocked(adminDetail).mockResolvedValue(detail('OPEN'));
    renderAt();
    expect(await screen.findByText('Ana Souza · T2-51')).toBeInTheDocument();
    expect(screen.getByText(/Aberta por Ana Souza/)).toBeInTheDocument();
  });

  it('sem permissão de ver o autor: nada de nome ou unidade', async () => {
    const d = detail('OPEN');
    vi.mocked(adminDetail).mockResolvedValue({
      ...d,
      authorName: null,
      unitCode: null,
      events: [{ ...d.events[0], actorName: null, byAuthor: true }],
    });
    renderAt();
    expect(await screen.findByText(/Aberta por morador \(anônimo\)/)).toBeInTheDocument();
    expect(screen.queryByText(/Ana Souza/)).not.toBeInTheDocument();
    expect(screen.queryByText(/T2-51/)).not.toBeInTheDocument();
  });

  it('reclamação aberta: iniciar análise', async () => {
    vi.mocked(adminDetail).mockResolvedValue(detail('OPEN'));
    vi.mocked(adminAction).mockResolvedValue(detail('IN_REVIEW'));
    renderAt();
    await userEvent.click(await screen.findByRole('button', { name: 'Iniciar análise' }));
    expect(adminAction).toHaveBeenCalledWith('c1', 'start-review');
    expect(await screen.findByRole('button', { name: 'Aceitar' })).toBeInTheDocument();
  });

  it('aceita: leva à tela de enviar para a síndica', async () => {
    vi.mocked(adminDetail).mockResolvedValue(detail('READY'));
    renderAt();
    expect(await screen.findByRole('link', { name: 'Encaminhar à síndica' })).toHaveAttribute(
      'href',
      '/admin/reclamacoes/encaminhar'
    );
  });

  it('recusar exige motivo', async () => {
    vi.mocked(adminDetail).mockResolvedValue(detail('IN_REVIEW'));
    renderAt();
    await userEvent.click(await screen.findByRole('button', { name: 'Recusar' }));
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar recusa' }));
    expect(toast.error).toHaveBeenCalledWith('Informe o motivo da recusa.');
    expect(adminReject).not.toHaveBeenCalled();

    vi.mocked(adminReject).mockResolvedValue(detail('REJECTED'));
    await userEvent.type(screen.getByLabelText('Motivo da recusa'), 'Duplicado');
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar recusa' }));
    await waitFor(() => expect(adminReject).toHaveBeenCalledWith('c1', 'Duplicado'));
  });

  it('encaminhado: define prazo', async () => {
    vi.mocked(adminDetail).mockResolvedValue(detail('FORWARDED'));
    vi.mocked(adminSetDueDate).mockResolvedValue(detail('FORWARDED'));
    renderAt();
    const input = await screen.findByLabelText('Prazo informado pela síndica');
    await userEvent.type(input, '2026-11-30');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar prazo' }));
    await waitFor(() => expect(adminSetDueDate).toHaveBeenCalledWith('c1', '2026-11-30'));
  });

  it('mostra autor, unidade e histórico', async () => {
    vi.mocked(adminDetail).mockResolvedValue(detail('OPEN'));
    renderAt();
    expect(await screen.findByText('Ana Souza · T2-51')).toBeInTheDocument();
    expect(screen.getByText(/Aberta por Ana Souza/)).toBeInTheDocument();
  });

  it('encaminhado: salva a resposta da síndica', async () => {
    vi.mocked(adminDetail).mockResolvedValue(detail('FORWARDED'));
    vi.mocked(adminSetSyndicResponse).mockResolvedValue(detail('FORWARDED'));
    renderAt();
    await userEvent.type(
      await screen.findByLabelText('Resposta da síndica (visível aos moradores)'),
      'Pintor vem dia 30.'
    );
    await userEvent.click(screen.getByRole('button', { name: 'Salvar resposta' }));
    await waitFor(() =>
      expect(adminSetSyndicResponse).toHaveBeenCalledWith('c1', 'Pintor vem dia 30.')
    );
  });

  it('encaminhada sem resposta: cobrar síndica e mostrar a última cobrança', async () => {
    const d = detail('FORWARDED');
    vi.mocked(adminDetail)
      .mockResolvedValueOnce(d)
      .mockResolvedValueOnce({
        ...d,
        complaint: { ...d.complaint, lastChargedAt: '2026-12-29T15:00:00Z' },
      });
    vi.mocked(previewChargeEmail).mockResolvedValue({ subject: 'Retorno', body: 'Item #7' });
    vi.mocked(getSyndicEmail).mockResolvedValue({ to: 's@example.com', cc: [] });
    vi.mocked(getSyndicContact).mockRejectedValue(new Error('fora'));
    vi.mocked(confirmChargeByEmail).mockResolvedValue({
      count: 1,
      chargedAt: '2026-12-29T15:00:00Z',
    });
    renderAt();
    expect(await screen.findByText('A síndica ainda não foi cobrada.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Cobrar síndica' }));
    await userEvent.click(
      await screen.findByRole('button', { name: 'Já enviei, registrar cobrança' })
    );
    await waitFor(() => expect(confirmChargeByEmail).toHaveBeenCalledWith(['c1'], 'Item #7'));
    expect(await screen.findByText('Última cobrança em 29/12/2026')).toBeInTheDocument();
  });

  it('encaminhada respondida e no prazo: sem botão de cobrar', async () => {
    const d = detail('FORWARDED');
    vi.mocked(adminDetail).mockResolvedValue({
      ...d,
      complaint: { ...d.complaint, syndicResponse: 'Ok', dueDate: '2999-01-01' },
    });
    renderAt();
    await screen.findByText('A síndica ainda não foi cobrada.');
    expect(screen.queryByRole('button', { name: 'Cobrar síndica' })).not.toBeInTheDocument();
  });

  it('reprova em nome da síndica com motivo', async () => {
    vi.mocked(adminDetail).mockResolvedValue(detail('FORWARDED'));
    vi.mocked(adminDisapprove).mockResolvedValue(detail('DISAPPROVED'));
    renderAt();
    await userEvent.click(await screen.findByRole('button', { name: 'Reprovar (pela síndica)' }));
    await userEvent.type(screen.getByLabelText('Motivo da reprovação'), 'Área privativa');
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar reprovação' }));
    await waitFor(() => expect(adminDisapprove).toHaveBeenCalledWith('c1', 'Área privativa'));
  });

  it('histórico marca o que foi registrado em nome da síndica e mostra a avaliação', async () => {
    const d = detail('RESOLVED');
    vi.mocked(adminDetail).mockResolvedValue({
      ...d,
      complaint: { ...d.complaint, ratingScore: 4, ratingComment: 'Rápido' },
      events: [
        {
          kind: 'STATUS_CHANGED',
          actorName: 'Gestor',
          onBehalfOfSyndic: true,
          fromValue: 'FORWARDED',
          toValue: 'RESOLVED',
          createdAt: '2026-12-20T12:00:00Z',
        },
      ],
    });
    renderAt();
    expect(
      await screen.findByText(/Gestor: Encaminhada → Resolvida \(em nome da síndica\)/)
    ).toBeInTheDocument();
    expect(screen.getByText(/Avaliação do morador: ★★★★ \(4\/5\) — Rápido/)).toBeInTheDocument();
  });

  it('histórico diz por onde foi encaminhada e cobrada', async () => {
    const d = detail('FORWARDED');
    const event = {
      actorName: 'Gestor',
      fromValue: null,
      toValue: null,
      createdAt: '2026-12-20T12:00:00Z',
    };
    vi.mocked(adminDetail).mockResolvedValue({
      ...d,
      events: [
        {
          ...event,
          kind: 'STATUS_CHANGED',
          fromValue: 'READY',
          toValue: 'FORWARDED',
          channel: 'EMAIL',
        },
        { ...event, kind: 'CHARGED', channel: 'EMAIL' },
        { ...event, kind: 'CHARGED' },
      ],
    });
    renderAt();
    expect(await screen.findByText(/→ Encaminhada por e-mail$/)).toBeInTheDocument();
    expect(screen.getByText('Gestor cobrou a síndica por e-mail')).toBeInTheDocument();
    expect(screen.getByText('Gestor cobrou a síndica')).toBeInTheDocument();
  });
});
