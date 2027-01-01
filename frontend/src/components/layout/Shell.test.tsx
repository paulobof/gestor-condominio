import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/features/auth/useAuth', () => ({ useAuth: vi.fn() }));
// ThemeToggle depende de matchMedia, que o jsdom nao tem — irrelevante para o que se testa aqui.
vi.mock('@/components/theme/ThemeToggle', () => ({ ThemeToggle: () => null }));

import { Shell } from './Shell';
import { useAuth } from '@/features/auth/useAuth';
import { LoginPromptContext } from '@/features/auth/LoginPromptProvider';

const useAuthMock = vi.mocked(useAuth);
const logout = vi.fn();

function renderShell(user: unknown, promptLogin = vi.fn()) {
  useAuthMock.mockReturnValue({ user, logout } as never);
  render(
    <MemoryRouter>
      <LoginPromptContext.Provider value={{ promptLogin }}>
        <Shell />
      </LoginPromptContext.Provider>
    </MemoryRouter>
  );
  return promptLogin;
}

beforeEach(() => vi.clearAllMocks());

describe('Shell', () => {
  it('visitante vê "Entrar" como botão que abre o popup, e nenhum "Sair"', async () => {
    // Todo pedido de entrada e popup: o header nao joga mais o visitante numa tela de senha.
    const promptLogin = renderShell(null);
    expect(screen.queryByRole('link', { name: /^entrar$/i })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /entrar/i }));
    expect(promptLogin).toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: /sair/i })).not.toBeInTheDocument();
  });

  it('a home serve visitante e morador — "Início" aponta para a raiz nos dois casos', () => {
    renderShell(null);
    expect(screen.getAllByRole('link', { name: /início/i })[0]).toHaveAttribute('href', '/');
  });

  it('autenticado vê o nome e o botão de sair', () => {
    renderShell({ id: 'u1', fullName: 'Maria Souza', greetingName: 'Maria', authorities: [] });
    expect(screen.getByText('Maria')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /sair/i })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /^entrar$/i })).not.toBeInTheDocument();
  });

  it('a barra do topo segue o tema (fundo do card), sem cor escura fixa', () => {
    renderShell(null);
    const header = screen.getByRole('banner');
    expect(header).toHaveClass('bg-card', 'text-foreground');
    expect(header.getAttribute('style') ?? '').not.toContain('brand-ink');
  });

  it('menu e conteúdo rolam de forma independente, sob um topo opaco', () => {
    renderShell({ id: 'u1', fullName: 'Ana', authorities: [] });
    const main = screen.getByRole('main');
    expect(main.className).toContain('overflow-y-auto');

    const sidebarDesktop = screen
      .getAllByRole('navigation', { name: 'Navegação principal' })[0]
      .closest('aside');
    expect(sidebarDesktop?.className).toContain('overflow-y-auto');
    expect(sidebarDesktop?.className).not.toContain('sticky');

    // o conteúdo não passa por trás de uma faixa transparente: o topo tem fundo próprio
    const header = screen.getByRole('banner');
    expect(header.parentElement?.className).toContain('bg-background');
  });

  it('primeiro foco é o "Pular para o conteúdo", que leva ao <main id="conteudo">', async () => {
    renderShell(null);
    await userEvent.tab();
    const skip = screen.getByRole('link', { name: 'Pular para o conteúdo' });
    expect(skip).toHaveFocus();
    expect(skip).toHaveAttribute('href', '#conteudo');
    const main = screen.getByRole('main');
    expect(main).toHaveAttribute('id', 'conteudo');
    expect(main).toHaveAttribute('tabindex', '-1');
  });

  it('menu do celular: aria-expanded, foco no primeiro item, Esc fecha e devolve o foco', async () => {
    const user = userEvent.setup();
    renderShell({ id: 'u1', fullName: 'Ana', authorities: [] });
    const button = screen.getByRole('button', { name: 'Abrir menu' });
    expect(button).toHaveAttribute('aria-expanded', 'false');

    await user.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'true');
    const dialog = screen.getByRole('dialog', { name: 'Menu' });
    expect(button).toHaveAttribute('aria-controls', dialog.id);
    const firstItem = within(dialog).getAllByRole('link')[0];
    expect(firstItem).toHaveFocus();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'Menu' })).not.toBeInTheDocument();
    expect(button).toHaveFocus();
  });
});
