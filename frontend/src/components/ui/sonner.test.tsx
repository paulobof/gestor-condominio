import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

const { received, showError } = vi.hoisted(() => ({
  received: [] as unknown[],
  showError: vi.fn(),
}));
vi.mock('sonner', () => ({
  Toaster: (props: Record<string, unknown>) => {
    received.push(props);
    return null;
  },
  toast: Object.assign(vi.fn(), { error: showError }),
}));
vi.mock('@/lib/useIsDesktop', () => ({ useIsDesktop: vi.fn() }));

import { toast } from 'sonner';
import { useIsDesktop } from '@/lib/useIsDesktop';
import { ERROR_DURATION_MS, Toaster } from './sonner';

describe('Toaster', () => {
  it('no celular fica centralizado no topo (não cobre os botões do cabeçalho)', () => {
    vi.mocked(useIsDesktop).mockReturnValue(false);
    render(<Toaster />);
    expect(received.at(-1)).toMatchObject({ position: 'top-center' });
  });

  it('no computador fica no canto superior direito', () => {
    vi.mocked(useIsDesktop).mockReturnValue(true);
    render(<Toaster />);
    expect(received.at(-1)).toMatchObject({ position: 'top-right' });
  });

  it('erros ficam mais tempo na tela, salvo duração própria', () => {
    toast.error('Falhou');
    toast.error('Falhou rápido', { duration: 1000 });
    const calls = showError.mock.calls;
    expect(calls.at(-2)).toEqual(['Falhou', { duration: ERROR_DURATION_MS }]);
    expect(calls.at(-1)).toEqual(['Falhou rápido', { duration: 1000 }]);
  });
});
