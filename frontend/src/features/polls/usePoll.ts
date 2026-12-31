import { useCallback, useEffect, useState } from 'react';

/** Carrega um item por id. `fetcher` precisa ser estável (função de módulo). */
export function usePoll<T>(id: string, fetcher: (id: string) => Promise<T>) {
  const [poll, setPoll] = useState<T | null>(null);
  const [error, setError] = useState(false);

  const reload = useCallback(async () => {
    setError(false);
    try {
      setPoll(await fetcher(id));
    } catch {
      setPoll(null);
      setError(true);
    }
  }, [id, fetcher]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { poll, setPoll, error, reload };
}
