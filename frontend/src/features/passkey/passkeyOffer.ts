import { toast } from 'sonner';

const STORAGE_KEY = 'passkey-offer-seen';

/** Não oferece mais neste aparelho (já ofereceu, ou a pessoa já usa a biometria). */
export function markPasskeyOfferSeen(): void {
  try {
    localStorage.setItem(STORAGE_KEY, '1');
  } catch {
    // armazenamento bloqueado (aba privada): sem problema, só pode oferecer de novo
  }
}

function alreadySeen(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) !== null;
  } catch {
    return true; // sem como lembrar, melhor não insistir
  }
}

/** Depois de entrar com senha, sugere a biometria uma única vez por aparelho. */
export function offerPasskeyOnce(activate: () => void): void {
  if (alreadySeen()) return;
  markPasskeyOfferSeen();
  toast('Quer entrar com biometria da próxima vez?', {
    description: 'Use a digital ou o rosto deste aparelho, sem digitar a senha.',
    action: { label: 'Ativar', onClick: activate },
    actionButtonStyle: { minHeight: 44, paddingInline: 16 },
    duration: 15_000,
  });
}
