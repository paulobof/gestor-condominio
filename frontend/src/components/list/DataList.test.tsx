import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { stubScreen } from '@/test-screen';
import { DataList, type DataListProps } from './DataList';

interface Item {
  id: string;
  name: string;
  due: string | null;
  kind: string;
}

const ITEMS: Item[] = [
  { id: '1', name: 'Bomba', due: '2026-12-10', kind: 'Obra' },
  { id: '2', name: 'Água', due: null, kind: 'Limpeza' },
  { id: '3', name: 'Portão', due: '2026-11-02', kind: 'Obra' },
];

function renderList(props: Partial<DataListProps<Item>> = {}, onAction = () => {}) {
  return render(
    <DataList
      rows={ITEMS}
      getKey={(r) => r.id}
      caption="Itens"
      noun={['item', 'itens']}
      columns={[
        { header: 'Nome', cell: (r) => r.name, sort: (r) => r.name },
        { header: 'Prazo', cell: (r) => r.due ?? 'Sem prazo', sort: (r) => r.due },
        { header: 'Ações', cell: () => <button onClick={onAction}>Agir</button> },
      ]}
      card={(r) => <li>{r.name}</li>}
      {...props}
    />
  );
}

/** Primeira coluna de cada linha, na ordem da tela. */
const names = () => screen.getAllByRole('rowheader').map((h) => h.textContent);

afterEach(() => vi.unstubAllGlobals());

describe('DataList no celular', () => {
  it('só os cards existem, sem tabela nem barra escondidas', () => {
    stubScreen(false);
    renderList({ search: (r) => r.name });
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
    expect(screen.getAllByText('Bomba')).toHaveLength(1);
  });
});

describe('DataList no computador', () => {
  it('tabela com nome, contagem e clique na linha que abre o item', async () => {
    stubScreen(true);
    const onOpen = vi.fn();
    renderList({ onOpen });
    expect(screen.getByRole('table', { name: 'Itens' })).toBeInTheDocument();
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('3 itens');
    await userEvent.click(screen.getByText('Sem prazo'));
    expect(onOpen).toHaveBeenCalledWith(ITEMS[1]);
  });

  it('botão dentro da linha age sem abrir o item', async () => {
    stubScreen(true);
    const onAction = vi.fn();
    const onOpen = vi.fn();
    renderList({ onOpen }, onAction);
    await userEvent.click(screen.getAllByRole('button', { name: 'Agir' })[0]);
    expect(onAction).toHaveBeenCalledOnce();
    expect(onOpen).not.toHaveBeenCalled();
  });

  it('ordena pela coluna, anuncia o sentido, deixa vazios no fim e volta à ordem original', async () => {
    stubScreen(true);
    renderList();
    const sortBy = (name: string) => userEvent.click(screen.getByRole('button', { name }));
    await sortBy('Nome');
    expect(names()).toEqual(['Água', 'Bomba', 'Portão']);
    expect(screen.getByRole('columnheader', { name: 'Nome' })).toHaveAttribute(
      'aria-sort',
      'ascending'
    );
    await sortBy('Prazo');
    expect(names()).toEqual(['Portão', 'Bomba', 'Água']);
    await sortBy('Prazo');
    expect(names()).toEqual(['Bomba', 'Portão', 'Água']);
    await sortBy('Prazo');
    expect(names()).toEqual(['Bomba', 'Água', 'Portão']);
    expect(screen.queryByRole('button', { name: 'Ações' })).not.toBeInTheDocument();
  });

  it('busca sem acento, filtra por coluna e conta o resultado', async () => {
    stubScreen(true);
    renderList({
      search: (r) => `${r.name} ${r.kind}`,
      filters: [{ label: 'Tipo', value: (r) => r.kind }],
    });
    await userEvent.type(screen.getByRole('searchbox', { name: 'Buscar' }), 'agua');
    expect(names()).toEqual(['Água']);
    expect(screen.getByRole('status')).toHaveTextContent('1 de 3 itens');

    await userEvent.selectOptions(screen.getByLabelText('Tipo'), 'Obra');
    expect(screen.getByText('Nada encontrado com esta busca ou filtro.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Limpar' }));
    expect(names()).toHaveLength(3);
  });

  it('selecionar todos vale só para o que está à vista e pode ser selecionado', async () => {
    stubScreen(true);
    const onChange = vi.fn();
    renderList({
      search: (r) => r.kind,
      selection: {
        selected: new Set(['2']),
        onChange,
        labelOf: (r) => r.name,
        canSelect: (r) => r.id !== '3',
      },
    });
    expect(screen.queryByRole('checkbox', { name: 'Selecionar Portão' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('checkbox', { name: 'Selecionar Bomba' }));
    expect(onChange).toHaveBeenLastCalledWith(new Set(['1', '2']));
    await userEvent.type(screen.getByRole('searchbox'), 'obra');
    await userEvent.click(screen.getByRole('checkbox', { name: 'Selecionar todos' }));
    expect(onChange).toHaveBeenLastCalledWith(new Set(['1', '2']));
  });

  it('avisa quando nem tudo foi carregado', () => {
    stubScreen(true);
    renderList({ total: 5000 });
    expect(screen.getByRole('status')).toHaveTextContent(
      '3 itens (lista parcial: há 5.000 no total)'
    );
  });

  it('carregando, erro e vazio aparecem no lugar da tabela', async () => {
    stubScreen(true);
    const onRetry = vi.fn();
    const { rerender } = renderList({ rows: [], loading: true });
    expect(screen.getByText('Carregando…')).toBeInTheDocument();
    const again = (props: Partial<DataListProps<Item>>) =>
      rerender(
        <DataList
          rows={[]}
          getKey={(r) => r.id}
          caption="Itens"
          noun={['item', 'itens']}
          columns={[]}
          card={() => null}
          {...props}
        />
      );
    again({ error: 'Falhou.', onRetry, empty: 'Nada.' });
    await userEvent.click(
      within(screen.getByRole('alert')).getByRole('button', { name: 'Tentar de novo' })
    );
    expect(onRetry).toHaveBeenCalledOnce();
    again({ empty: 'Nada por aqui.' });
    expect(screen.getByText('Nada por aqui.')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });
});

it('painel abaixo da linha ocupa só as colunas que cabem na tela', () => {
  vi.stubGlobal('matchMedia', (q: string) => ({
    matches: q.includes('1280'),
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  render(
    <DataList
      rows={['a']}
      getKey={(r) => r}
      caption="Itens"
      columns={[
        { header: 'Nome', cell: (r) => r },
        { header: 'Extra', from: 'wide', cell: () => 'x' },
      ]}
      card={() => null}
      below={() => 'painel'}
    />
  );
  expect(screen.queryByRole('columnheader', { name: 'Extra' })).not.toBeInTheDocument();
  expect(screen.getByText('painel')).toHaveAttribute('colspan', '1');
  vi.unstubAllGlobals();
});
