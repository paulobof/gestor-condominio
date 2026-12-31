import {
  Home,
  Megaphone,
  Lightbulb,
  ShoppingBag,
  ClipboardCheck,
  BookOpen,
  Info,
  FileText,
  UserCog,
  UserPen,
  Users,
  SquareParking,
  Wrench,
  ListTree,
  MapPin,
  Tags,
  Vote,
  Gauge,
} from 'lucide-react';

export type Brand = 'red' | 'orange' | 'green' | 'blue' | 'ink';

/**
 * Seções do menu: as áreas do morador, o trabalho do dia a dia da gestão e a configuração
 * (cadastros de base, unidade e conta).
 */
export type NavSection = 'main' | 'manage' | 'config';

export interface NavItem {
  to: string;
  label: string;
  /** Título do card na home, quando difere do rótulo do menu. */
  homeTitle?: string;
  /** Descrição curta exibida no card da home. */
  desc: string;
  icon: typeof Home;
  brand: Brand;
  section: NavSection;
  /** Só no menu lateral (ex.: "Início", que é a própria home). */
  sidebarOnly?: boolean;
  end?: boolean;
  /** Permission exigida para ver o item. */
  requires?: string;
  /**
   * Área só para quem tem conta. No menu lateral o visitante vê o item com cadeado (ver
   * {@link isLockedForVisitor}); na home ele não aparece.
   */
  requiresLogin?: boolean;
  /** Logado, só aparece para quem mora numa unidade (ou tem a permission indicada aqui). */
  requiresUnit?: string;
}

/**
 * Item pai: não tem rota nem permission próprias, só reúne subitens. Aparece quando a pessoa pode
 * ver ao menos um deles.
 */
export interface NavGroup {
  id: string;
  label: string;
  desc: string;
  icon: typeof Home;
  brand: Brand;
  section: NavSection;
  children: NavItem[];
}

export type NavEntry = NavItem | NavGroup;

export const isNavGroup = (entry: NavEntry): entry is NavGroup => 'children' in entry;

/**
 * Fonte única do que o portal oferece. O menu lateral e a home leem desta lista com a mesma regra
 * de visibilidade ({@link canSee}), para nunca mostrarem coisas diferentes.
 */
const NAV_ENTRIES: NavEntry[] = [
  {
    to: '/',
    label: 'Início',
    desc: '',
    icon: Home,
    brand: 'ink',
    section: 'main',
    sidebarOnly: true,
    end: true,
  },
  {
    to: '/informacoes',
    label: 'Informações',
    desc: 'Informações gerais do condomínio.',
    icon: Info,
    brand: 'blue',
    section: 'main',
  },
  {
    to: '/indicacoes',
    label: 'Indicações',
    desc: 'Serviços recomendados por moradores.',
    icon: Lightbulb,
    brand: 'orange',
    section: 'main',
  },
  {
    to: '/classificados',
    label: 'Classificados',
    desc: 'Compra e venda entre moradores.',
    icon: ShoppingBag,
    brand: 'green',
    section: 'main',
  },
  {
    to: '/avisos',
    label: 'Avisos',
    homeTitle: 'Mural de avisos',
    desc: 'Comunicados do condomínio.',
    icon: Megaphone,
    brand: 'red',
    section: 'main',
    requiresLogin: true,
  },
  {
    to: '/enquetes',
    label: 'Enquetes',
    desc: 'Vote pela sua unidade e veja os resultados.',
    icon: Vote,
    brand: 'green',
    section: 'main',
    requiresLogin: true,
  },
  {
    to: '/faq',
    label: 'Perguntas Frequentes',
    desc: 'Dúvidas comuns do condomínio.',
    icon: BookOpen,
    brand: 'blue',
    section: 'main',
    requiresLogin: true,
  },
  {
    to: '/documentos',
    label: 'Documentos',
    desc: 'Atas, regulamentos e outros arquivos.',
    icon: FileText,
    brand: 'blue',
    section: 'main',
    requiresLogin: true,
  },
  {
    to: '/vagas/aluguel',
    label: 'Vagas',
    desc: 'Anuncie: procura, aluguel ou troca de vaga.',
    icon: SquareParking,
    brand: 'blue',
    section: 'main',
    requiresLogin: true,
  },
  {
    to: '/reclamacoes',
    label: 'Reclamações',
    desc: 'Registre e acompanhe reclamações sobre o condomínio.',
    icon: Wrench,
    brand: 'orange',
    section: 'main',
    requiresLogin: true,
    requiresUnit: 'COMPLAINT_MANAGE',
  },
  {
    to: '/avaliacao',
    label: 'Avaliação',
    desc: 'Dê sua nota às áreas do condomínio e veja os resultados.',
    icon: Gauge,
    brand: 'green',
    section: 'main',
    requiresLogin: true,
  },
  {
    to: '/admin/registrations',
    label: 'Cadastros pendentes',
    desc: 'Aprovar ou recusar novos moradores.',
    icon: ClipboardCheck,
    brand: 'ink',
    section: 'manage',
    requires: 'REGISTRATION_VIEW',
  },
  {
    to: '/admin/acessos',
    label: 'Gestão de usuários',
    desc: 'Acessos e dados dos usuários.',
    icon: UserCog,
    brand: 'ink',
    section: 'manage',
    requires: 'ROLE_ASSIGN',
  },
  {
    to: '/admin/reclamacoes',
    label: 'Gestão de reclamações',
    desc: 'Tratar e encaminhar as reclamações dos moradores.',
    icon: Wrench,
    brand: 'ink',
    section: 'manage',
    requires: 'COMPLAINT_MANAGE',
  },
  {
    to: '/sindica/reclamacoes',
    label: 'Reclamações para a síndica',
    desc: 'Reclamações encaminhadas: prazo, resposta e solução.',
    icon: Wrench,
    brand: 'ink',
    section: 'manage',
    requires: 'COMPLAINT_RESPOND',
  },
  {
    to: '/admin/enquetes',
    label: 'Gestão de enquetes',
    desc: 'Criar, abrir e encerrar enquetes.',
    icon: Vote,
    brand: 'ink',
    section: 'manage',
    requires: 'POLL_MANAGE',
  },
  {
    id: 'catalogo',
    label: 'Catálogo',
    desc: 'Cadastros de base usados pelas outras áreas do portal.',
    icon: ListTree,
    brand: 'ink',
    section: 'config',
    children: [
      {
        to: '/admin/reclamacoes/catalogo',
        label: 'Tipos de reclamação',
        desc: 'Tipos e subtipos das reclamações.',
        icon: Tags,
        brand: 'ink',
        section: 'config',
        requires: 'COMPLAINT_CATALOG_MANAGE',
      },
      {
        to: '/admin/reclamacoes/catalogo/locais',
        label: 'Locais de reclamação',
        desc: 'Onde o problema pode estar.',
        icon: MapPin,
        brand: 'ink',
        section: 'config',
        requires: 'COMPLAINT_CATALOG_MANAGE',
      },
      {
        to: '/informacoes/gerenciar',
        label: 'Informações',
        desc: 'Editar as informações gerais.',
        icon: Info,
        brand: 'ink',
        section: 'config',
        requires: 'INFO_MANAGE',
      },
      {
        to: '/faq/gerenciar',
        label: 'Perguntas Frequentes',
        desc: 'Editar perguntas e respostas.',
        icon: BookOpen,
        brand: 'ink',
        section: 'config',
        requires: 'FAQ_MANAGE',
      },
    ],
  },
  {
    to: '/minha-unidade/moradores',
    label: 'Moradores',
    desc: 'Cadastre e gerencie os moradores da sua unidade.',
    icon: Users,
    brand: 'ink',
    section: 'config',
    requires: 'RESIDENT_MANAGE',
  },
  {
    to: '/meu-cadastro',
    label: 'Alterar cadastro',
    desc: 'Seus dados de contato e sua senha.',
    icon: UserPen,
    brand: 'ink',
    section: 'config',
    requiresLogin: true,
  },
];

