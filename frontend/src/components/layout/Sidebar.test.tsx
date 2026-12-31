import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link, MemoryRouter } from 'react-router-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/features/auth/useAuth', () => ({ useAuth: vi.fn() }));
const { promptLoginMock } = vi.hoisted(() => ({ promptLoginMock: vi.fn() }));
vi.mock('@/features/auth/useLoginPrompt', () => ({
  useLoginPrompt: () => ({ promptLogin: promptLoginMock }),
}));

import { Sidebar } from './Sidebar';
import { useAuth } from '@/features/auth/useAuth';

const useAuthMock = vi.mocked(useAuth);

function renderSidebar(authorities: string[] = [], path = '/', unitId: string | null = null) {
  useAuthMock.mockReturnValue({ user: { id: 'u1', authorities, unitId } } as never);
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Sidebar open={true} onClose={() => {}} />
    </MemoryRouter>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('Sidebar', () => {
  it('"Reclamações" só aparece para quem tem unidade ou COMPLAINT_MANAGE', () => {
    const { unmount } = renderSidebar([]);
    expect(screen.queryAllByRole('link', { name: 'Reclamações' })).toHaveLength(0);
    unmount();

    const withUnit = renderSidebar([], '/', 'unit-1');
    expect(screen.getAllByRole('link', { name: 'Reclamações' }).length).toBeGreaterThan(0);
    withUnit.unmount();

    renderSidebar(['COMPLAINT_MANAGE']);
    expect(screen.getAllByRole('link', { name: 'Reclamações' }).length).toBeGreaterThan(0);
  });

  it('visitante vê com cadeado as áreas de morador; clicar pede login', async () => {
    useAuthMock.mockReturnValue({ user: null } as never);
    render(
      <MemoryRouter initialEntries={['/']}>
        <Sidebar open={true} onClose={() => {}} />
      </MemoryRouter>
    );

    for (const label of [
      /avisos/i,
      /enquetes/i,
      /perguntas frequentes/i,
      /documentos/i,
      /vagas/i,
      /reclamações/i,
      /avaliação/i,
    ]) {
      expect(screen.queryByRole('link', { name: label })).not.toBeInTheDocument();
      const buttons = screen.getAllByRole('button', { name: label });
      expect(buttons.length).toBeGreaterThan(0);
      expect(within(buttons[0]).getByLabelText('Requer login')).toBeInTheDocument();
    }

    await userEvent.click(screen.getAllByRole('button', { name: /documentos/i })[0]);
    expect(promptLoginMock).toHaveBeenCalledWith({
      reason: 'Documentos é para quem tem conta.',
      destination: '/documentos',
    });

    for (const label of [/indicações/i, /informações/i, /classificados/i]) {
      expect(screen.getAllByRole('link', { name: label }).length).toBeGreaterThan(0);
    }
  });

  it('visitante não vê áreas administrativas nem a configuração da conta', () => {
    useAuthMock.mockReturnValue({ user: null } as never);
    render(
      <MemoryRouter initialEntries={['/']}>
        <Sidebar open={true} onClose={() => {}} />
      </MemoryRouter>
    );

    for (const label of [
      /cadastros pendentes/i,
      /gestão de usuários/i,
      /gestão de reclamações/i,
      /gestão de enquetes/i,
      /catálogo/i,
      /tipos de reclamação/i,
      /moradores/i,
      /alterar cadastro/i,
    ]) {
      expect(screen.queryByRole('button', { name: label })).not.toBeInTheDocument();
      expect(screen.queryByRole('link', { name: label })).not.toBeInTheDocument();
    }
  });

  it('morador logado não vê cadeado em lugar nenhum', () => {
    renderSidebar([]);
    expect(screen.queryByLabelText('Requer login')).not.toBeInTheDocument();
  });

  it('mostra os atalhos principais com seus destinos', () => {
    renderSidebar();
    // o drawer mobile e a versão desktop renderizam ambos -> usa getAllByRole
    const avisos = screen.getAllByRole('link', { name: /avisos/i });
    expect(avisos[0]).toHaveAttribute('href', '/avisos');
    expect(screen.getAllByRole('link', { name: /classificados/i })[0]).toHaveAttribute(
      'href',
      '/classificados'
    );
  });

  it('esconde "Cadastros pendentes" sem REGISTRATION_VIEW', () => {
    renderSidebar([]);
    expect(screen.queryByRole('link', { name: /cadastros pendentes/i })).not.toBeInTheDocument();
  });

  it('mostra "Cadastros pendentes" com REGISTRATION_VIEW', () => {
    renderSidebar(['REGISTRATION_VIEW']);
    expect(screen.getAllByRole('link', { name: /cadastros pendentes/i })[0]).toHaveAttribute(
      'href',
      '/admin/registrations'
    );
  });

  it('marca a rota ativa com aria-current', () => {
    renderSidebar([], '/avisos');
    expect(screen.getAllByRole('link', { name: /avisos/i })[0]).toHaveAttribute(
      'aria-current',
      'page'
    );
  });

  it('usa cor de texto adaptável (não brand-ink fixo) nos ícones neutros, para contraste no dark', () => {
    renderSidebar();
    // "Início" é item neutro (brand ink) e sempre visível
    const link = screen.getAllByRole('link', { name: /início/i })[0];
    const icon = link.querySelector('svg');
    expect(icon).toBeTruthy();
    const style = icon!.getAttribute('style') ?? '';
    expect(style).toContain('--foreground');
    expect(style).not.toContain('--brand-ink');
  });

  it('não mostra "Privacidade" no menu', () => {
    renderSidebar(['REGISTRATION_VIEW', 'ROLE_ASSIGN']);
    expect(screen.queryByRole('link', { name: /privacidade/i })).not.toBeInTheDocument();
  });

  it('esconde "Gestão de usuários" sem ROLE_ASSIGN', () => {
    renderSidebar([]);
    expect(screen.queryByRole('link', { name: /gestão de usuários/i })).not.toBeInTheDocument();
  });

  it('mostra "Gestão de usuários" com ROLE_ASSIGN', () => {
    renderSidebar(['ROLE_ASSIGN']);
    expect(screen.getAllByRole('link', { name: /gestão de usuários/i })[0]).toHaveAttribute(
      'href',
      '/admin/acessos'
    );
  });

  it('esconde "Moradores" sem RESIDENT_MANAGE', () => {
    renderSidebar([]);
    expect(screen.queryByRole('link', { name: /^moradores$/i })).not.toBeInTheDocument();
  });

  it('mostra "Moradores" com RESIDENT_MANAGE', () => {
    renderSidebar(['RESIDENT_MANAGE']);
    expect(screen.getAllByRole('link', { name: /^moradores$/i })[0]).toHaveAttribute(
      'href',
      '/minha-unidade/moradores'
    );
  });

  it('usa cor de brand do item no estado ativo (não amarelo fixo)', () => {
    // 'Avisos' tem brand red → style ativo deve referenciar --brand-red, nunca --accent
    renderSidebar([], '/avisos');
    const link = screen.getAllByRole('link', { name: /avisos/i })[0];
    const style = link.getAttribute('style') ?? '';
    expect(style).toContain('--brand-red');
    expect(style).not.toContain('--accent');
  });

  it('item ativo tem hover:bg-transparent para não vazar amarelo do accent ao navegar', () => {
    renderSidebar([], '/avisos');
    const link = screen.getAllByRole('link', { name: /avisos/i })[0];
    expect(link.className).toContain('hover:bg-transparent');
    expect(link.className).not.toContain('hover:bg-accent');
  });

  it('"Vagas" é item direto do menu, sem grupo nem submenu', () => {
    renderSidebar();
    expect(screen.getAllByRole('link', { name: 'Vagas' })[0]).toHaveAttribute(
      'href',
      '/vagas/aluguel'
    );
  });

  it('respeita a ordem pedida: Informações, Indicações, Classificados, Avisos, FAQ', () => {
    renderSidebar();
    const nav = screen.getAllByRole('navigation')[0];
    const rotulos = Array.from(nav.querySelectorAll('a, button'))
      .map((el) => el.textContent?.trim())
      .filter(Boolean);
    const posicao = (t: string) => rotulos.findIndex((r) => r?.startsWith(t));
    expect(posicao('Informações')).toBeLessThan(posicao('Indicações'));
    expect(posicao('Indicações')).toBeLessThan(posicao('Classificados'));
    expect(posicao('Classificados')).toBeLessThan(posicao('Avisos'));
    expect(posicao('Avisos')).toBeLessThan(posicao('Perguntas Frequentes'));
    expect(posicao('Perguntas Frequentes')).toBeLessThan(posicao('Vagas'));
  });

  it('não oferece mais "Escolha de Vaga" (rota inexistente)', () => {
    renderSidebar();
    expect(screen.queryByText(/escolha de vaga/i)).not.toBeInTheDocument();
    expect(screen.queryByText('Em breve')).not.toBeInTheDocument();
  });

  it('não oferece mais posse de unidade a ninguém', () => {
    renderSidebar(['REGISTRATION_VIEW', 'ROLE_ASSIGN', 'RESIDENT_MANAGE']);
    expect(screen.queryByRole('link', { name: /registrar unidade/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /registrar unidade/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /pedidos de unidade/i })).not.toBeInTheDocument();
    // a fila de excecao do admin continua
    expect(screen.getAllByRole('link', { name: /cadastros pendentes/i })[0]).toBeInTheDocument();
  });

  it('separa Moradores e Alterar cadastro na divisão "Configuração"', () => {
    renderSidebar(['RESIDENT_MANAGE']);
    const config = screen.getAllByRole('group', { name: 'Configuração' })[0];
    expect(within(config).getByRole('link', { name: 'Moradores' })).toHaveAttribute(
      'href',
      '/minha-unidade/moradores'
    );
    expect(within(config).getByRole('link', { name: 'Alterar cadastro' })).toHaveAttribute(
      'href',
      '/meu-cadastro'
    );
  });

  it('visitante não vê a divisão "Configuração"', () => {
    useAuthMock.mockReturnValue({ user: null } as never);
    render(
      <MemoryRouter initialEntries={['/']}>
        <Sidebar open={true} onClose={() => {}} />
      </MemoryRouter>
    );
    expect(screen.queryByRole('group', { name: 'Configuração' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Alterar cadastro' })).not.toBeInTheDocument();
  });
});

describe('Sidebar — Gestão, Configuração e Catálogo', () => {
  const ADMIN = [
    'REGISTRATION_VIEW',
    'ROLE_ASSIGN',
    'COMPLAINT_MANAGE',
    'COMPLAINT_RESPOND',
    'POLL_MANAGE',
    'COMPLAINT_CATALOG_MANAGE',
    'INFO_MANAGE',
    'FAQ_MANAGE',
    'RESIDENT_MANAGE',
  ];

  // o Sidebar monta desktop e drawer ao mesmo tempo no jsdom: olha só o drawer
  function renderDrawer(authorities: string[], path = '/', onClose = vi.fn()) {
    useAuthMock.mockReturnValue({ user: { id: 'u1', authorities, unitId: 'unit-1' } } as never);
    render(
      <MemoryRouter initialEntries={[path]}>
        <Link to="/informacoes/gerenciar">atalho fora do menu</Link>
        <Sidebar open={true} onClose={onClose} />
      </MemoryRouter>
    );
    return { drawer: within(screen.getByRole('dialog', { name: 'Menu' })), onClose };
  }

  it('separa o trabalho do dia a dia em "Gestão"', () => {
    const { drawer } = renderDrawer(ADMIN);
    const gestao = within(drawer.getByRole('group', { name: 'Gestão' }));
    expect(gestao.getAllByRole('link').map((l) => l.getAttribute('href'))).toEqual([
      '/admin/registrations',
      '/admin/acessos',
      '/admin/reclamacoes',
      '/sindica/reclamacoes',
      '/admin/enquetes',
    ]);
  });

  it('morador não vê Gestão nem Catálogo', () => {
    const { drawer } = renderDrawer([]);
    expect(drawer.queryByRole('group', { name: 'Gestão' })).not.toBeInTheDocument();
    expect(drawer.queryByRole('button', { name: 'Catálogo' })).not.toBeInTheDocument();
  });

  it('Catálogo começa recolhido, abre e fecha no clique sem fechar o drawer', async () => {
    const { drawer, onClose } = renderDrawer(ADMIN);
    const pai = drawer.getByRole('button', { name: 'Catálogo' });
    expect(pai).toHaveAttribute('aria-expanded', 'false');
    expect(drawer.queryByRole('link', { name: 'Tipos de reclamação' })).not.toBeInTheDocument();

    await userEvent.click(pai);
    expect(pai).toHaveAttribute('aria-expanded', 'true');
    const submenu = drawer.getByRole('group', { name: 'Catálogo' });
    expect(pai).toHaveAttribute('aria-controls', submenu.id);
    expect(document.querySelectorAll(`[id="${submenu.id}"]`)).toHaveLength(1);
    expect(
      within(submenu)
        .getAllByRole('link')
        .map((l) => l.getAttribute('href'))
    ).toEqual([
      '/admin/reclamacoes/catalogo',
      '/admin/reclamacoes/catalogo/locais',
      '/informacoes/gerenciar',
      '/faq/gerenciar',
    ]);

    await userEvent.click(pai);
    expect(pai).toHaveAttribute('aria-expanded', 'false');
    expect(onClose).not.toHaveBeenCalled();
  });

  it('abre e recolhe pelo teclado', async () => {
    const { drawer } = renderDrawer(ADMIN);
    const pai = drawer.getByRole('button', { name: 'Catálogo' });
    pai.focus();
    await userEvent.keyboard('{Enter}');
    expect(pai).toHaveAttribute('aria-expanded', 'true');
    await userEvent.keyboard(' ');
    expect(pai).toHaveAttribute('aria-expanded', 'false');
  });

  it('clicar no subitem navega, marca só ele e fecha o drawer', async () => {
    const { drawer, onClose } = renderDrawer(ADMIN);
    await userEvent.click(drawer.getByRole('button', { name: 'Catálogo' }));
    await userEvent.click(drawer.getByRole('link', { name: 'Locais de reclamação' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(drawer.getAllByRole('link', { current: 'page' })).toEqual([
      drawer.getByRole('link', { name: 'Locais de reclamação' }),
    ]);
  });

  it('abre sozinho quando a navegação chega a um subitem por fora do menu', async () => {
    const { drawer } = renderDrawer(ADMIN);
    await userEvent.click(screen.getByRole('link', { name: 'atalho fora do menu' }));
    expect(drawer.getByRole('button', { name: 'Catálogo' })).toHaveAttribute(
      'aria-expanded',
      'true'
    );
  });

  it.each([
    ['/admin/reclamacoes/catalogo', '/admin/reclamacoes/catalogo', 'true'],
    ['/admin/reclamacoes/catalogo/locais', '/admin/reclamacoes/catalogo/locais', 'true'],
    ['/informacoes/gerenciar', '/informacoes/gerenciar', 'true'],
    ['/faq/gerenciar', '/faq/gerenciar', 'true'],
    ['/admin/reclamacoes', '/admin/reclamacoes', 'false'],
    ['/admin/reclamacoes/c1', '/admin/reclamacoes', 'false'],
    ['/faq', '/faq', 'false'],
  ])('em %s só %s fica ativo (Catálogo aberto: %s)', (path, href, expanded) => {
    const { drawer } = renderDrawer(ADMIN, path);
    expect(
      drawer.getAllByRole('link', { current: 'page' }).map((l) => l.getAttribute('href'))
    ).toEqual([href]);
    expect(drawer.getByRole('button', { name: 'Catálogo' })).toHaveAttribute(
      'aria-expanded',
      expanded
    );
  });

  it('só com permission de um catálogo: o pai aparece com apenas aquele subitem', () => {
    const { drawer } = renderDrawer(['FAQ_MANAGE'], '/faq/gerenciar');
    const submenu = within(drawer.getByRole('group', { name: 'Catálogo' }));
    expect(submenu.getAllByRole('link').map((l) => l.textContent)).toEqual([
      'Perguntas Frequentes',
    ]);
  });
});
