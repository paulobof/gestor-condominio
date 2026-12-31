import { Link, useNavigate } from 'react-router-dom';
import { Page, PageHeader } from '@/components/layout/Page';
import { DataList, type Column } from '@/components/list/DataList';
import { ListCard } from '@/components/list/ListCard';
import { Button } from '@/components/ui/button';
import { formatInstantBR, formatInstantTimeBR } from '@/lib/date';
import { useIsTableScreen } from '@/lib/useIsDesktop';
import { useRecords } from '@/lib/useRecords';
import { listAdminPolls, STATUS_LABEL, type PollAdminRow } from '../api/pollsApi';
import { unitsText } from '../components/PollResults';
import { PollStatusBadge } from '../components/PollStatusBadge';

const STATUS_ORDER = Object.keys(STATUS_LABEL);
const endOf = (p: PollAdminRow) => p.closedAt ?? p.closesAt;

const COLUMNS: Column<PollAdminRow>[] = [
  {
    header: 'Enquete',
    sort: (p) => p.title,
    cell: (p) => (
      <Link
        to={`/admin/enquetes/${p.id}`}
        className="inline-block rounded text-sm font-medium text-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {p.title}
      </Link>
    ),
  },
  {
    header: 'Situação',
    className: 'w-32',
    sort: (p) => STATUS_ORDER.indexOf(p.status),
    cell: (p) => <PollStatusBadge status={p.status} />,
  },
  {
    header: 'Unidades que votaram',
    className: 'w-44 tabular-nums',
    sort: (p) => (p.status === 'DRAFT' ? null : p.participatingUnits),
    cell: (p) => (p.status === 'DRAFT' ? '—' : p.participatingUnits.toLocaleString('pt-BR')),
  },
  {
    header: 'Encerramento',
    className: 'w-44 tabular-nums',
    sort: endOf,
    cell: (p) => formatInstantTimeBR(endOf(p)),
  },
  {
    header: 'Criada em',
    className: 'w-32 tabular-nums',
    sort: (p) => p.createdAt,
    cell: (p) => formatInstantBR(p.createdAt),
  },
];

export function PollsAdminPage() {
  const desktop = useIsTableScreen();
  const navigate = useNavigate();
  const list = useRecords<PollAdminRow>(listAdminPolls, desktop);

  return (
    <Page variant={desktop ? 'table' : 'list'}>
      <PageHeader
        title="Gestão de enquetes"
        accent="ink"
        description="Durante a votação aparece só quantas unidades votaram. O resultado sai no encerramento."
        actions={
          <Button asChild className="min-h-[44px]">
            <Link to="/admin/enquetes/nova">Nova enquete</Link>
          </Button>
        }
      />
      <DataList
        rows={list.rows}
        getKey={(p) => p.id}
        caption="Enquetes"
        noun={['enquete', 'enquetes']}
        total={list.total}
        loading={list.loading}
        error={list.error && 'Não foi possível carregar as enquetes.'}
        onRetry={list.refresh}
        empty="Nenhuma enquete criada."
        columns={COLUMNS}
        search={(p) => p.title}
        searchPlaceholder="Buscar enquete"
        filters={[{ label: 'Situação', value: (p) => STATUS_LABEL[p.status] }]}
        onOpen={(p) => navigate(`/admin/enquetes/${p.id}`)}
        card={(p) => (
          <ListCard
            title={p.title}
            actions={
              <Button asChild variant="outline">
                <Link to={`/admin/enquetes/${p.id}`} aria-label={`Abrir ${p.title}`}>
                  Ver enquete
                </Link>
              </Button>
            }
          >
            <PollStatusBadge status={p.status} />
            <p className="text-muted-foreground">
              {p.status === 'CLOSED' ? 'Encerrada em' : 'Encerra em'}{' '}
              {formatInstantTimeBR(endOf(p))}
            </p>
            {p.status !== 'DRAFT' && (
              <p>
                {unitsText(p.participatingUnits)} {p.participatingUnits === 1 ? 'votou' : 'votaram'}
              </p>
            )}
          </ListCard>
        )}
      />
      {!list.loading && list.hasMore && (
        <Button variant="outline" disabled={list.loadingMore} onClick={list.loadMore}>
          Carregar mais
        </Button>
      )}
    </Page>
  );
}