/** Todos os destinos do portal, com os subitens no lugar do item pai. */
export const NAV_ITEMS: NavItem[] = NAV_ENTRIES.flatMap((e) => (isNavGroup(e) ? e.children : [e]));

const SECTION_TITLE: Record<NavSection, string | null> = {
  main: null,
  manage: 'Gestão',
  config: 'Configuração',
};

interface NavUser {
  authorities: string[];
  unitId?: string | null;
}

/** Visitante só vê o que pode acessar sem conta; logado, unidade/permission decidem. */
export function canSee(item: NavItem, user: NavUser | null | undefined): boolean {
  const has = (p?: string) => !p || (user?.authorities.includes(p) ?? false);
  if (!user) return !item.requires && !item.requiresLogin;
  if (item.requiresUnit && !user.unitId) return has(item.requiresUnit);
  return has(item.requires);
}

/**
 * Visitante vê com cadeado as áreas de morador: exigem conta, não são administrativas (sem
 * permission) e não são configuração da conta. O clique pede o login em vez de navegar.
 */
export function isLockedForVisitor(item: NavItem, user: NavUser | null | undefined): boolean {
  return !user && !!item.requiresLogin && !item.requires && item.section === 'main';
}

/**
 * Entradas visíveis agrupadas por seção, na ordem da lista. Seções vazias e itens pai sem nenhum
 * subitem visível ficam de fora. Com `showLocked`, inclui também os itens com cadeado
 * ({@link isLockedForVisitor}).
 */
export function visibleSections(
  user: NavUser | null | undefined,
  filter: (item: NavItem) => boolean = () => true,
  showLocked = false
): { section: NavSection; title: string | null; entries: NavEntry[] }[] {
  const order: NavSection[] = ['main', 'manage', 'config'];
  const visible = (i: NavItem) =>
    filter(i) && (canSee(i, user) || (showLocked && isLockedForVisitor(i, user)));
  const entries = NAV_ENTRIES.flatMap((e): NavEntry[] => {
    if (!isNavGroup(e)) return visible(e) ? [e] : [];
    const children = e.children.filter(visible);
    return children.length > 0 ? [{ ...e, children }] : [];
  });
  return order
    .map((section) => ({
      section,
      title: SECTION_TITLE[section],
      entries: entries.filter((e) => e.section === section),
    }))
    .filter((s) => s.entries.length > 0);
}

/**
 * Endereço do único item ativo na rota: vence o mais específico. Assim /faq/gerenciar ativa só o
 * subitem do Catálogo, e /admin/reclamacoes/:id continua ativando "Gestão de reclamações".
 */
export function activeNavPath(pathname: string): string | null {
  const path = pathname.replace(/\/+$/, '') || '/';
  return NAV_ITEMS.reduce<string | null>((best, { to, end }) => {
    const matches = path === to || (!end && path.startsWith(`${to}/`));
    return matches && to.length > (best?.length ?? 0) ? to : best;
  }, null);
}

// 'ink' é a cor neutra dos itens de sistema. Como ícone/texto ele segue --foreground (escuro no
// tema claro, claro no escuro) para manter contraste no dark; --brand-ink (preto fixo do wordmark)
// fica só para fundos (header/banner).
const brandVar = (b: Brand) => (b === 'ink' ? '--foreground' : `--brand-${b}`);
export const brandColor = (b: Brand, alpha?: number) =>
  alpha == null ? `hsl(var(${brandVar(b)}))` : `hsl(var(${brandVar(b)}) / ${alpha})`;
