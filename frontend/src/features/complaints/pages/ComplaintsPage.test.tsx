import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { stubScreen } from '@/test-screen';

vi.mock('../api/complaintsApi', async (orig) => {
  const actual = await orig<typeof import('../api/complaintsApi')>();
  return {
    ...actual,
    listBoard: vi.fn(),
    listMine: vi.fn(),
    listUnit: vi.fn(),
    getCatalog: vi.fn(),
  };
});

vi.mock('@/features/auth/useAuth', () => ({ useAuth: vi.fn() }));

import { ComplaintsPage } from './ComplaintsPage';
import { useAuth } from '@/features/auth/useAuth';
import { getCatalog, listBoard, listMine, listUnit, type Complaint } from '../api/complaintsApi';

const base: Complaint = {
  id: 'c1',
  code: 123,
  typeId: 't1',
  typeName: 'Manutenção',
  subtypeId: 's1',
  subtypeName: 'Pintura',
  locationId: 'l1',
  locationName: 'Torre 2',
  locationDetail: 'hall',
  description: 'Parede descascando',
  status: 'FORWARDED',
  dueDate: '2026-11-30',
  rejectionReason: null,
  resolutionNote: null,
  syndicResponse: 'Pintor vem dia 30.',
  syndicResponseAt: null,
  createdAt: '2026-10-10T12:00:00Z',
  forwardedAt: '2026-10-17T12:00:00Z',
  resolvedAt: null,
  editable: false,
  photos: [],
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(useAuth).mockReturnValue({ user: { id: 'u1', unitId: 'unit1' } } as never);
  vi.mocked(getCatalog).mockResolvedValue({ types: [], locations: [] });
  vi.mocked(listBoard).mockResolvedValue({
    content: [base],
    totalElements: 1,
    totalPages: 1,
    number: 0,
  });
  vi.mocked(listMine).mockResolvedValue([
    { ...base, id: 'c2', code: 124, status: 'REJECTED', rejectionReason: 'Duplicado do #123' },
  ]);
});

function renderPage() {
  return render(
    <MemoryRouter>
      <ComplaintsPage />
    </MemoryRouter>
  );
}

afterEach(() => vi.unstubAllGlobals());

