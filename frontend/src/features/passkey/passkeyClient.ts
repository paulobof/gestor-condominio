import {
  platformAuthenticatorIsAvailable,
  startAuthentication,
  startRegistration,
} from '@simplewebauthn/browser';
import type { LoginResponse } from '@/features/auth/api/authApi';
import * as passkeyApi from './api/passkeyApi';
import type { Passkey } from './api/passkeyApi';

/** O aparelho tem digital, rosto ou Windows Hello que o navegador consegue usar? */
export async function isPasskeySupported(): Promise<boolean> {
  try {
    return await platformAuthenticatorIsAvailable();
  } catch {
    return false;
  }
}

export async function registerPasskey(
  currentPassword: string,
  deviceName: string
): Promise<Passkey> {
  const { requestId, publicKey } = await passkeyApi.startPasskeyRegistration(currentPassword);
  const credential = await startRegistration({ optionsJSON: publicKey });
  return passkeyApi.finishPasskeyRegistration(requestId, credential, deviceName);
}

export async function signInWithPasskey(rememberMe: boolean): Promise<LoginResponse> {
  const { requestId, publicKey } = await passkeyApi.startPasskeyLogin();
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
