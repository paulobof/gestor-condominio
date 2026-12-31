import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { stubScreen } from '@/test-screen';

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock('../api/complaintsApi', async (orig) => {
  const actual = await orig<typeof import('../api/complaintsApi')>();
  return {
    ...actual,
    adminCatalog: vi.fn(),
    createType: vi.fn(),
    updateType: vi.fn(),
    createSubtype: vi.fn(),
    updateSubtype: vi.fn(),
    createLocation: vi.fn(),
    updateLocation: vi.fn(),
    moveCatalogItem: vi.fn(),
    setTypeShowOnBoard: vi.fn(),
  };
});

import { ComplaintCatalogPage } from './ComplaintCatalogPage';
import {
  adminCatalog,
  createSubtype,
  createType,
  moveCatalogItem,
  setTypeShowOnBoard,
  updateLocation,
  updateSubtype,
} from '../api/complaintsApi';
import { toast } from 'sonner';

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(adminCatalog).mockResolvedValue({
    types: [
      {
        id: 't1',
        name: 'Manutenção',
        active: true,
        sortOrder: 1,
        showOnBoard: true,
        subtypes: [{ id: 's1', name: 'Pintura', active: true, sortOrder: 1 }],
      },
    ],
    locations: [
      { id: 'l1', name: 'Torre 1', active: true, sortOrder: 1 },
      { id: 'l2', name: 'Garagem', active: true, sortOrder: 2 },
    ],
  });
});

function renderPage(section: 'types' | 'locations' = 'types') {
  return render(
    <MemoryRouter>
      <ComplaintCatalogPage section={section} />
    </MemoryRouter>
  );
}