describe('ComplaintsPage', () => {
  it('mural mostra encaminhadas com prazo', async () => {
    renderPage();
    expect(await screen.findByText('#123')).toBeInTheDocument();
    expect(screen.getByText('Manutenção › Pintura')).toBeInTheDocument();
    expect(screen.getByText('Prazo: 30/11/2026')).toBeInTheDocument();
    // "Encaminhada" também é opção do filtro de status: procurar dentro do card
    const card = screen.getByRole('link', { name: /#123/ });
    expect(within(card).getByText('Encaminhada')).toBeInTheDocument();
    expect(within(card).getByText('Síndica: Pintor vem dia 30.')).toBeInTheDocument();
  });

  it('aba "Minhas reclamações" mostra o motivo da recusa', async () => {
    renderPage();
    await userEvent.click(screen.getByRole('tab', { name: 'Minhas reclamações' }));
    expect(await screen.findByText('Motivo: Duplicado do #123')).toBeInTheDocument();
  });

  it('filtro de status recarrega o mural', async () => {
    renderPage();
    await screen.findByText('#123');
    await userEvent.selectOptions(screen.getByLabelText('Status'), 'RESOLVED');
    expect(listBoard).toHaveBeenLastCalledWith({
      typeId: undefined,
      locationId: undefined,
      status: 'RESOLVED',
      page: 0,
    });
  });

  it('mural mostra a aceita com a situação clara e filtra por ela', async () => {
    vi.mocked(listBoard).mockResolvedValue({
      content: [{ ...base, status: 'READY', dueDate: null, syndicResponse: null }],
      totalElements: 1,
      totalPages: 1,
      number: 0,
    });
    renderPage();
    const card = await screen.findByRole('link', { name: /#123/ });
    expect(within(card).getByText('Aceita – aguardando envio à síndica')).toBeInTheDocument();
    const filter = screen.getByLabelText('Status');
    expect(
      within(filter)
        .getAllByRole('option')
        .map((o) => o.textContent)
    ).toEqual(['Todos', 'Aceita – aguardando envio à síndica', 'Encaminhada', 'Resolvida']);
    await userEvent.selectOptions(filter, 'READY');
    expect(listBoard).toHaveBeenLastCalledWith({
      typeId: undefined,
      locationId: undefined,
      status: 'READY',
      page: 0,
    });
  });

  it('mural explica o que aparece e o estado vazio', async () => {
    vi.mocked(listBoard).mockResolvedValue({
      content: [],
      totalElements: 0,
      totalPages: 0,
      number: 0,
    });
    renderPage();
    expect(
      await screen.findByText('Nenhuma reclamação aceita, encaminhada ou resolvida.')
    ).toBeInTheDocument();
    expect(screen.getByText(/Reclamações aceitas pela gestão/)).toBeInTheDocument();
  });

  it('filtro de tipo do mural não lista tipos que não vão ao mural', async () => {
    vi.mocked(getCatalog).mockResolvedValue({
      types: [
        {
          id: 't1',
          name: 'Manutenção',
          active: true,
          sortOrder: 1,
          showOnBoard: true,
          subtypes: [],
        },
        {
          id: 't9',
          name: 'Convivência',
          active: true,
          sortOrder: 4,
          showOnBoard: false,
          subtypes: [],
        },
      ],
      locations: [],
    });
    renderPage();
    const select = screen.getByLabelText('Tipo');
    expect(await within(select).findByRole('option', { name: 'Manutenção' })).toBeInTheDocument();
    expect(within(select).queryByRole('option', { name: 'Convivência' })).toBeNull();
  });

  it('sem unidade (ex.: gestor): não mostra "Nova reclamação"', async () => {
    vi.mocked(useAuth).mockReturnValue({ user: { id: 'u1', unitId: null } } as never);
    renderPage();
    await screen.findByText('#123');
    expect(screen.queryByRole('link', { name: /nova reclamação/i })).toBeNull();
  });

  it('tem link para nova reclamação', async () => {
    renderPage();
    expect(screen.getByRole('link', { name: /nova reclamação/i })).toHaveAttribute(
      'href',
      '/reclamacoes/nova'
    );
  });

  it('"Carregar mais" acrescenta a próxima página do mural', async () => {
    vi.mocked(listBoard)
      .mockResolvedValueOnce({ content: [base], totalElements: 2, totalPages: 2, number: 0 })
      .mockResolvedValueOnce({
        content: [{ ...base, id: 'c9', code: 200 }],
        totalElements: 2,
        totalPages: 2,
        number: 1,
      });
    renderPage();
    await screen.findByText('#123');
    await userEvent.click(screen.getByRole('button', { name: 'Carregar mais' }));
    expect(await screen.findByText('#200')).toBeInTheDocument();
    expect(screen.getByText('#123')).toBeInTheDocument();
    expect(listBoard).toHaveBeenLastCalledWith({
      typeId: undefined,
      locationId: undefined,
      status: undefined,
      page: 1,
    });
    expect(screen.queryByRole('button', { name: 'Carregar mais' })).not.toBeInTheDocument();
  });

  it('trocar filtro volta para a primeira página', async () => {
    vi.mocked(listBoard)
      .mockResolvedValueOnce({ content: [base], totalElements: 2, totalPages: 2, number: 0 })
      .mockResolvedValueOnce({
        content: [{ ...base, id: 'c9', code: 200 }],
        totalElements: 2,
        totalPages: 2,
        number: 1,
      });
    renderPage();
    await screen.findByText('#123');
    await userEvent.click(screen.getByRole('button', { name: 'Carregar mais' }));
    await screen.findByText('#200');
    await userEvent.selectOptions(screen.getByLabelText('Status'), 'RESOLVED');
    expect(listBoard).toHaveBeenLastCalledWith({
      typeId: undefined,
      locationId: undefined,
      status: 'RESOLVED',
      page: 0,
    });
  });

  it('aba "Da minha unidade" lista as reclamações da unidade', async () => {
    vi.mocked(listUnit).mockResolvedValue([
      { ...base, id: 'c3', code: 130, status: 'IN_REVIEW', description: 'Vazamento na área' },
    ]);
    renderPage();
    await userEvent.click(await screen.findByRole('tab', { name: 'Da minha unidade' }));
    expect(await screen.findByText(/#130/)).toBeInTheDocument();
    expect(listUnit).toHaveBeenCalled();
  });

  it('sem unidade não mostra a aba da unidade', async () => {
    vi.mocked(useAuth).mockReturnValue({ user: { id: 'u1', unitId: null } } as never);
    renderPage();
    await screen.findByRole('tab', { name: 'Mural' });
    expect(screen.queryByRole('tab', { name: 'Da minha unidade' })).not.toBeInTheDocument();
  });
});

describe('ComplaintsPage no computador', () => {
  beforeEach(() => stubScreen(true));

  it('mural vira tabela com o mural inteiro, sem coluna de autor', async () => {
    renderPage();
    const table = await screen.findByRole('table', { name: 'Mural de reclamações' });
    expect(listBoard).toHaveBeenCalledWith({ page: 0, size: 100 });
    expect(within(table).getByRole('link', { name: /#123/ })).toHaveAttribute(
      'href',
      '/reclamacoes/c1'
    );
    expect(within(table).getByText('Pintor vem dia 30.')).toBeInTheDocument();
    expect(within(table).queryByRole('columnheader', { name: 'Quem reclamou' })).toBeNull();
  });

  it('minhas reclamações: tabela com o motivo da recusa', async () => {
    renderPage();
    await userEvent.click(screen.getByRole('tab', { name: 'Minhas reclamações' }));
    const table = await screen.findByRole('table', { name: 'Minhas reclamações' });
    expect(within(table).getByText('Motivo: Duplicado do #123')).toBeInTheDocument();
  });
});
