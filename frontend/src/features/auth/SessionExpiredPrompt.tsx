import { useEffect, useRef } from 'react';
import { useMatches } from 'react-router-dom';
import { SESSION_EXPIRED_MESSAGE } from './AuthProvider';
import { useAuth } from './useAuth';
import { useLoginPrompt } from './useLoginPrompt';

/** Marca, no `handle` da rota, as áreas que exigem conta (cobertas pelo ProtectedRoute). */
export const REQUIRES_ACCOUNT = { requiresAccount: true } as const;

/**
 * Sessão venceu numa tela aberta a visitante: pede a conta no popup ali mesmo, sem tirar a pessoa
 * da página. Nas áreas que exigem conta quem pede é o ProtectedRoute (ele leva à home com o popup
 * e volta ao destino depois de entrar).
 */
export function SessionExpiredPrompt() {
  const { sessionExpired } = useAuth();
  const { promptLogin } = useLoginPrompt();
  const matches = useMatches();
  const matchesRef = useRef(matches);
  matchesRef.current = matches;

  useEffect(() => {
    if (!sessionExpired) return;
    const inAccountArea = matchesRef.current.some(
      (m) => (m.handle as { requiresAccount?: boolean } | undefined)?.requiresAccount
    );
    if (!inAccountArea) promptLogin({ reason: SESSION_EXPIRED_MESSAGE });
  }, [sessionExpired, promptLogin]);

  return null;
}
