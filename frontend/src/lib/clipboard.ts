/** Copia para a área de transferência; falso se o navegador não deixar (ex.: sem HTTPS). */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
