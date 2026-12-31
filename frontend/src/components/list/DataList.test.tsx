import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DataList } from './DataList';

function screenWidth(desktop: boolean) {
  vi.stubGlobal('matchMedia', () => ({
    matches: desktop,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}

function renderList({ onAction = () => {}, onOpen = () => {} } = {}) {
  render(
    <DataList
      rows={[{ id: '1', name: 'Primeiro' }]}
      getKey={(r) => r.id}
      caption="Itens"
      onOpen={onOpen}
      columns={[
        { header: 'Nome', cell: (r) => r.name },
        { header: 'Estado', cell: () => 'Ativo' },
        { header: 'Ações', cell: () => <button onClick={onAction}>Agir</button> },
      ]}
      card={(r) => <li>{r.name}</li>}
    />
  );
}

afterEach(() => vi.unstubAllGlobals());

describe('DataList', () => {
  it('celular: só os cards existem, sem a tabela escondida', () => {
    screenWidth(false);
    renderList();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.getAllByText('Primeiro')).toHaveLength(1);
  });

  it('computador: tabela com nome e colunas, e o clique na linha abre o item', async () => {
    screenWidth(true);
    const onOpen = vi.fn();
    renderList({ onOpen });
    expect(screen.getByRole('table', { name: 'Itens' })).toBeInTheDocument();
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
    expect(screen.getAllByText('Primeiro')).toHaveLength(1);
    await userEvent.click(screen.getByText('Ativo'));
    expect(onOpen).toHaveBeenCalledWith({ id: '1', name: 'Primeiro' });
  });

  it('botão dentro da linha age sem abrir o item', async () => {
    screenWidth(true);
    const onAction = vi.fn();
    const onOpen = vi.fn();
    renderList({ onAction, onOpen });
    await userEvent.click(screen.getByRole('button', { name: 'Agir' }));
    expect(onAction).toHaveBeenCalledOnce();
    expect(onOpen).not.toHaveBeenCalled();
  });
});