describe('ComplaintCatalogPage', () => {
  it('cada endereço mostra só a sua parte, com atalho para a outra', async () => {
    const { unmount } = renderPage('types');
    expect(await screen.findByText('Manutenção')).toBeInTheDocument();
    expect(screen.queryByText('Torre 1')).not.toBeInTheDocument();
    const secoes = within(screen.getByRole('navigation', { name: 'Partes do catálogo' }));
    expect(secoes.getByRole('link', { name: 'Tipos e subtipos' })).toHaveAttribute(
      'aria-current',
      'page'
    );
    expect(secoes.getByRole('link', { name: 'Locais' })).toHaveAttribute(
      'href',
      '/admin/reclamacoes/catalogo/locais'
    );
    unmount();

    renderPage('locations');
    expect(await screen.findByText('Torre 1')).toBeInTheDocument();
    expect(screen.queryByText('Manutenção')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Tipos e subtipos' })).toHaveAttribute(
      'href',
      '/admin/reclamacoes/catalogo'
    );
  });

  it('tipo: desmarcar "Aparece no mural" chama a API', async () => {
    vi.mocked(setTypeShowOnBoard).mockResolvedValue({} as never);
    renderPage();
    const box = await screen.findByRole('checkbox', { name: 'Manutenção: aparece no mural' });
    expect(box).toBeChecked();
    await userEvent.click(box);
    await waitFor(() => expect(setTypeShowOnBoard).toHaveBeenCalledWith('t1', false));
  });

  it('cria tipo novo com a próxima ordem', async () => {
    vi.mocked(createType).mockResolvedValue({} as never);
    renderPage();
    await screen.findByText('Manutenção');
    await userEvent.type(screen.getByLabelText('Novo tipo'), 'Jardinagem');
    await userEvent.click(screen.getByRole('button', { name: 'Adicionar tipo' }));
    await waitFor(() =>
      expect(createType).toHaveBeenCalledWith({ name: 'Jardinagem', sortOrder: 2, active: true })
    );
    expect(adminCatalog).toHaveBeenCalledTimes(2); // recarrega
  });

  it('cria subtipo dentro do tipo', async () => {
    vi.mocked(createSubtype).mockResolvedValue({} as never);
    renderPage();
    const group = await screen.findByRole('group', { name: 'Manutenção' });
    await userEvent.type(within(group).getByLabelText('Novo subtipo'), 'Elevador');
    await userEvent.click(within(group).getByRole('button', { name: 'Adicionar subtipo' }));
    await waitFor(() =>
      expect(createSubtype).toHaveBeenCalledWith('t1', {
        name: 'Elevador',
        sortOrder: 2,
        active: true,
      })
    );
  });

  it('desativa local', async () => {
    vi.mocked(updateLocation).mockResolvedValue({} as never);
    renderPage('locations');
    await screen.findByText('Torre 1');
    await userEvent.click(screen.getByRole('button', { name: 'Desativar Torre 1' }));
    await waitFor(() =>
      expect(updateLocation).toHaveBeenCalledWith('l1', {
        name: 'Torre 1',
        sortOrder: 1,
        active: false,
      })
    );
  });

  it('nome duplicado mostra erro do backend', async () => {
    vi.mocked(createType).mockRejectedValue({
      response: { data: { message: 'Já existe um item com esse nome.' } },
    });
    renderPage();
    await screen.findByText('Manutenção');
    await userEvent.type(screen.getByLabelText('Novo tipo'), 'manutenção');
    await userEvent.click(screen.getByRole('button', { name: 'Adicionar tipo' }));
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('Já existe um item com esse nome.')
    );
  });

  it('move local para baixo e recarrega; pontas ficam desabilitadas', async () => {
    vi.mocked(moveCatalogItem).mockResolvedValue(undefined);
    renderPage('locations');
    await screen.findByText('Torre 1');
    expect(screen.getByRole('button', { name: 'Mover Torre 1 para cima' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Mover Garagem para baixo' })).toBeDisabled();

    await userEvent.click(screen.getByRole('button', { name: 'Mover Torre 1 para baixo' }));
    await waitFor(() => expect(moveCatalogItem).toHaveBeenCalledWith('locations', 'l1', 'DOWN'));
    expect(adminCatalog).toHaveBeenCalledTimes(2);
  });

  it('move tipo e subtipo com o tipo certo de item', async () => {
    vi.mocked(adminCatalog).mockResolvedValue({
      types: [
        {
          id: 't1',
          name: 'Manutenção',
          active: true,
          sortOrder: 1,
          showOnBoard: true,
          subtypes: [
            { id: 's1', name: 'Pintura', active: true, sortOrder: 1 },
            { id: 's2', name: 'Elétrica', active: true, sortOrder: 2 },
          ],
        },
        { id: 't2', name: 'Limpeza', active: true, sortOrder: 2, showOnBoard: true, subtypes: [] },
      ],
      locations: [],
    });
    vi.mocked(moveCatalogItem).mockResolvedValue(undefined);
    renderPage();
    await screen.findByText('Limpeza');

    await userEvent.click(screen.getByRole('button', { name: 'Mover Limpeza para cima' }));
    await waitFor(() => expect(moveCatalogItem).toHaveBeenCalledWith('types', 't2', 'UP'));

    await userEvent.click(screen.getByRole('button', { name: 'Mover Elétrica para cima' }));
    await waitFor(() => expect(moveCatalogItem).toHaveBeenCalledWith('subtypes', 's2', 'UP'));
  });
});

describe('ComplaintCatalogPage no computador', () => {
  beforeEach(() => stubScreen(true));
  afterEach(() => vi.unstubAllGlobals());

  it('tipos e subtipos numa tabela só; renomear e adicionar subtipo na linha', async () => {
    vi.mocked(updateSubtype).mockResolvedValue({} as never);
    vi.mocked(createSubtype).mockResolvedValue({} as never);
    renderPage();
    const table = await screen.findByRole('table', { name: 'Tipos e subtipos' });
    expect(within(table).getByText('Subtipo de Manutenção')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Renomear Pintura' }));
    const field = screen.getByLabelText('Novo nome de Pintura');
    expect(field).toHaveFocus();
    await userEvent.clear(field);
    await userEvent.type(field, 'Pintura externa{Enter}');
    expect(updateSubtype).toHaveBeenCalledWith('s1', {
      name: 'Pintura externa',
      sortOrder: 1,
      active: true,
    });

    await userEvent.click(screen.getByRole('button', { name: 'Adicionar subtipo em Manutenção' }));
    await userEvent.type(screen.getByLabelText('Novo subtipo de Manutenção'), 'Elevador');
    await userEvent.click(screen.getByRole('button', { name: 'Adicionar' }));
    expect(createSubtype).toHaveBeenCalledWith('t1', {
      name: 'Elevador',
      sortOrder: 2,
      active: true,
    });
  });

  it('locais ordenam por coluna e guardam a posição do formulário', async () => {
    renderPage('locations');
    await screen.findByRole('table', { name: 'Locais' });
    await userEvent.click(screen.getByRole('button', { name: 'Nome' }));
    const [first] = screen.getAllByRole('rowheader');
    expect(first).toHaveTextContent('Garagem');
    expect(screen.getByRole('button', { name: 'Mover Garagem para baixo' })).toBeDisabled();
  });
});
