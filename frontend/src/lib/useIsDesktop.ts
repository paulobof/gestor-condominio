import { useSyncExternalStore } from 'react';

const query = (minWidth: number) =>
  typeof window.matchMedia === 'function' ? window.matchMedia(`(min-width: ${minWidth}px)`) : null;

function useMinWidth(minWidth: number): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const mq = query(minWidth);
      mq?.addEventListener('change', onChange);
      return () => mq?.removeEventListener('change', onChange);
    },
    () => query(minWidth)?.matches ?? false
  );
}

/**
 * Para quando computador e celular têm estruturas diferentes. Só uma das duas é montada, em vez de
 * esconder a outra com CSS: nada fica repetido para o leitor de tela.
 * Mesmo corte do menu lateral fixo (`lg`): a partir daqui a tela é de computador.
 */
export const useIsDesktop = () => useMinWidth(1024);

/** Listas viram tabela. Abaixo disto, com o menu lateral aberto, as colunas ficariam espremidas. */
export const useIsTableScreen = () => useMinWidth(1280);

/** Diz se a coluna cabe na tela: `wide` e `full` só entram quando sobra largura para elas. */
export function useColumnFits() {
  const wide = useMinWidth(1400);
  const full = useMinWidth(1800);
  return (from?: 'wide' | 'full') => !from || (from === 'wide' ? wide : full);
}
