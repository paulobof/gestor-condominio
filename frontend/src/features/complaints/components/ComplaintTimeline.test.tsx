import { render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Complaint } from '../api/complaintsApi';
import { ComplaintTimeline } from './ComplaintTimeline';

const c = {
  id: 'c1',
  status: 'FORWARDED',
  createdAt: '2026-12-01T12:00:00Z',
  dueDate: '2026-12-21',
  forwardedAt: null,
  resolvedAt: null,
  progress: {
    reopenedAt: null,
    receivedAt: '2026-12-02T12:00:00Z',
    acceptedAt: '2026-12-03T12:00:00Z',
    forwardedAt: '2026-12-05T01:30:00Z',
    closedAt: null,
  },
} as Complaint;

beforeEach(() => vi.useFakeTimers({ now: new Date('2026-12-30T15:00:00Z') }));
afterEach(() => vi.useRealTimers());

describe('ComplaintTimeline', () => {
  it('mostra cada etapa com data no fuso de São Paulo e o prazo vencido por extenso', () => {
    render(<ComplaintTimeline c={c} />);
    const items = within(screen.getByRole('list', { name: 'Andamento' })).getAllByRole('listitem');
    expect(items.map((i) => i.textContent)).toEqual([
      'Enviada01/12/2026 às 09:00',
      'Recebida pela gestão02/12/2026 às 09:00',
      'Aceita pela gestão03/12/2026 às 09:00',
      'Enviada para a síndica04/12/2026 às 22:30',
      'Prazo de conclusão21/12/2026Vencido há 9 dias',
      'ConclusãoPendente',
    ]);
    expect(items[3]).toHaveAttribute('aria-current', 'step');
  });

  it('sem prazo: diz que a síndica ainda não definiu', () => {
    render(<ComplaintTimeline c={{ ...c, dueDate: null }} />);
    expect(screen.getByText('A síndica ainda não definiu')).toBeInTheDocument();
  });

  it('reaberta: avisa que as datas são do novo ciclo', () => {
    render(
      <ComplaintTimeline
        c={{ ...c, progress: { ...c.progress!, reopenedAt: '2026-12-01T18:00:00Z' } }}
      />
    );
    expect(screen.getByText('Reaberta pelo morador')).toBeInTheDocument();
    expect(screen.getByText(/deste novo ciclo/)).toBeInTheDocument();
  });
});
