import { useEffect, useState } from 'react';
import { isPasskeySupported } from './passkeyClient';

/** Começa em `false`: o botão só aparece depois de confirmado que o aparelho consegue. */
export function usePasskeySupport(): boolean {
  const [supported, setSupported] = useState(false);
  useEffect(() => {
    let cancelled = false;
    void isPasskeySupported().then((ok) => {
      if (!cancelled) setSupported(ok);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  return supported;
}
