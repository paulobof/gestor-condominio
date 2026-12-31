import { useLocation } from 'react-router-dom';

/** Endereço da lista atual (com aba e filtros), para o detalhe saber voltar a ela. */
export function useListLocation(): string {
  const { pathname, search } = useLocation();
  return pathname + search;
}

/** Destino do "Voltar" no detalhe: a lista de onde a pessoa veio ou, por link direto, a padrão. */
export function useBackTo(fallback: string): string {
  const from = (useLocation().state as { from?: unknown } | null)?.from;
  return typeof from === 'string' && from.startsWith(fallback) ? from : fallback;
}
