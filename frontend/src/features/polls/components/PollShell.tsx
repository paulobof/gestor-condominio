import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { Page } from '@/components/layout/Page';
import { ListPlaceholder } from '@/components/list/DataList';
import { Button } from '@/components/ui/button';

export function BackLink({ to }: { to: string }) {
  return (
    <Button asChild variant="ghost" className="-ml-2 min-h-[44px] px-2">
      <Link to={to}>
        <ArrowLeft aria-hidden="true" /> Voltar
      </Link>
    </Button>
  );
}

/** Tela enquanto a enquete carrega ou quando ela não veio. */
export function PollPlaceholder({
  back,
  error,
  onRetry,
}: {
  back: string;
  error: boolean;
  onRetry: () => void;
}) {
  return (
    <Page variant="reading">
      <BackLink to={back} />
      <ListPlaceholder
        loading={!error}
        error={error && 'Não foi possível carregar a enquete. Ela pode ter sido excluída.'}
        onRetry={onRetry}
      />
    </Page>
  );
}

/** Aviso com título, em caixa. */
export function Notice({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div role="status" className="space-y-1 rounded-lg border bg-card p-4">
      <p className="font-semibold">{title}</p>
      {children && <div className="text-muted-foreground">{children}</div>}
    </div>
  );
}
