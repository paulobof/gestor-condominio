import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { toast } from 'sonner';
import {
  isSessionRejected,
  OFFLINE_MESSAGE,
  setAccessToken,
  setUnauthorizedHandler,
} from '@/lib/api';
import { signInWithPasskey } from '@/features/passkey/passkeyClient';
import * as authApi from './api/authApi';
import type { AuthenticatedUserView } from './api/authApi';

export type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated';

interface AuthState {
  status: AuthStatus;
  user: AuthenticatedUserView | null;
  /** `rememberMe` = "Permanecer conectado": quem impõe a validade é o servidor. */
  login: (email: string, password: string, rememberMe: boolean) => Promise<void>;
  /** Entra com a biometria do aparelho, sem e-mail nem senha. Gera a mesma sessão do `login`. */
  loginWithPasskey: (rememberMe: boolean) => Promise<void>;
  logout: () => Promise<void>;
  /**
   * Recarrega o usuário logado (/auth/me) — ex.: após editar "Meu cadastro", para a saudação
   * refletir o novo nome. Opcional no tipo só para não quebrar contextos montados à mão em testes.
   */
  refreshUser?: () => Promise<void>;
  /**
   * A sessão venceu enquanto a pessoa usava o app (não foi ela que saiu). As telas pedem a conta
   * de novo no popup, sem perder o lugar. Opcional no tipo pelo mesmo motivo de `refreshUser`.
   */
  sessionExpired?: boolean;
}

export const SESSION_EXPIRED_MESSAGE = 'Sua sessão expirou. Entre novamente.';
/** Esperas entre as tentativas de retomar a sessão ao abrir o app sem conexão. */
const RESUME_RETRY_DELAYS_MS = [800, 2000];

export const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [user, setUser] = useState<AuthenticatedUserView | null>(null);
  const [sessionExpired, setSessionExpired] = useState(false);
  const statusRef = useRef<AuthStatus>(status);
  statusRef.current = status;

  const signedIn = useCallback((r: authApi.LoginResponse) => {
    setAccessToken(r.accessToken);
    setUser(r.user);
    setSessionExpired(false);
    setStatus('authenticated');
  }, []);

  const signedOut = useCallback(() => {
    setAccessToken(null);
    setUser(null);
    setStatus('unauthenticated');
  }, []);

  // Só chega aqui quando o servidor recusou a renovação (401/403): falha de rede não desloga.
  const handleUnauthorized = useCallback(() => {
    if (statusRef.current === 'authenticated') {
      setSessionExpired(true);
      toast(SESSION_EXPIRED_MESSAGE, { id: 'session-expired' });
    }
    signedOut();
  }, [signedOut]);

  useEffect(() => {
    setUnauthorizedHandler(handleUnauthorized);
  }, [handleUnauthorized]);

  // Ao abrir o app, retoma a sessão pelo cookie. Sem conexão (ou servidor fora), tenta de novo
  // algumas vezes antes de desistir — e mesmo aí não apaga nada: o cookie segue valendo.
  const cancelledRef = useRef(false);
  const resumeSession = useCallback(async () => {
    for (let attempt = 0; ; attempt++) {
      try {
        const r = await authApi.refresh();
        if (!cancelledRef.current) signedIn(r);
        return;
      } catch (err) {
        if (cancelledRef.current) return;
        if (isSessionRejected(err) || attempt >= RESUME_RETRY_DELAYS_MS.length) {
          signedOut();
          if (!isSessionRejected(err)) {
            toast.error(OFFLINE_MESSAGE, {
              id: 'connection',
              action: { label: 'Tentar de novo', onClick: () => void resumeSession() },
            });
          }
          return;
        }
        await new Promise((resolve) => setTimeout(resolve, RESUME_RETRY_DELAYS_MS[attempt]));
      }
    }
  }, [signedIn, signedOut]);

  useEffect(() => {
    cancelledRef.current = false;
    void resumeSession();
    return () => {
      cancelledRef.current = true;
    };
  }, [resumeSession]);

  const login = useCallback(
    async (email: string, password: string, rememberMe: boolean) => {
      signedIn(await authApi.login(email, password, rememberMe));
    },
    [signedIn]
  );

  const loginWithPasskey = useCallback(
    async (rememberMe: boolean) => {
      signedIn(await signInWithPasskey(rememberMe));
    },
    [signedIn]
  );

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } finally {
      setSessionExpired(false);
      signedOut();
    }
  }, [signedOut]);

  const refreshUser = useCallback(async () => {
    const me = await authApi.me();
    setUser(me);
  }, []);

  const value = useMemo<AuthState>(
    () => ({ status, user, login, loginWithPasskey, logout, refreshUser, sessionExpired }),
    [status, user, login, loginWithPasskey, logout, refreshUser, sessionExpired]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
