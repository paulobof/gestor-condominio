import { Toaster as SonnerToaster, toast } from 'sonner';
import { useIsDesktop } from '@/lib/useIsDesktop';

const DEFAULT_DURATION_MS = 4000;
/** Erro pede ação (corrigir, tentar de novo): fica mais tempo na tela que uma confirmação. */
export const ERROR_DURATION_MS = 8000;

// O sonner não tem duração por tipo; vale para todo `toast.error` do app (a chamada ainda pode
// passar a própria `duration`).
const showError = toast.error;
toast.error = (message, data) => showError(message, { duration: ERROR_DURATION_MS, ...data });

/**
 * No computador, canto superior direito. No celular, centralizado no topo, abaixo da área do
 * relógio/entalhe: no canto direito cobria os botões do cabeçalho, e embaixo cobriria a barra de
 * ações fixa dos formulários (Salvar).
 */
export function Toaster() {
  const isDesktop = useIsDesktop();
  return (
    <SonnerToaster
      position={isDesktop ? 'top-right' : 'top-center'}
      mobileOffset={{ top: 'calc(env(safe-area-inset-top, 0px) + 8px)' }}
      duration={DEFAULT_DURATION_MS}
      richColors
      closeButton
    />
  );
}
