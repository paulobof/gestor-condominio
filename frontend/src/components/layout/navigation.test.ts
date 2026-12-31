import { describe, it, expect } from 'vitest';
import { NAV_ITEMS, activeNavPath, isNavGroup, visibleSections, type NavEntry } from './navigation';

const flat = (entries: NavEntry[]) =>
  entries.map((e) => (isNavGroup(e) ? { [e.label]: e.children.map((c) => c.label) } : e.label));

const menu = (authorities: string[] | null, unitId: string | null = null, showLocked = true) =>
  visibleSections(authorities && { authorities, unitId }, undefined, showLocked).map((s) => ({
    title: s.title,
    entries: flat(s.entries),
  }));

const RESIDENT = [
  'Início',
  'Informações',
  'Indicações',
  'Classificados',
  'Avisos',
  'Enquetes',
  'Perguntas Frequentes',
  'Documentos',
  'Vagas',
];

describe('visibleSections', () => {
  it('admin: morador, Gestão e Configuração com o Catálogo completo', () => {
    const all = NAV_ITEMS.flatMap((i) => [i.requires, i.requiresUnit]).filter(
      (p): p is string => !!p
    );
    expect(menu(all)).toEqual([
      { title: null, entries: [...RESIDENT, 'Reclamações', 'Avaliação'] },
      {
        title: 'Gestão',
        entries: [
          'Cadastros pendentes',
          'Gestão de usuários',
          'Gestão de reclamações',
          'Reclamações para a síndica',
          'Gestão de enquetes',
        ],
      },
      {
        title: 'Configuração',
        entries: [
          {
            Catálogo: [
              'Tipos de reclamação',
              'Locais de reclamação',
              'Informações',
              'Perguntas Frequentes',
            ],
          },
          'Moradores',
          'Alterar cadastro',
        ],
      },
    ]);
  });

  it('morador com unidade: sem Gestão, e Configuração só com o próprio cadastro', () => {
    expect(menu([], 'unit-1')).toEqual([
      { title: null, entries: [...RESIDENT, 'Reclamações', 'Avaliação'] },
      { title: 'Configuração', entries: ['Alterar cadastro'] },
    ]);
  });

  it('morador sem unidade: não vê Reclamações', () => {
    expect(menu([])[0].entries).toEqual([...RESIDENT, 'Avaliação']);
  });

  it('síndica: Gestão só com as reclamações encaminhadas', () => {
    expect(menu(['COMPLAINT_RESPOND'], 'unit-1')[1]).toEqual({
      title: 'Gestão',
      entries: ['Reclamações para a síndica'],
    });
  });

  it('Gestor de Enquetes: Gestão só com as enquetes', () => {
    expect(menu(['POLL_MANAGE'], 'unit-1')[1]).toEqual({
      title: 'Gestão',
      entries: ['Gestão de enquetes'],
    });
  });

  it.each([
    ['COMPLAINT_CATALOG_MANAGE', ['Tipos de reclamação', 'Locais de reclamação']],
    ['INFO_MANAGE', ['Informações']],
    ['FAQ_MANAGE', ['Perguntas Frequentes']],
  ])('só com %s: Catálogo traz apenas o que a permission libera', (permission, children) => {
    const sections = menu([permission]);
    expect(sections.map((s) => s.title)).toEqual([null, 'Configuração']);
    expect(sections[1].entries).toEqual([{ Catálogo: children }, 'Alterar cadastro']);
  });

  it('visitante: só as áreas do morador (as fechadas entram com cadeado)', () => {
    expect(menu(null)).toEqual([
      { title: null, entries: [...RESIDENT, 'Reclamações', 'Avaliação'] },
    ]);
    expect(menu(null, null, false)).toEqual([
      { title: null, entries: ['Início', 'Informações', 'Indicações', 'Classificados'] },
    ]);
  });
});

describe('activeNavPath', () => {
  it.each([
    ['/', '/'],
    ['/informacoes', '/informacoes'],
    ['/informacoes/gerenciar', '/informacoes/gerenciar'],
    ['/faq', '/faq'],
    ['/faq/gerenciar', '/faq/gerenciar'],
    ['/faq/gerenciar/', '/faq/gerenciar'],
    ['/reclamacoes/c1', '/reclamacoes'],
    ['/admin/reclamacoes', '/admin/reclamacoes'],
    ['/admin/reclamacoes/c1', '/admin/reclamacoes'],
    ['/admin/reclamacoes/encaminhar', '/admin/reclamacoes'],
    ['/admin/reclamacoes/catalogo', '/admin/reclamacoes/catalogo'],
    ['/admin/reclamacoes/catalogo/locais', '/admin/reclamacoes/catalogo/locais'],
    ['/sindica/reclamacoes/c1', '/sindica/reclamacoes'],
    ['/enquetes/p1', '/enquetes'],
    ['/admin/enquetes/nova', '/admin/enquetes'],
    ['/avaliacao', '/avaliacao'],
    ['/faqs', null],
    ['/privacidade', null],
  ])('%s ativa %s', (pathname, expected) => {
    expect(activeNavPath(pathname)).toBe(expected);
  });
});
