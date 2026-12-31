import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DataList } from './DataList';

function screenWidth(desktop: boolean) {
  vi.stubGlobal('matchMedia', () => ({
    matches: desktop,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}

function renderList(onAction = () => {}) {
  render(
    <MemoryRouter>
      <Routes>
        <Route
          path="/"
          element={
            <DataList
              rows={[{ id: '1', name: 'Primeiro' }]}
              getKey={(r) => r.id}
              caption="Itens"
              rowTo={(r) => `/item/${r.id}`}
              columns={[
                { header: 'Nome', cell: (r) => <Link to={`/item/${r.id}`}>{r.name}</Link> },
                { header: 'Estado', cell: () => 'Ativo' },
                { header: 'Ações', cell: () => <button onClick={onAction}>Agir</button> },
              ]}
              card={(r) => <li>{r.name}</li>}
            />
          }
        />
        <Route path="/item/1" element={<p>Detalhe</p>} />
      </Routes>
    </MemoryRouter>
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
    renderList();
    expect(screen.getByRole('table', { name: 'Itens' })).toBeInTheDocument();
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
    expect(screen.getAllByText('Primeiro')).toHaveLength(1);
    await userEvent.click(screen.getByText('Ativo'));
    expect(screen.getByText('Detalhe')).toBeInTheDocument();
  });

  it('botão dentro da linha age sem abrir o item', async () => {
    screenWidth(true);
    const onAction = vi.fn();
    renderList(onAction);
    await userEvent.click(screen.getByRole('button', { name: 'Agir' }));
    expect(onAction).toHaveBeenCalledOnce();
    expect(screen.queryByText('Detalhe')).not.toBeInTheDocument();
  });
});
