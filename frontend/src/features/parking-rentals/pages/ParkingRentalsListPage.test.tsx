import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { stubScreen } from '@/test-screen';

vi.mock('../api/parkingRentalsApi', () => ({ listParkingRentals: vi.fn() }));
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

import { ParkingRentalsListPage } from './ParkingRentalsListPage';
import { listParkingRentals } from '../api/parkingRentalsApi';

const listMock = vi.mocked(listParkingRentals);

function rental(over: Record<string, unknown> = {}) {
  return {
    id: 'r1',
    tower: 'A',
    floor: '-1',
    spotNumber: '045',
    monthlyPrice: 350,
    status: 'ACTIVE',
    authorUserId: 'u1',
    createdAt: '2026-06-14T00:00:00Z',
    authorName: null,
    contactPhone: null,
    contactWhatsapp: null,
    ...over,
  };
}

function page(content: ReturnType<typeof rental>[]) {
  return { content, totalElements: content.length, totalPages: 1, number: 0 } as never;
}

function renderPage() {
  return render(
    <MemoryRouter>
      <ParkingRentalsListPage />
    </MemoryRouter>
  );
}

beforeEach(() => vi.clearAllMocks());

describe('ParkingRentalsListPage', () => {
  it('renderiza os cards com torre/andar/vaga e valor/mês', async () => {
    listMock.mockResolvedValue(page([rental()]));
    renderPage();
    expect(await screen.findByText('Torre A · Andar -1 · Vaga 045')).toBeInTheDocument();
    expect(screen.getByText(/R\$\s?350,00\/mês/)).toBeInTheDocument();
  });

  it('vazio: explica para que serve e oferece anunciar', async () => {
    listMock.mockResolvedValue(page([]));
    renderPage();
    expect(await screen.findByText(/nenhuma vaga anunciada/i)).toHaveTextContent(
      /vagas de garagem/
    );
    expect(screen.getByRole('link', { name: 'Anunciar a primeira vaga' })).toHaveAttribute(
      'href',
      '/vagas/aluguel/novo'
    );
  });

  it('filtra por status ao clicar na aba', async () => {
    listMock.mockResolvedValue(page([]));
    renderPage();
    await screen.findByText(/nenhuma vaga anunciada/i);
    await userEvent.click(screen.getByRole('tab', { name: 'Alugados' }));
    await waitFor(() => expect(listMock).toHaveBeenCalledWith('RENTED'));
  });

  it('tem botão de anunciar vaga', async () => {
    listMock.mockResolvedValue(page([]));
    renderPage();
    expect(await screen.findByRole('link', { name: /anunciar vaga/i })).toHaveAttribute(
      'href',
      '/vagas/aluguel/novo'
    );
  });
});

describe('ParkingRentalsListPage no computador', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('tabela com link para o anúncio e valor', async () => {
    stubScreen(true);
    listMock.mockResolvedValue(page([rental()]));
    render(
      <MemoryRouter>
        <ParkingRentalsListPage />
      </MemoryRouter>
    );
    const table = await screen.findByRole('table', { name: 'Vagas: Ativos' });
    expect(within(table).getByRole('link', { name: 'Vaga 045' })).toBeInTheDocument();
    expect(within(table).getByText(/350,00/)).toBeInTheDocument();
  });
});
