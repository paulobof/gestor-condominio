import { useSyncExternalStore } from 'react';

/** Mesmo corte do menu lateral fixo (`lg`): a partir daqui a tela é de computador. */
const QUERY = '(min-width: 1024px)';

const query = () => (typeof window.matchMedia === 'function' ? window.matchMedia(QUERY) : null);

function subscribe(onChange: () => void) {
  const mq = query();
  mq?.addEventListener('change', onChange);
  return () => mq?.removeEventListener('change', onChange);
}

/**
 * Para quando computador e celular têm estruturas diferentes (tabela x cards). Só um dos dois é
 * montado, em vez de esconder o outro com CSS: nada fica repetido para o leitor de tela.
 */
export function useIsDesktop(): boolean {
  return useSyncExternalStore(subscribe, () => query()?.matches ?? false);
}
