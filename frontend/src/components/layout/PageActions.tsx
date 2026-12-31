import type { ReactNode } from 'react';

/**
 * Ações do detalhe no celular: barra presa ao pé da tela, ao alcance do polegar. Vai como último
 * filho da {@link Page}. No computador as mesmas ações ficam na lateral.
 */
export function MobileActionBar({ children }: { children: ReactNode }) {
  return (
    <div
      role="group"
      aria-label="Ações"
      className="sticky bottom-0 z-10 -mx-4 !-mb-6 max-h-[70dvh] overflow-y-auto border-t bg-background px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 shadow-[0_-4px_12px_rgb(0_0_0/0.08)] sm:-mx-6 sm:px-6"
    >
      {children}
    </div>
  );
}

/** Leva a uma parte da mesma tela sem mexer no endereço nem no histórico (o "Voltar" segue certo). */
export function scrollToSection(id: string) {
  const section = document.getElementById(id);
  section?.scrollIntoView?.();
  // Quem usa teclado ou leitor de tela também vai para lá.
  section?.focus({ preventScroll: true });
}
