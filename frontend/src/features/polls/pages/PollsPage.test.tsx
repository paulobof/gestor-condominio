import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../api/pollsApi', async (original) => ({
  ...(await original<typeof import('../api/pollsApi')>()),
  listPolls: vi.fn(),
}));

vi.mock('@/features/auth/useAuth', () => ({ useAuth: vi.fn() }));

import { useAuth } from '@/features/auth/useAuth';
import { listPolls, type Participation, type PollStatus } from '../api/pollsApi';
import { PollsPage } from './PollsPage';

const summary = (id: string, status: PollStatus, p: Partial<Participation> = {}) => ({
  id,
  title: `Enquete ${id}`,
  description: null,
  status,
  closesAt: '2027-01-20T21:00:00Z',
  closedAt: status === 'CLOSED' ? '2027-01-15T15:00:00Z' : null,
  participation: { canVote: true, unitVoted: false, votedByMe: false, ...p },
});

beforeEach(() => {
  vi.mocked(useAuth).mockReturnValue({ user: { id: 'u1', authorities: [] } } as never);
});

const empty = { content: [], totalElements: 0, totalPages: 0, number: 0 };

describe('PollsPage', () => {
  it('vazio para morador: explica quem abre e quando aparece', async () => {
    vi.mocked(listPolls).mockResolvedValue(empty);
    render(
      <MemoryRouter>
        <PollsPage />
      </MemoryRouter>
    );
    expect(await screen.findByText(/nenhuma enquete por enquanto/i)).toHaveTextContent(
      /administração/
    );
    expect(screen.queryByRole('link', { name: /criar enquete/i })).not.toBeInTheDocument();
  });

  it('vazio para quem gerencia: leva à criação', async () => {
    vi.mocked(useAuth).mockReturnValue({
      user: { id: 'u1', authorities: ['POLL_MANAGE'] },
    } as never);
    vi.mocked(listPolls).mockResolvedValue(empty);
    render(
      <MemoryRouter>
        <PollsPage />
      </MemoryRouter>
    );
    expect(await screen.findByRole('link', { name: /criar enquete/i })).toHaveAttribute(
      'href',
      '/admin/enquetes'
    );
  });

  it('diz a situação de cada enquete para quem está logado', async () => {
    vi.mocked(listPolls).mockResolvedValue({
      content: [
        summary('1', 'OPEN'),
        summary('2', 'OPEN', { unitVoted: true, votedByMe: true }),
        summary('3', 'OPEN', { unitVoted: true }),
        summary('4', 'OPEN', { canVote: false }),
        summary('5', 'CLOSED', { canVote: false }),
      ],
      totalElements: 5,
      totalPages: 1,
      number: 0,
    });
    render(
      <MemoryRouter>
        <PollsPage />
      </MemoryRouter>
    );
    const expected = [
      ['1', 'Votar'],
      ['2', 'Você já votou'],
      ['3', 'Sua unidade já votou'],
      ['4', 'Só moradores com unidade votam'],
      ['5', 'Ver resultado'],
    ];
    for (const [id, text] of expected) {
      const link = await screen.findByRole('link', { name: new RegExp(`Enquete ${id}`) });
      expect(link).toHaveTextContent(text);
      expect(link).toHaveAttribute('href', `/enquetes/${id}`);
    }
    expect(screen.getByText('Encerrada em 15/01/2027 às 12:00')).toBeInTheDocument();
  });
});
