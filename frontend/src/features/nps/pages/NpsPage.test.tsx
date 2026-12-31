import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/features/auth/useAuth', () => ({ useAuth: vi.fn() }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('../api/npsApi', async (original) => ({
  ...(await original<typeof import('../api/npsApi')>()),
  getMyNps: vi.fn(),
  getNpsResults: vi.fn(),
  getNpsComments: vi.fn(),
  rateArea: vi.fn(),
}));

import { toast } from 'sonner';
import { useAuth } from '@/features/auth/useAuth';
import { stubScreen } from '@/test-screen';
import {
  getMyNps,
  getNpsComments,
  getNpsResults,
  rateArea,
  type AreaResult,
  type AreaStatus,
  type NpsArea,
} from '../api/npsApi';
import { AREAS } from '../labels';
import { NpsPage } from './NpsPage';

const free = (area: NpsArea): AreaStatus => ({
  area,
  canRate: true,
  availableFrom: null,
  mine: null,
});
const few = (area: NpsArea): AreaResult => ({ area, result: null, quarters: [] });

function mine(...overrides: AreaStatus[]) {
  vi.mocked(getMyNps).mockResolvedValue({
    hasUnit: true,
    areas: AREAS.map((a) => overrides.find((o) => o.area === a) ?? free(a)),
  });
}

function open({
  path = '/avaliacao',
  unitId = 'u1' as string | null,
  authorities = [] as string[],
} = {}) {
  vi.mocked(useAuth).mockReturnValue({ user: { id: 'me', unitId, authorities } } as never);
  return render(
    <MemoryRouter initialEntries={[path]}>
      <NpsPage />
    </MemoryRouter>
  );
}

const area = async (name: string) => within(await screen.findByRole('region', { name }));

beforeEach(() => {
  vi.clearAllMocks();
  mine();
  vi.mocked(getNpsResults).mockResolvedValue(AREAS.map(few));
  vi.mocked(getNpsComments).mockResolvedValue([]);
});
afterEach(() => vi.unstubAllGlobals());

describe('NpsPage — avaliar', () => {
  it('avisa da trava de 3 meses e do sigilo antes de qualquer envio', async () => {
    open();
    expect(await screen.findByText(/depois de 3 meses/)).toBeInTheDocument();
    expect(screen.getByText(/A gestão lê os comentários sem saber quem escreveu/)).toBeVisible();
    expect(screen.getAllByRole('region')).toHaveLength(6);
  });

  it('só envia depois de confirmar, e então mostra a data em que pode alterar', async () => {
    vi.mocked(rateArea).mockResolvedValue({
      area: 'CONCIERGE',
      canRate: false,
      availableFrom: '2027-03-31',
      mine: { score: 9, comment: 'Atenciosos' },
    });
    open();
    const card = await area('Portaria');
    expect(card.getAllByRole('radio')).toHaveLength(11);
    const submit = card.getByRole('button', { name: 'Enviar avaliação de Portaria' });
    expect(submit).toBeDisabled();

    await userEvent.click(card.getByRole('radio', { name: '9' }));
    await userEvent.type(card.getByLabelText('Comentário (opcional)'), ' Atenciosos ');
    await userEvent.click(submit);
    expect(rateArea).not.toHaveBeenCalled();
    expect(card.getByText(/só poderá mudar a nota e o comentário daqui a 3 meses/)).toBeVisible();
    expect(card.getByRole('button', { name: 'Confirmar envio' })).toHaveFocus();

    await userEvent.click(card.getByRole('button', { name: 'Confirmar envio' }));
    expect(rateArea).toHaveBeenCalledWith('CONCIERGE', 9, 'Atenciosos');
    expect(
      await card.findByText('Você poderá alterar a partir de 31/03/2027.')
    ).toBeInTheDocument();
    expect(card.getByText('Sua nota: 9')).toBeInTheDocument();
    expect(card.queryByRole('radio')).not.toBeInTheDocument();
  });

  it('"Voltar" desiste do envio e mantém o que foi preenchido', async () => {
    open();
    const card = await area('Limpeza');
    await userEvent.click(card.getByRole('radio', { name: '0' }));
    await userEvent.click(card.getByRole('button', { name: /Enviar avaliação/ }));
    await userEvent.click(card.getByRole('button', { name: 'Voltar' }));
    expect(rateArea).not.toHaveBeenCalled();
    expect(card.getByRole('radio', { name: '0' })).toBeChecked();
  });

  it('outro morador da unidade vê só que já avaliaram e a data liberada', async () => {
    mine({ area: 'SYNDIC', canRate: false, availableFrom: '2027-02-10', mine: null });
    open();
    const card = await area('Síndica');
    expect(card.getByText('Sua unidade já avaliou esta área.')).toBeInTheDocument();
    expect(card.getByText('Você poderá alterar a partir de 10/02/2027.')).toBeInTheDocument();
    expect(card.queryByText(/nota/i)).not.toBeInTheDocument();
  });

  it('passados 3 meses, mostra a anterior e deixa avaliar de novo', async () => {
    mine({
      area: 'COUNCIL',
      canRate: true,
      availableFrom: '2026-10-01',
      mine: { score: 4, comment: null },
    });
    open();
    const card = await area('Conselho');
    expect(card.getByText('Sua avaliação anterior: nota 4')).toBeInTheDocument();
    expect(card.getAllByRole('radio')).toHaveLength(11);
  });

  it('se outro morador avaliou primeiro, explica e atualiza a tela', async () => {
    vi.mocked(rateArea).mockRejectedValue({
      response: { data: { code: 'LOCKED', message: 'Sua unidade já avaliou esta área.' } },
    });
    open();
    const card = await area('Portaria');
    await userEvent.click(card.getByRole('radio', { name: '5' }));
    await userEvent.click(card.getByRole('button', { name: /Enviar avaliação/ }));
    await userEvent.click(card.getByRole('button', { name: 'Confirmar envio' }));
    await waitFor(() => expect(getMyNps).toHaveBeenCalledTimes(2));
    expect(toast.error).toHaveBeenCalledWith('Sua unidade já avaliou esta área.');
  });
});

