/** Esqueleto mostrado na área de conteúdo enquanto o código da tela é baixado. */
export function PageSkeleton() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="mx-auto w-full max-w-5xl space-y-4 p-4 sm:p-6"
    >
      <span className="sr-only">Carregando...</span>
      <div className="h-8 w-1/2 max-w-xs animate-pulse rounded-md bg-muted" />
      <div className="h-4 w-3/4 animate-pulse rounded-md bg-muted" />
      <div className="h-24 w-full animate-pulse rounded-xl bg-muted" />
      <div className="h-24 w-full animate-pulse rounded-xl bg-muted" />
    </div>
  );
}
