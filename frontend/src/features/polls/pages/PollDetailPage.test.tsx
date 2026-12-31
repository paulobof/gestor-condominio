import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AxiosError } from 'axios';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../api/pollsApi', async (original) => ({
  ...(await original<typeof import('../api/pollsApi')>()),
  getPoll: vi.fn(),
  votePoll: vi.fn(),
}));
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

import { toast } from 'sonner';
import { getPoll, votePoll, type Poll } from '../api/pollsApi';
import { PollDetailPage } from './PollDetailPage';

const getMock = vi.mocked(getPoll);
const voteMock = vi.mocked(votePoll);

const OPTIONS = [
  { id: 'a', label: 'Azul' },
  { id: 'b', label: 'Verde' },
];

function poll(over: Partial<Poll> = {}): Poll {
  return {
    id: 'p1',
    title: 'Cor da fachada',
    status: 'OPEN',
    closesAt: '2027-01-20T21:00:00Z',
    options: OPTIONS,
    participation: { canVote: true, unitVoted: false, votedByMe: false },
    ...over,
  };
}

const VOTED = { canVote: true, unitVoted: true, votedByMe: true };

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/enquetes/p1']}>
      <Routes>
        <Route path="/enquetes/:id" element={<PollDetailPage />} />
      </Routes>
    </MemoryRouter>
  );
}

beforeEach(() => vi.resetAllMocks());

describe('PollDetailPage', () => {
  it('primeiro voto: só envia depois de escolher, sem pedir troca', async () => {
    getMock.mockResolvedValue(poll());
    voteMock.mockResolvedValue(poll({ participation: VOTED, myOptionId: 'b' }));
    renderPage();

    const send = await screen.findByRole('button', { name: 'Confirmar voto' });
    expect(send).toBeDisabled();
    expect(screen.getByText('Encerra em 20/01/2027 às 18:00')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('radio', { name: 'Verde' }));
    await userEvent.click(send);

    expect(voteMock).toHaveBeenCalledWith('p1', 'b', false);
    expect(await screen.findByText('Seu voto está registrado')).toBeInTheDocument();
    expect(screen.getByText('Verde')).toBeInTheDocument();
    expect(screen.queryByText(/%|\d votos?/)).not.toBeInTheDocument();
  });

  it('troca do próprio voto: parte da escolha atual e pede a troca', async () => {
    getMock.mockResolvedValue(poll({ participation: VOTED, myOptionId: 'a' }));
    voteMock.mockResolvedValue(poll({ participation: VOTED, myOptionId: 'b' }));
    renderPage();

    await userEvent.click(await screen.findByRole('button', { name: 'Trocar voto' }));
    expect(screen.getByRole('radio', { name: 'Azul' })).toBeChecked();
    expect(screen.getByRole('button', { name: 'Confirmar troca' })).toBeDisabled();
    await userEvent.click(screen.getByRole('radio', { name: 'Verde' }));
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar troca' }));
    expect(voteMock).toHaveBeenCalledWith('p1', 'b', true);
  });

  it('outro morador votou: avisa sem dizer a escolha e deixa trocar', async () => {
    getMock.mockResolvedValue(
      poll({ participation: { canVote: true, unitVoted: true, votedByMe: false } })
    );
    renderPage();
    expect(await screen.findByText('Sua unidade já votou')).toBeInTheDocument();
    expect(screen.queryByText(/Azul|Verde/)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Trocar voto' }));
    for (const radio of screen.getAllByRole('radio')) expect(radio).not.toBeChecked();
  });

  it('sem unidade: vê as opções e a explicação, sem votar', async () => {
    getMock.mockResolvedValue(
      poll({ participation: { canVote: false, unitVoted: false, votedByMe: false } })
    );
    renderPage();
    expect(await screen.findByText('Você não pode votar nesta enquete')).toBeInTheDocument();
    expect(screen.getByText('Azul')).toBeInTheDocument();
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /votar|voto/i })).not.toBeInTheDocument();
  });

  it('voto recusado (unidade votou antes): mostra o motivo e recarrega', async () => {
    getMock
      .mockResolvedValueOnce(poll())
      .mockResolvedValue(
        poll({ participation: { canVote: true, unitVoted: true, votedByMe: false } })
      );
    voteMock.mockRejectedValue(
      new AxiosError('x', undefined, undefined, undefined, {
        status: 409,
        data: { message: 'Sua unidade já votou nesta enquete.' },
      } as never)
    );
    renderPage();
    await userEvent.click(await screen.findByRole('radio', { name: 'Azul' }));
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar voto' }));
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('Sua unidade já votou nesta enquete.')
    );
    expect(await screen.findByText('Sua unidade já votou')).toBeInTheDocument();
  });

  it('encerrada: votos, percentual e participação em texto', async () => {
    getMock.mockResolvedValue(
      poll({
        status: 'CLOSED',
        closedAt: '2027-01-20T21:00:00Z',
        participatingUnits: 3,
        options: [
          { id: 'a', label: 'Azul', votes: 1, percent: 33.3 },
          { id: 'b', label: 'Verde', votes: 2, percent: 66.7 },
        ],
      })
    );
    renderPage();
    expect(await screen.findByText('3 unidades participaram.')).toBeInTheDocument();
    const [azul, verde] = screen.getAllByRole('listitem');
    expect(azul).toHaveTextContent('Azul33,3% · 1 voto');
    expect(verde).toHaveTextContent('Verde66,7% · 2 votosMais votada');
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
  });
});
