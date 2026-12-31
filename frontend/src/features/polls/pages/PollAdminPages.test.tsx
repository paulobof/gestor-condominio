import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { stubScreen } from '@/test-screen';

vi.mock('../api/pollsApi', async (original) => ({
  ...(await original<typeof import('../api/pollsApi')>()),
  listAdminPolls: vi.fn(),
  getAdminPoll: vi.fn(),
  createPoll: vi.fn(),
  openPoll: vi.fn(),
  extendPoll: vi.fn(),
  closePoll: vi.fn(),
}));
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

import {
  closePoll,
  createPoll,
  extendPoll,
  getAdminPoll,
  listAdminPolls,
  openPoll,
  type PollAdmin,
} from '../api/pollsApi';
import { PollAdminDetailPage } from './PollAdminDetailPage';
import { PollFormPage } from './PollFormPage';
import { PollsAdminPage } from './PollsAdminPage';

function poll(over: Partial<PollAdmin> = {}): PollAdmin {
  return {
    id: 'p1',
    title: 'Cor da fachada',
    description: null,
    status: 'OPEN',
    createdAt: '2027-01-01T12:00:00Z',
    openedAt: '2027-01-02T12:00:00Z',
    closesAt: '2027-01-20T21:00:00Z',
    closedAt: null,
    participatingUnits: 7,
    options: [
      { id: 'a', label: 'Azul' },
      { id: 'b', label: 'Verde' },
    ],
    ...over,
  };
}

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/admin/enquetes" element={<PollsAdminPage />} />
        <Route path="/admin/enquetes/nova" element={<PollFormPage />} />
        <Route path="/admin/enquetes/:id" element={<PollAdminDetailPage />} />
        <Route path="/admin/enquetes/:id/editar" element={<PollFormPage />} />
      </Routes>
    </MemoryRouter>
  );
}

beforeEach(() => vi.resetAllMocks());
afterEach(() => vi.unstubAllGlobals());

describe('Gestão de enquetes', () => {
  it.each([true, false])('lista mostra só quantas unidades votaram (tabela: %s)', async (desk) => {
    stubScreen(desk);
    vi.mocked(listAdminPolls).mockResolvedValue({
      content: [poll()],
      totalElements: 1,
      totalPages: 1,
      number: 0,
    });
    renderAt('/admin/enquetes');
    expect(await screen.findByText('Cor da fachada')).toBeInTheDocument();
    expect(screen.queryAllByRole('table')).toHaveLength(desk ? 1 : 0);
    expect(screen.getByText(desk ? '7' : '7 unidades votaram')).toBeInTheDocument();
    expect(screen.queryByText(/%/)).not.toBeInTheDocument();
  });

  it('aberta: sem totais por opção; encerra só depois de confirmar', async () => {
    vi.mocked(getAdminPoll).mockResolvedValue(poll());
    vi.mocked(closePoll).mockResolvedValue(
      poll({
        status: 'CLOSED',
        closedAt: '2027-01-10T12:00:00Z',
        options: [
          { id: 'a', label: 'Azul', votes: 7, percent: 100 },
          { id: 'b', label: 'Verde', votes: 0, percent: 0 },
        ],
      })
    );
    renderAt('/admin/enquetes/p1');
    expect(await screen.findByText('7 unidades votaram até agora')).toBeInTheDocument();
    expect(screen.queryByText(/%/)).not.toBeInTheDocument();
    expect(screen.queryByText('Editar rascunho')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Encerrar agora' }));
    expect(closePoll).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Encerrar e divulgar' }));
    expect(closePoll).toHaveBeenCalledWith('p1');
    expect(await screen.findByText('Resultado')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Encerrar agora' })).not.toBeInTheDocument();
  });

  it('prorrogar: só para depois do prazo atual, no horário de São Paulo', async () => {
    vi.mocked(getAdminPoll).mockResolvedValue(poll());
    vi.mocked(extendPoll).mockResolvedValue(poll({ closesAt: '2027-01-25T13:30:00Z' }));
    renderAt('/admin/enquetes/p1');
    const field = await screen.findByLabelText('Prorrogar até');
    expect(field).toHaveValue('2027-01-20T18:00');
    const button = screen.getByRole('button', { name: 'Prorrogar prazo' });
    fireEvent.change(field, { target: { value: '2027-01-19T18:00' } });
    expect(button).toBeDisabled();
    fireEvent.change(field, { target: { value: '2027-01-25T10:30' } });
    await userEvent.click(button);
    expect(extendPoll).toHaveBeenCalledWith('p1', '2027-01-25T13:30:00.000Z');
  });

  it('rascunho: edita e abre com confirmação', async () => {
    vi.mocked(getAdminPoll).mockResolvedValue(poll({ status: 'DRAFT', openedAt: null }));
    vi.mocked(openPoll).mockResolvedValue(poll());
    renderAt('/admin/enquetes/p1');
    expect(await screen.findByRole('link', { name: 'Editar rascunho' })).toHaveAttribute(
      'href',
      '/admin/enquetes/p1/editar'
    );
    await userEvent.click(screen.getByRole('button', { name: 'Abrir votação' }));
    await userEvent.click(screen.getByRole('button', { name: 'Abrir agora' }));
    expect(openPoll).toHaveBeenCalledWith('p1');
  });

  it('enquete aberta não abre no formulário', async () => {
    vi.mocked(getAdminPoll).mockResolvedValue(poll());
    renderAt('/admin/enquetes/p1/editar');
    expect(await screen.findByText('7 unidades votaram até agora')).toBeInTheDocument();
  });

  it('criar: valida e envia as opções e o prazo', async () => {
    vi.mocked(createPoll).mockResolvedValue(poll({ status: 'DRAFT' }));
    vi.mocked(getAdminPoll).mockResolvedValue(poll({ status: 'DRAFT' }));
    renderAt('/admin/enquetes/nova');
    const save = screen.getByRole('button', { name: 'Salvar rascunho' });
    await userEvent.click(save);
    expect(screen.getAllByRole('alert')).toHaveLength(3);
    expect(createPoll).not.toHaveBeenCalled();

    await userEvent.type(screen.getByLabelText('Pergunta'), ' Cor da fachada ');
    await userEvent.type(screen.getByLabelText('Opção 1'), 'Azul');
    await userEvent.type(screen.getByLabelText('Opção 2'), 'azul');
    fireEvent.change(screen.getByLabelText(/^Encerramento/), {
      target: { value: '2099-01-20T18:00' },
    });
    await userEvent.click(save);
    expect(screen.getByRole('alert')).toHaveTextContent('Há opções repetidas.');

    await userEvent.click(screen.getByRole('button', { name: 'Adicionar opção' }));
    const third = screen.getByLabelText('Opção 3');
    expect(third).toHaveFocus();
    await userEvent.type(third, 'Verde');
    await userEvent.click(screen.getByRole('button', { name: 'Remover opção 2' }));
    await userEvent.click(save);
    expect(createPoll).toHaveBeenCalledWith({
      title: 'Cor da fachada',
      description: null,
      options: ['Azul', 'Verde'],
      closesAt: '2099-01-20T21:00:00.000Z',
    });
    const aside = await screen.findByRole('complementary');
    expect(within(aside).getByRole('button', { name: 'Abrir votação' })).toBeInTheDocument();
  });
});
