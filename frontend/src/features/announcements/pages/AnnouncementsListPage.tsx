import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { ArrowUp, ArrowDown } from 'lucide-react';
import { Page, PageHeader } from '@/components/layout/Page';
import { DataList, type Column } from '@/components/list/DataList';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { formatInstantBR } from '@/lib/date';
import { useListLocation } from '@/lib/useBackTo';
import { useIsTableScreen } from '@/lib/useIsDesktop';
import { useRecords } from '@/lib/useRecords';
import { useAuth } from '@/features/auth/useAuth';
import {
  listAnnouncements,
  reorderAnnouncements,
  type Announcement,
} from '../api/announcementsApi';
import { ImportanceBadge } from '../components/ImportanceBadge';
import { IMPORTANCE_COLOR, IMPORTANCE_LABEL } from '../components/importance';

const IMPORTANCE_ORDER = Object.keys(IMPORTANCE_LABEL);

export function AnnouncementsListPage() {
  const { user } = useAuth();
  const canManage = !!user && user.authorities.includes('ANNOUNCEMENT_MANAGE');
  const desktop = useIsTableScreen();
  const list = useRecords<Announcement>(listAnnouncements, desktop);
  const { rows: items, refresh } = list;
  const from = useListLocation();
  const navigate = useNavigate();

  const move = async (i: number, j: number) => {
    if (j < 0 || j >= items.length) return;
    const a = items[i];
    const b = items[j];
    try {
      await reorderAnnouncements([
        { id: a.id, position: b.position },
        { id: b.id, position: a.position },
      ]);
      refresh();
    } catch {
      toast.error('Erro ao reordenar.');
    }
  };

  const columns: Column<Announcement>[] = [
    {
      header: 'Aviso',
      sort: (a) => a.title,
      cell: (a) => (
        <>
          <Link
            to={`/avisos/${a.id}`}
            state={{ from }}
            className="inline-block rounded text-sm font-medium text-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {a.title}
          </Link>
          <span className="line-clamp-1 text-muted-foreground">{a.body}</span>
        </>
      ),
    },
    {
      header: 'Importância',
      className: 'w-32',
      sort: (a) => IMPORTANCE_ORDER.indexOf(a.importance),
      cell: (a) => <ImportanceBadge importance={a.importance} />,
    },
    {
      header: 'Publicado em',
      className: 'w-32 tabular-nums',
      sort: (a) => a.publishedAt,
      cell: (a) => formatInstantBR(a.publishedAt),
    },
    {
      header: 'Atualizado em',
      className: 'w-32 tabular-nums',
      sort: (a) => a.updatedAt,
      cell: (a) => formatInstantBR(a.updatedAt),
    },
    ...(canManage
      ? [
          {
            header: 'Ordem',
            className: 'w-36',
            sort: (a: Announcement) => items.indexOf(a),
            cell: (a: Announcement) => {
              const i = items.indexOf(a);
              return (
                <span className="flex items-center gap-1">
                  <span className="w-6 tabular-nums text-muted-foreground">{i + 1}</span>
                  <Button
                    variant="ghost"
                    className="h-11 w-11 p-0"
                    aria-label={`Mover para cima: ${a.title}`}
                    disabled={i === 0}
                    onClick={() => move(i, i - 1)}
                  >
                    <ArrowUp aria-hidden="true" />
                  </Button>
                  <Button
                    variant="ghost"
                    className="h-11 w-11 p-0"
                    aria-label={`Mover para baixo: ${a.title}`}
                    disabled={i === items.length - 1}
                    onClick={() => move(i, i + 1)}
                  >
                    <ArrowDown aria-hidden="true" />
                  </Button>
                </span>
              );
            },
          },
        ]
      : []),
  ];

  return (
    <Page variant={desktop ? 'table' : 'reading'}>
      <PageHeader
        title="Mural de avisos"
        accent="red"
        actions={
          canManage && (
            <Button asChild className="min-h-[44px]">
              <Link to="/avisos/novo">Novo aviso</Link>
            </Button>
          )
        }
      />

      <DataList
        rows={items}
        getKey={(a) => a.id}
        caption="Avisos"
        noun={['aviso', 'avisos']}
        total={list.total}
        loading={list.loading}
        error={list.error && 'Não foi possível carregar os avisos.'}
        onRetry={refresh}
        empty={
          canManage
            ? 'Nenhum aviso publicado. O mural é onde a administração publica comunicados para todos os moradores.'
            : 'Nenhum aviso no momento. O mural reúne os comunicados da administração do condomínio — quando houver um novo, ele aparece aqui.'
        }
        emptyAction={
          canManage && (
            <Button asChild variant="outline" className="min-h-[44px]">
              <Link to="/avisos/novo">Publicar o primeiro aviso</Link>
            </Button>
          )
        }
        columns={columns}
        search={(a) => `${a.title} ${a.body}`}
        searchPlaceholder="Buscar aviso"
        filters={[{ label: 'Importância', value: (a) => IMPORTANCE_LABEL[a.importance] }]}
        onOpen={(a) => navigate(`/avisos/${a.id}`, { state: { from } })}
        cardsClassName="md:grid-cols-1"
        card={(a) => {
          const idx = items.indexOf(a);
          return (
            <li className="flex items-stretch gap-2">
              <Link
                to={`/avisos/${a.id}`}
                className="block flex-1 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              >
                <Card
                  className="h-full border-l-4 transition-colors hover:bg-muted/50"
                  style={{ borderLeftColor: IMPORTANCE_COLOR[a.importance] }}
                >
                  <CardHeader className="p-4 pb-2">
                    <div className="flex flex-col-reverse items-start gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <CardTitle className="text-base">{a.title}</CardTitle>
                      <ImportanceBadge importance={a.importance} />
                    </div>
                  </CardHeader>
                  <CardContent className="p-4 pt-0">
                    <p className="line-clamp-2 text-sm text-muted-foreground">{a.body}</p>
                  </CardContent>
                </Card>
              </Link>
              {canManage && (
                <div className="flex flex-col justify-center gap-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label="Mover para cima"
                    className="min-h-[44px] min-w-[44px]"
                    disabled={idx === 0}
                    onClick={() => move(idx, idx - 1)}
                  >
                    <ArrowUp className="h-4 w-4" aria-hidden="true" />
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label="Mover para baixo"
                    className="min-h-[44px] min-w-[44px]"
                    disabled={idx === items.length - 1}
                    onClick={() => move(idx, idx + 1)}
                  >
                    <ArrowDown className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </div>
              )}
            </li>
          );
        }}
      />
      {!list.loading && list.hasMore && (
        <Button variant="outline" disabled={list.loadingMore} onClick={list.loadMore}>
          Carregar mais
        </Button>
      )}
    </Page>
  );
}
