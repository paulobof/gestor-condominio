const RELOADED_AT_KEY = 'chunk-reload-at';
/** Dentro deste intervalo após a última recarga automática, não recarrega de novo (evita loop). */
const LOOP_GUARD_MS = 60_000;

/**
 * O código da tela não pôde ser baixado. Depois de um deploy, os arquivos da versão anterior deixam
 * de existir no servidor e a página aberta (ainda na versão antiga) pede um chunk que sumiu.
 */
export function isChunkLoadError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const { name, message } = error as { name?: string; message?: string };
  if (name === 'ChunkLoadError') return true;
  return /dynamically imported module|Importing a module script failed|Unable to preload CSS/i.test(
    message ?? ''
  );
}

/**
 * Recarrega a página uma única vez para buscar a versão nova. Se a falha se repetir logo depois da
 * recarga (servidor fora, sem rede), devolve `false` e a tela de erro fica visível.
 */
export function reloadOnceForNewVersion(
  reload: () => void = () => window.location.reload(),
  now: number = Date.now()
): boolean {
  try {
    const last = sessionStorage.getItem(RELOADED_AT_KEY);
    if (last !== null && now - Number(last) < LOOP_GUARD_MS) return false;
    sessionStorage.setItem(RELOADED_AT_KEY, String(now));
  } catch {
    return false; // sem sessionStorage não há como garantir que não vira loop
  }
  reload();
  return true;
}
