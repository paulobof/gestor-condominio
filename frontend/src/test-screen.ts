import { vi } from 'vitest';

/** Só para testes: finge a largura da tela (`useIsDesktop`, `useIsTableScreen`). Desfazer com `vi.unstubAllGlobals()`. */
export function stubScreen(desktop: boolean) {
  vi.stubGlobal('matchMedia', () => ({
    matches: desktop,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}
