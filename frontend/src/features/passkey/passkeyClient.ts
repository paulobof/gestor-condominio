import type { LoginResponse } from '@/features/auth/api/authApi';
import * as passkeyApi from './api/passkeyApi';
import type { Passkey } from './api/passkeyApi';

/** A biblioteca de WebAuthn só é baixada quando a pessoa usa a biometria (fora do chunk inicial). */
const webauthn = () => import('@simplewebauthn/browser');

/**
 * O aparelho tem digital, rosto ou Windows Hello que o navegador consegue usar? Consulta a API
 * nativa direto (o mesmo que a biblioteca faz), para a tela de entrada não baixá-la à toa.
 */
export async function isPasskeySupported(): Promise<boolean> {
  try {
    if (typeof window.PublicKeyCredential !== 'function') return false;
    return await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

export async function registerPasskey(
  currentPassword: string,
  deviceName: string
): Promise<Passkey> {
  const lib = webauthn(); // baixa em paralelo com a chamada à API
  const { requestId, publicKey } = await passkeyApi.startPasskeyRegistration(currentPassword);
  const { startRegistration } = await lib;
  const credential = await startRegistration({ optionsJSON: publicKey });
  return passkeyApi.finishPasskeyRegistration(requestId, credential, deviceName);
}

export async function signInWithPasskey(rememberMe: boolean): Promise<LoginResponse> {
  const lib = webauthn(); // baixa em paralelo com a chamada à API
  const { requestId, publicKey } = await passkeyApi.startPasskeyLogin();
  const { startAuthentication } = await lib;
  const credential = await startAuthentication({ optionsJSON: publicKey });
  return passkeyApi.finishPasskeyLogin(requestId, credential, rememberMe);
}

/** Fechou a janela da biometria, deixou o tempo passar ou o aparelho não tem chave deste site. */
export function isPasskeyCancelled(err: unknown): boolean {
  const name = (err as { name?: string } | null)?.name;
  return name === 'NotAllowedError' || name === 'AbortError';
}

/** Sugestão de nome para a lista de aparelhos; a pessoa pode trocar. */
export function suggestDeviceName(userAgent: string = navigator.userAgent): string {
  if (/iPhone/.test(userAgent)) return 'iPhone';
  if (/iPad/.test(userAgent)) return 'iPad';
  if (/Android/.test(userAgent)) return 'Celular Android';
  if (/Windows/.test(userAgent)) return 'Computador Windows';
  if (/Macintosh/.test(userAgent)) return 'Mac';
  return 'Meu aparelho';
}
