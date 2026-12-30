import type {
  AuthenticationResponseJSON,
  PublicKeyCredentialCreationOptionsJSON,
  PublicKeyCredentialRequestOptionsJSON,
  RegistrationResponseJSON,
} from '@simplewebauthn/browser';
import { api } from '@/lib/api';
import type { LoginResponse } from '@/features/auth/api/authApi';

/** Aparelho que entra com biometria. A biometria fica no aparelho; aqui só há o nome e as datas. */
export interface Passkey {
  id: string;
  deviceName: string;
  createdAt: string;
  lastUsedAt: string | null;
}

interface Options<T> {
  requestId: string;
  publicKey: T;
}

export async function listPasskeys(): Promise<Passkey[]> {
  const r = await api.get<Passkey[]>('/users/me/passkeys');
  return r.data;
}

export async function removePasskey(id: string): Promise<void> {
  await api.delete(`/users/me/passkeys/${id}`);
}

export async function startPasskeyRegistration(
  currentPassword: string
): Promise<Options<PublicKeyCredentialCreationOptionsJSON>> {
  const r = await api.post<Options<PublicKeyCredentialCreationOptionsJSON>>(
    '/users/me/passkeys/options',
    { currentPassword }
  );
  return r.data;
}

export async function finishPasskeyRegistration(
  requestId: string,
  credential: RegistrationResponseJSON,
  deviceName: string
): Promise<Passkey> {
  const r = await api.post<Passkey>('/users/me/passkeys', { requestId, credential, deviceName });
  return r.data;
}

export async function startPasskeyLogin(): Promise<Options<PublicKeyCredentialRequestOptionsJSON>> {
  const r = await api.post<Options<PublicKeyCredentialRequestOptionsJSON>>(
    '/auth/login/passkey/options'
  );
  return r.data;
}

export async function finishPasskeyLogin(
  requestId: string,
  credential: AuthenticationResponseJSON,
  rememberMe: boolean
): Promise<LoginResponse> {
  const r = await api.post<LoginResponse>('/auth/login/passkey', {
    requestId,
    credential,
    rememberMe,
  });
  return r.data;
}
