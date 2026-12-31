import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';

interface RecordsPage<T> {
  content: T[];
  number: number;
  totalPages: number;
  totalElements?: number;
}

/** Maior página que o backend aceita. */
const FULL_PAGE = 100;
/** Teto de segurança: acima disto a lista fica parcial e a tela avisa. */
export const MAX_PAGES = 20;

/**
 * Lista paginada no servidor. Com `all` (tabela do computador) traz todas as páginas, para que
 * ordenar, buscar e contar valham para o total e não só para a página carregada; sem ele (cards do
 * celular), uma página por vez.
 *
 * `fetchPage` precisa ser estável (`useCallback`): quando muda, é outra consulta e a lista recomeça.
 */
export function useRecords<T>(
  fetchPage: (page: number, size?: number) => Promise<RecordsPage<T>>,
  all: boolean,
  /** Mantém as linhas na tela enquanto a nova consulta não chega (busca digitada). */
  keepRows = false
) {
  const [rows, setRows] = useState<T[]>([]);
  const [total, setTotal] = useState<number>();
  const [next, setNext] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  /** Consulta em vigor: resposta de uma anterior é descartada. */
  const current = useRef(0);
  const lastFetch = useRef(fetchPage);

  useEffect(() => {
    current.current++;
    let active = true;
    if (lastFetch.current !== fetchPage && !keepRows) setRows([]);
    lastFetch.current = fetchPage;
    setLoading(true);
    setLoadingMore(false);
    setError(false);

    const load = async () => {
      const first = all ? await fetchPage(0, FULL_PAGE) : await fetchPage(0);
      let content = first.content;
      if (all) {
        const last = Math.min(first.totalPages, MAX_PAGES);
        const rest = await Promise.all(
          Array.from({ length: Math.max(last - 1, 0) }, (_, i) => fetchPage(i + 1, FULL_PAGE))
        );
        content = [content, ...rest.map((p) => p.content)].flat();
      }
      if (!active) return;
      setRows(content);
      setTotal(first.totalElements);
      setNext(!all && first.number + 1 < first.totalPages ? first.number + 1 : null);
    };
    load()
      .catch(() => {
        if (!active) return;
        setRows([]);
        setNext(null);
        setError(true);
      })
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [fetchPage, all, keepRows, attempt]);

  const loadMore = () => {
    if (next === null) return;
    const id = current.current;
    setLoadingMore(true);
    fetchPage(next)
      .then((p) => {
        if (current.current !== id) return;
        setRows((prev) => [...prev, ...p.content]);
        setNext(p.number + 1 < p.totalPages ? p.number + 1 : null);
      })
      .catch(() => toast.error('Não foi possível carregar mais.'))
      .finally(() => current.current === id && setLoadingMore(false));
  };

  const refresh = useCallback(() => setAttempt((n) => n + 1), []);

  return {
    rows,
    setRows,
    /** Total no servidor; maior que `rows` quando a lista está parcial. */
    total,
    loading,
    error,
    refresh,
    hasMore: next !== null,
    loadMore,
    loadingMore,
  };
}