describe('NpsPage — resultados', () => {
  const RESULT: AreaResult = {
    area: 'CLEANING',
    result: { nps: -17, total: 6, promoters: 2, passives: 1, detractors: 3 },
    quarters: [
      { year: 2026, quarter: 3, nps: -33, total: 3 },
      { year: 2026, quarter: 4, nps: -17, total: 6 },
    ],
  };

  it.each([true, false])(
    'mostra NPS, distribuição e evolução, ou "Poucas avaliações" (computador: %s)',
    async (desktop) => {
      stubScreen(desktop);
      vi.mocked(getNpsResults).mockResolvedValue(
        AREAS.map((a) => (a === 'CLEANING' ? RESULT : few(a)))
      );
      open({ path: '/avaliacao?aba=resultados' });

      const name = desktop ? /^Limpeza/ : undefined;
      const items = await screen.findAllByRole(desktop ? 'row' : 'listitem', { name });
      const item = within(items.find((i) => i.textContent?.startsWith('Limpeza'))!);
      expect(item.getAllByText('−17').length).toBeGreaterThan(0);
      expect(item.getByText(/Promotores: 2 \(33%\)/)).toBeInTheDocument();
      expect(item.getByText(/Neutros: 1 \(17%\)/)).toBeInTheDocument();
      expect(item.getByText(/Detratores: 3 \(50%\)/)).toBeInTheDocument();
      expect(item.getByText('Subiu 16 em relação ao anterior')).toBeInTheDocument();
      expect(screen.getAllByText(/^Poucas avaliações para mostrar o resultado/)).toHaveLength(5);
      expect(screen.getByText(/O NPS vai de/)).toBeInTheDocument();
    }
  );

  it('sem unidade abre nos resultados e não oferece avaliar', async () => {
    open({ unitId: null });
    expect(await screen.findByText(/O NPS vai de/)).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Avaliar' })).not.toBeInTheDocument();
    expect(screen.getByText(/Só quem mora em uma unidade aprovada/)).toBeInTheDocument();
    expect(getMyNps).not.toHaveBeenCalled();
  });
});

describe('NpsPage — comentários', () => {
  it('sem permission (inclusive Síndico) não há aba nem consulta, mesmo pelo endereço', async () => {
    open({ path: '/avaliacao?aba=comentarios', authorities: ['COMPLAINT_RESPOND', 'USER_VIEW'] });
    await area('Portaria');
    expect(screen.queryByRole('tab', { name: 'Comentários' })).not.toBeInTheDocument();
    expect(getNpsComments).not.toHaveBeenCalled();
  });

  it.each([true, false])('gestão filtra por área e período (computador: %s)', async (desktop) => {
    stubScreen(desktop);
    vi.mocked(getNpsComments).mockResolvedValue([
      { area: 'CLEANING', month: '2026-12', group: 'DETRACTOR', comment: 'Hall sujo' },
      { area: 'SYNDIC', month: '2026-12', group: 'PROMOTER', comment: 'Ótima gestão' },
      { area: 'CLEANING', month: '2026-09', group: 'PASSIVE', comment: 'Pode melhorar' },
    ]);
    open({ path: '/avaliacao?aba=comentarios', authorities: ['NPS_COMMENT_VIEW'] });
    expect(await screen.findByText('Hall sujo')).toBeInTheDocument();

    await userEvent.selectOptions(screen.getByLabelText('Área'), 'Limpeza');
    expect(screen.queryByText('Ótima gestão')).not.toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText('Período'), 'setembro de 2026');
    expect(screen.getByText('Pode melhorar')).toBeInTheDocument();
    expect(screen.queryByText('Hall sujo')).not.toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText('Área'), 'Síndica');
    expect(screen.getByText('Nenhum comentário com este filtro.')).toBeInTheDocument();
  });
});
