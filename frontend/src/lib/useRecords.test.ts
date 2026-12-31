import { act, renderHook, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { MAX_PAGES, useRecords } from './useRecords';

vi.mock('sonner', () => ({ toast: { error: vi.fn() } }));

const page = (n: number, totalPages: number) => ({
  content: [`p${n}`],
  number: n,
  totalPages,
  totalElements: totalPages,
});

it('celular: uma página por vez, no tamanho padrão', async () => {
  const fetchPage = vi.fn((n: number) => Promise.resolve(page(n, 2)));
  const { result } = renderHook(() => useRecords(fetchPage, false));
  await waitFor(() => expect(result.current.rows).toEqual(['p0']));
  expect(fetchPage.mock.calls).toEqual([[0]]);
  expect(result.current.hasMore).toBe(true);
  act(() => result.current.loadMore());
  await waitFor(() => expect(result.current.rows).toEqual(['p0', 'p1']));
  expect(result.current.hasMore).toBe(false);
});

it('computador: traz todas as páginas, para ordenar e buscar sobre o total', async () => {
  const fetchPage = vi.fn((n: number) => Promise.resolve(page(n, 3)));
  const { result } = renderHook(() => useRecords(fetchPage, true));
  await waitFor(() => expect(result.current.rows).toEqual(['p0', 'p1', 'p2']));
  expect(fetchPage.mock.calls).toEqual([
    [0, 100],
    [1, 100],
    [2, 100],
  ]);
  expect(result.current.hasMore).toBe(false);
});

it('para no teto e informa o total verdadeiro', async () => {
  const fetchPage = vi.fn((n: number) => Promise.resolve(page(n, MAX_PAGES + 5)));
  const { result } = renderHook(() => useRecords(fetchPage, true));
  await waitFor(() => expect(result.current.rows).toHaveLength(MAX_PAGES));
  expect(result.current.total).toBe(MAX_PAGES + 5);
});

it('resposta atrasada da consulta anterior não entra na lista atual', async () => {
  let late: (v: ReturnType<typeof page>) => void = () => {};
  const slow = () => new Promise<ReturnType<typeof page>>((r) => (late = r));
  const fast = () => Promise.resolve({ ...page(0, 1), content: ['novo'] });
  const { result, rerender } = renderHook(({ f }) => useRecords(f, false), {
    initialProps: { f: slow as (n: number) => Promise<ReturnType<typeof page>> },
  });
  rerender({ f: fast });
  await waitFor(() => expect(result.current.rows).toEqual(['novo']));
  await act(async () => late({ ...page(0, 1), content: ['velho'] }));
  expect(result.current.rows).toEqual(['novo']);
});

it('falha vira erro e tentar de novo recarrega', async () => {
  const fetchPage = vi.fn().mockRejectedValueOnce(new Error('x')).mockResolvedValue(page(0, 1));
  const { result } = renderHook(() => useRecords<string>(fetchPage, true));
  await waitFor(() => expect(result.current.error).toBe(true));
  act(() => result.current.refresh());
  await waitFor(() => expect(result.current.rows).toEqual(['p0']));
  expect(result.current.error).toBe(false);
});
