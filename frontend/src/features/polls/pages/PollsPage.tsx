import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { Page, PageHeader } from '@/components/layout/Page';
import { ListPlaceholder } from '@/components/list/DataList';
import { Button } from '@/components/ui/button';
import { formatInstantTimeBR } from '@/lib/date';
import { useRecords } from '@/lib/useRecords';
import { useAuth } from '@/features/auth/useAuth';
import { listPolls, type PollSummary } from '../api/pollsApi';
import { PollStatusBadge } from '../components/PollStatusBadge';

/** O que falta fazer, em uma linha. */
function situation({ status, participation: p }: PollSummary): string {
  if (status === 'CLOSED') return 'Ver resultado';
  if (!p.canVote) return 'Só moradores com unidade votam';
  if (p.votedByMe) return 'Você já votou';
  return p.unitVoted ? 'Sua unidade já votou' : 'Votar';
}

function PollCard({ poll }: { poll: PollSummary }) {
  return (
    <li>
      <Link
        to={`/enquetes/${poll.id}`}
        className="flex h-full items-center gap-3 rounded-lg border bg-card p-4 transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      >
        <div className="min-w-0 flex-1 space-y-1.5 break-words">
          <PollStatusBadge status={poll.status} />
          <h2 className="text-base font-medium">{poll.title}</h2>
          <p className="text-sm text-muted-foreground">
            {poll.status === 'OPEN'
              ? `Encerra em ${formatInstantTimeBR(poll.closesAt)}`
              : `Encerrada em ${formatInstantTimeBR(poll.closedAt ?? poll.closesAt)}`}
          </p>
          <p className="text-sm font-medium text-primary">{situation(poll)}</p>
        </div>
        <ChevronRight aria-hidden="true" className="h-5 w-5 shrink-0 text-muted-foreground" />
      </Link>
    </li>
  );
}

export function PollsPage() {
  const list = useRecords<PollSummary>(listPolls, false);
  const { user } = useAuth();
  const canManage = !!user?.authorities.includes('POLL_MANAGE');
  return (
    <Page variant="list">
      <PageHeader
        title="Enquetes"
        accent="green"
        description="Um voto por unidade. O resultado aparece quando a enquete encerra."
      />
      {list.rows.length === 0 ? (
        <ListPlaceholder
          loading={list.loading}
          error={list.error && 'Não foi possível carregar as enquetes.'}
          onRetry={list.refresh}
          empty={
            canManage
              ? 'Nenhuma enquete por enquanto. Crie uma para consultar os moradores — cada unidade vota uma vez.'
              : 'Nenhuma enquete por enquanto. As enquetes são abertas pela administração para consultar os moradores; quando houver uma, ela aparece aqui para sua unidade votar.'
          }
          emptyAction={
            canManage && (
              <Button asChild variant="outline" className="min-h-[44px]">
                <Link to="/admin/enquetes">Criar enquete</Link>
              </Button>
            )
          }
        />
      ) : (
        <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {list.rows.map((p) => (
            <PollCard key={p.id} poll={p} />
          ))}
        </ul>
      )}
      {!list.loading && list.hasMore && (
        <Button variant="outline" disabled={list.loadingMore} onClick={list.loadMore}>
          Carregar mais
        </Button>
      )}
    </Page>
  );
}
