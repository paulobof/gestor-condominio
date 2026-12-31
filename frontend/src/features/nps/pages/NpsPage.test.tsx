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
  rateAreas: vi.fn(),
}));

import { toast } from 'sonner';
import { useAuth } from '@/features/auth/useAuth';
import { stubScreen } from '@/test-screen';
import {
  getMyNps,
  getNpsComments,
  getNpsResults,
  rateAreas,
  type MyNps,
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

/** A área no celular (card) ou no computador (linha da tabela). */
const area = async (name: string, desktop = false) =>
  within(
    desktop
      ? await screen.findByRole('row', { name: new RegExp(`^${name}`) })
      : await screen.findByRole('region', { name })
  );

beforeEach(() => {
  vi.clearAllMocks();
  mine();
  vi.mocked(getNpsResults).mockResolvedValue(AREAS.map(few));
  vi.mocked(getNpsComments).mockResolvedValue([]);
});
afterEach(() => vi.unstubAllGlobals());

describe.each([false, true])('NpsPage — avaliar (computador: %s)', (desktop) => {
  beforeEach(() => stubScreen(desktop));

  it('avisa da trava de 3 meses e do sigilo, e mostra as seis áreas', async () => {
    open();
    expect(await screen.findByText(/depois de 3 meses/)).toBeInTheDocument();
    expect(screen.getByText(/A gestão lê os comentários sem saber quem escreveu/)).toBeVisible();
    if (desktop) {
      const table = screen.getByRole('table', { name: 'Avaliação das áreas' });
      expect(within(table).getAllByRole('row')).toHaveLength(7);
      for (const header of ['Área', 'Nota', 'Comentário', 'Situação'])
        expect(within(table).getByRole('columnheader', { name: header })).toBeInTheDocument();
    } else {
      expect(screen.getAllByRole('region')).toHaveLength(6);
    }
  });

  it('avalia várias áreas e envia tudo num envio só, depois de confirmar', async () => {
    const sent: MyNps = {
      hasUnit: true,
      areas: AREAS.map((a) =>
        a === 'CONCIERGE'
          ? {
              area: a,
              canRate: false,
              availableFrom: '2027-03-31',
              mine: { score: 9, comment: 'Atenciosos' },
            }
          : a === 'CLEANING'
            ? {
                area: a,
                canRate: false,
                availableFrom: '2027-03-31',
                mine: { score: 3, comment: null },
              }
            : free(a)
      ),
    };
    vi.mocked(rateAreas).mockResolvedValue(sent);
    open();
    const submit = await screen.findByRole('button', { name: 'Enviar avaliação' });
    expect(submit).toBeDisabled();
    expect(screen.getByText('0 de 6 áreas preenchidas')).toBeInTheDocument();

    const portaria = await area('Portaria', desktop);
    expect(portaria.getAllByRole('radio')).toHaveLength(11);
    await userEvent.click(portaria.getByRole('radio', { name: '9' }));
    await userEvent.type(portaria.getByLabelText(/Comentário/), ' Atenciosos ');
    await userEvent.click((await area('Limpeza', desktop)).getByRole('radio', { name: '3' }));
    expect(screen.getByText('2 de 6 áreas preenchidas')).toBeInTheDocument();

    await userEvent.click(submit);
    expect(rateAreas).not.toHaveBeenCalled();
    expect(screen.getByText('Enviar a avaliação de 2 áreas?')).toBeVisible();
    expect(
      screen.getByText(/só poderá mudar essas notas e comentários daqui a 3 meses/)
    ).toBeVisible();
    expect(screen.getByRole('button', { name: 'Confirmar envio' })).toHaveFocus();

    await userEvent.click(screen.getByRole('button', { name: 'Confirmar envio' }));
    expect(rateAreas).toHaveBeenCalledOnce();
    expect(rateAreas).toHaveBeenCalledWith([
      { area: 'CONCIERGE', score: 9, comment: 'Atenciosos' },
      { area: 'CLEANING', score: 3, comment: null },
    ]);
    expect(toast.success).toHaveBeenCalledWith('Avaliação enviada. Obrigado!');
    const after = await area('Portaria', desktop);
    expect(
      await after.findByText('Você poderá alterar a partir de 31/03/2027.')
    ).toBeInTheDocument();
    expect(after.getByText('Sua nota: 9')).toBeInTheDocument();
    expect(after.queryByRole('radio')).not.toBeInTheDocument();
    expect(screen.getByText('0 de 4 áreas preenchidas')).toBeInTheDocument();
  });

  it('"Limpar" tira a nota de uma área e "Voltar" desiste mantendo o preenchido', async () => {
    open();
    const limpeza = await area('Limpeza', desktop);
    await userEvent.click(limpeza.getByRole('radio', { name: '0' }));
    await userEvent.click(limpeza.getByRole('button', { name: 'Limpar nota de Limpeza' }));
    expect(limpeza.getByRole('radio', { name: '0' })).not.toBeChecked();
    expect(screen.getByRole('button', { name: 'Enviar avaliação' })).toBeDisabled();

    await userEvent.click(limpeza.getByRole('radio', { name: '7' }));
    await userEvent.click(screen.getByRole('button', { name: 'Enviar avaliação' }));
    expect(screen.getByText('Enviar a avaliação de 1 área?')).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: 'Voltar' }));
    expect(rateAreas).not.toHaveBeenCalled();
    expect(limpeza.getByRole('radio', { name: '7' })).toBeChecked();
  });

  it('área travada fica só para leitura e fora do envio', async () => {
    mine({ area: 'SYNDIC', canRate: false, availableFrom: '2027-02-10', mine: null });
    open();
    const sindica = await area('Síndica', desktop);
    expect(sindica.getByText('Sua unidade já avaliou esta área.')).toBeInTheDocument();
    expect(sindica.getByText('Você poderá alterar a partir de 10/02/2027.')).toBeInTheDocument();
    expect(sindica.queryByRole('radio')).not.toBeInTheDocument();
    expect(sindica.queryByText(/nota/i)).not.toBeInTheDocument();
    expect(screen.getByText('0 de 5 áreas preenchidas')).toBeInTheDocument();
  });

  it('passados 3 meses, mostra a anterior e deixa avaliar de novo', async () => {
    mine({
      area: 'COUNCIL',
      canRate: true,
      availableFrom: '2026-10-01',
      mine: { score: 4, comment: null },
    });
    open();
    const conselho = await area('Conselho', desktop);
    expect(conselho.getByText('Sua avaliação anterior: nota 4')).toBeInTheDocument();
    expect(conselho.getAllByRole('radio')).toHaveLength(11);
  });

  it('se alguma área já foi avaliada por outro morador, nada é enviado e a tela é atualizada', async () => {
    vi.mocked(rateAreas).mockRejectedValue({
      response: {
        data: { code: 'LOCKED', message: 'Nada foi enviado: sua unidade já avaliou Portaria.' },
      },
    });
    open();
    await userEvent.click((await area('Portaria', desktop)).getByRole('radio', { name: '5' }));
    await userEvent.click(screen.getByRole('button', { name: 'Enviar avaliação' }));
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar envio' }));
    await waitFor(() => expect(getMyNps).toHaveBeenCalledTimes(2));
    expect(toast.error).toHaveBeenCalledWith('Nada foi enviado: sua unidade já avaliou Portaria.');
  });

  it('com todas as áreas travadas não há o que enviar', async () => {
    vi.mocked(getMyNps).mockResolvedValue({
      hasUnit: true,
      areas: AREAS.map((a) => ({
        area: a,
        canRate: false,
        availableFrom: '2027-02-10',
        mine: null,
      })),
    });
    open();
    expect(
      await screen.findByText(
        'Sua unidade já avaliou todas as áreas. Volte quando elas forem liberadas.'
      )
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Enviar avaliação' })).not.toBeInTheDocument();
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
    await screen.findByRole('region', { name: 'Portaria' });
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
