import type { ReactNode } from 'react';
import { AlertCircle, Inbox, RotateCw } from 'lucide-react';
import { Button } from '@/components/ui/button';

/** Lugar reservado enquanto a lista carrega: a tela não pula quando o conteúdo chega. */
export function ListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div role="status" className="space-y-3">
      <span className="sr-only">Carregando…</span>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} aria-hidden="true" className="h-20 animate-pulse rounded-lg bg-muted" />
      ))}
    </div>
  );
}

/** Nada para mostrar: diz por quê e, quando existe, oferece o próximo passo. */
export function EmptyState({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed px-4 py-10 text-center">
      <Inbox aria-hidden="true" className="h-8 w-8 text-muted-foreground" />
      <p className="max-w-prose text-muted-foreground">{children}</p>
      {action}
    </div>
  );
}

export function ErrorState({ children, onRetry }: { children: ReactNode; onRetry?: () => void }) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center gap-3 rounded-lg border border-destructive/50 px-4 py-3"
    >
      <AlertCircle aria-hidden="true" className="h-5 w-5 shrink-0 text-destructive" />
      <p className="min-w-0 flex-1">{children}</p>
      {onRetry && (
        <Button variant="outline" onClick={onRetry}>
          <RotateCw aria-hidden="true" /> Tentar de novo
        </Button>
      )}
    </div>
  );
}
