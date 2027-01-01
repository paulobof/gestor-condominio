import { useEffect, useRef } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { SESSION_EXPIRED_MESSAGE } from '@/features/auth/AuthProvider';
import { useAuth } from '@/features/auth/useAuth';
import { useLoginPrompt } from '@/features/auth/useLoginPrompt';
import { FullPageSpinner } from './FullPageSpinner';
import type { ReactNode } from 'react';

/**
 * Porta das areas que exigem conta: escrita, area da unidade, admin e dados pessoais.
 *
 * A home e todo o conteudo de leitura ficam fora daqui — o visitante entra direto na home e so
 * encontra o login quando tenta fazer algo que precisa de identidade. E esse pedido e sempre um
 * popup: quem chega sem conta numa area protegida (link direto, favorito) volta para a home com o
 * popup aberto por cima, em vez de cair numa tela de senha. Ao entrar, o popup leva ao destino.
 * Quem estava com conta e saiu dali mesmo so volta para a home: acabou de sair, nao quer entrar.
 * Ja se a sessao venceu sozinha, o popup reaparece avisando e, ao entrar, devolve a mesma tela.
 */
export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { status, sessionExpired } = useAuth();
  const { promptLogin } = useLoginPrompt();
  const location = useLocation();
  const jaPediu = useRef(false);
  const estavaComConta = useRef(false);

  useEffect(() => {
    if (status === 'authenticated') {
      estavaComConta.current = true;
      jaPediu.current = false;
    }
    if (status !== 'unauthenticated' || jaPediu.current) return;
    if (estavaComConta.current && !sessionExpired) return;
    jaPediu.current = true;
    promptLogin({
      destination: `${location.pathname}${location.search}`,
      onPath: '/',
      ...(sessionExpired && { reason: SESSION_EXPIRED_MESSAGE }),
    });
  }, [status, sessionExpired, promptLogin, location.pathname, location.search]);

  if (status === 'loading') return <FullPageSpinner />;
  if (status === 'unauthenticated') return <Navigate to="/" replace />;
  return <>{children}</>;
}
