import { useEffect } from 'react';

export const APP_NAME = 'HELBOR TRILOGY HOME';

/**
 * Título da aba por tela ("Avisos — HELBOR TRILOGY HOME"): é o que o leitor de tela anuncia ao
 * trocar de rota e o que aparece no histórico/abas. Ao sair da tela volta ao nome do app, para uma
 * tela sem título não herdar o da anterior.
 */
export function useDocumentTitle(title: string | undefined) {
  useEffect(() => {
    document.title = title ? `${title} — ${APP_NAME}` : APP_NAME;
    return () => {
      document.title = APP_NAME;
    };
  }, [title]);
}
