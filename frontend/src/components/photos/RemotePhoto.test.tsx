import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/api', () => ({ api: { get: vi.fn() } }));

import { api } from '@/lib/api';
import { RemotePhoto } from './RemotePhoto';

const get = vi.mocked(api.get);
const PATH = '/complaints/c1/photos/p1/file';
const revoke = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  globalThis.URL.createObjectURL = vi.fn(() => 'blob:foto');
  globalThis.URL.revokeObjectURL = revoke;
  get.mockResolvedValue({ data: new Blob(['x'], { type: 'image/jpeg' }) });
});

describe('RemotePhoto', () => {
  it('baixa pela API autenticada, mostra a miniatura e libera a URL ao sair', async () => {
    const { unmount } = render(<RemotePhoto path={PATH} alt="Foto 1" />);
    expect(await screen.findByRole('img', { name: 'Foto 1' })).toHaveAttribute('src', 'blob:foto');
    expect(get).toHaveBeenCalledWith(PATH, { responseType: 'blob' });
    expect(revoke).not.toHaveBeenCalled();
    unmount();
    expect(revoke).toHaveBeenCalledWith('blob:foto');
  });

  it('amplia no clique e fecha com Esc, devolvendo o foco', async () => {
    render(<RemotePhoto path={PATH} alt="Foto 1" />);
    const open = await screen.findByRole('button', { name: 'Ampliar: Foto 1' });
    await userEvent.click(open);
    expect(screen.getByRole('dialog', { name: 'Foto 1' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Fechar' })).toHaveFocus();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(open).toHaveFocus();
  });

  it('falha no download mostra aviso e tenta de novo', async () => {
    get.mockRejectedValueOnce(new Error('404'));
    render(<RemotePhoto path={PATH} alt="Foto 1" />);
    expect(await screen.findByText('Não foi possível carregar a foto')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByRole('img', { name: 'Foto 1' })).toBeInTheDocument();
  });

  it('imagem que o navegador não consegue exibir também mostra o aviso', async () => {
    render(<RemotePhoto path={PATH} alt="Foto 1" />);
    fireEvent.error(await screen.findByRole('img', { name: 'Foto 1' }));
    expect(screen.getByText('Não foi possível carregar a foto')).toBeInTheDocument();
  });

  it('dentro de link não cria botões, nem quando falha', async () => {
    get.mockRejectedValueOnce(new Error('404'));
    render(<RemotePhoto path={PATH} alt="Foto 1" zoomable={false} />);
    expect(await screen.findByRole('img', { name: 'Foto 1 (não carregou)' })).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
