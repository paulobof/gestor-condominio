import { createContext, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { LoginForm } from './LoginForm';
import { useFocusTrap } from '@/lib/useFocusTrap';

interface LoginPromptOptions {
  reason?: string;
  /** Para onde ir depois de entrar: use quando o clique era para abrir uma área com cadeado. */
  destination?: string;
  /**
   * Rota em que o popup deve aparecer, quando o pedido vem junto com um redirecionamento. Ele abre
   * ao chegar lá, não importa se a troca de rota acontece antes ou depois do pedido.
   */
  onPath?: string;
}

interface LoginPromptState {
  /** Pede a entrada sem tirar a pessoa da página. */
  promptLogin: (options?: LoginPromptOptions) => void;
}

export const LoginPromptContext = createContext<LoginPromptState | null>(null);

/**
 * Popup de entrada. O visitante navega livre pelo que é aberto; quando esbarra numa área com
 * cadeado ou tenta participar, a conta é pedida ali mesmo, em cima do conteúdo — em vez de jogá-lo
 * numa tela de senha e fazer ele perder o lugar onde estava.
 */
export function LoginPromptProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [request, setRequest] = useState<LoginPromptOptions | null>(null);
  const open = request !== null && (request.onPath ?? pathname) === pathname;
  const dialogRef = useRef<HTMLDivElement>(null);

  const promptLogin = useCallback((options?: LoginPromptOptions) => setRequest(options ?? {}), []);

  const close = useCallback(() => setRequest(null), []);

  // Mudou de rota (ex.: "Primeiro acesso", "Esqueci minha senha"): o popup não pode ficar por cima
  // da nova página. A exceção é a chegada à rota em que o próprio pedido mandou abrir.
  const previousPathRef = useRef(pathname);
  useEffect(() => {
    if (previousPathRef.current === pathname) return;
    previousPathRef.current = pathname;
    setRequest((current) => (current?.onPath === pathname ? current : null));
  }, [pathname]);

  // Ao abrir, o foco entra no diálogo (primeiro campo) e fica preso nele até fechar, quando volta a
  // quem abriu — é o que leitor de tela e teclado esperam de um modal, e evita o autoFocus
  // declarativo, que a regra de acessibilidade proíbe.
  useFocusTrap(dialogRef, open, 'input');

  // Esc fecha; enquanto aberto, o fundo não rola.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [open, close]);

  const onSuccess = useCallback(() => {
    const destination = request?.destination;
    close();
    if (destination) navigate(destination);
  }, [request, close, navigate]);

  const value = useMemo<LoginPromptState>(() => ({ promptLogin }), [promptLogin]);

  return (
    <LoginPromptContext.Provider value={value}>
      {children}
      {open && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
          <button
            type="button"
            aria-label="Fechar"
            tabIndex={-1}
            className="absolute inset-0 bg-black/50"
            onClick={close}
          />
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="login-prompt-title"
            className="relative z-10 w-full max-w-sm rounded-xl border border-border bg-card p-5 shadow-lg"
          >
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-label="Fechar"
              className="absolute right-1 top-1 h-11 w-11 p-0"
              onClick={close}
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </Button>
            <h2 id="login-prompt-title" className="mb-1 font-heading text-lg font-semibold">
              Entrar
            </h2>
            <p className="mb-4 text-sm text-muted-foreground">
              {request.reason ?? 'Esta área é para quem tem conta.'}
            </p>
            <LoginForm onSuccess={onSuccess} />
          </div>
        </div>
      )}
    </LoginPromptContext.Provider>
  );
}
