import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Page, PageHeader } from '@/components/layout/Page';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/list/ListStates';
import { TabBar, TabPanel, type TabOption } from '@/components/list/TabBar';
import {
  BOARD_STATUSES,
  STATUS_LABEL,
  getCatalog,
  listBoard,
  listMine,
  listUnit,
  type BoardStatus,
  type Catalog,
  type Complaint,
} from '../api/complaintsApi';
import { ComplaintCard } from '../components/ComplaintCard';
import { ComplaintList } from '../components/ComplaintList';
import { useAuth } from '@/features/auth/useAuth';

type Tab = 'board' | 'mine' | 'unit';
/** Aba no endereço (`?aba=minhas`): sobrevive ao voltar do detalhe. */
const TAB_PARAM: Record<Tab, string | null> = { board: null, mine: 'minhas', unit: 'unidade' };
const EMPTY_TEXT: Record<Tab, string> = {
  board: 'Nenhuma reclamação aceita, encaminhada ou resolvida.',
  mine: 'Você ainda não registrou reclamações.',
  unit: 'Nenhuma reclamação registrada pela sua unidade.',
};
const SELECT =
  'flex h-11 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

export function ComplaintsPage() {
  const { user } = useAuth();
  // Só quem tem unidade registra reclamação (o backend recusa os demais com 403).
  const canCreate = !!user?.unitId;
  const [params, setParams] = useSearchParams();
  const aba = params.get('aba');
  const tab: Tab = aba === 'minhas' ? 'mine' : aba === 'unidade' && canCreate ? 'unit' : 'board';
  const setTab = (next: Tab) => {
    const value = TAB_PARAM[next];
    setParams(value ? { aba: value } : {}, { replace: true });
  };
  const tabs: TabOption<Tab>[] = [
    { key: 'board', label: 'Mural' },
    { key: 'mine', label: 'Minhas reclamações' },
    // Moradores da mesma unidade veem as reclamações uns dos outros.
    ...(canCreate ? [{ key: 'unit' as const, label: 'Da minha unidade' }] : []),
  ];
  const [catalog, setCatalog] = useState<Catalog>({ types: [], locations: [] });
  const [typeId, setTypeId] = useState('');
  const [locationId, setLocationId] = useState('');
  const [status, setStatus] = useState<'' | BoardStatus>('');
  const [board, setBoard] = useState<Complaint[]>([]);
  const [mine, setMine] = useState<Complaint[]>([]);
  const [unit, setUnit] = useState<Complaint[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [reload, setReload] = useState(0);
  const [boardPage, setBoardPage] = useState({ number: 0, totalPages: 1 });
  const [loadingMore, setLoadingMore] = useState(false);

  useEffect(() => {
    getCatalog()
      .then(setCatalog)
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (tab !== 'board') return;
    let active = true;
    setLoading(true);
    setError(false);
    listBoard({
      typeId: typeId || undefined,
      locationId: locationId || undefined,
      status: status || undefined,
      page: 0,
    })
      .then((p) => {
        if (!active) return;
        setBoard(p.content);
        setBoardPage({ number: p.number, totalPages: p.totalPages });
      })
      .catch(() => active && setError(true))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [tab, typeId, locationId, status, reload]);

  useEffect(() => {
    if (tab === 'board') return;
    let active = true;
    setLoading(true);
    setError(false);
    (tab === 'mine' ? listMine() : listUnit())
      .then((l) => active && (tab === 'mine' ? setMine(l) : setUnit(l)))
      .catch(() => active && setError(true))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [tab, reload]);

  const list = tab === 'board' ? board : tab === 'mine' ? mine : unit;

  const loadMore = () => {
    setLoadingMore(true);
    listBoard({
      typeId: typeId || undefined,
      locationId: locationId || undefined,
      status: status || undefined,
      page: boardPage.number + 1,
    })
      .then((p) => {
        setBoard((prev) => [...prev, ...p.content]);
        setBoardPage({ number: p.number, totalPages: p.totalPages });
      })
      .catch(() => setError(true))
      .finally(() => setLoadingMore(false));
  };

  return (
    <Page variant="list">
      <PageHeader
        title="Reclamações"
        accent="orange"
        actions={
          canCreate ? (
            <Button asChild className="min-h-[44px]">
              <Link to="/reclamacoes/nova">
                <Plus aria-hidden="true" /> Nova reclamação
              </Link>
            </Button>
          ) : undefined
        }
      />

      <TabBar id="reclamacoes" label="Visualização" tabs={tabs} value={tab} onChange={setTab} />

      <TabPanel id="reclamacoes" value={tab}>
        {tab === 'board' && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <Label htmlFor="f-type">Tipo</Label>
              <select
                id="f-type"
                className={SELECT}
                value={typeId}
                onChange={(e) => setTypeId(e.target.value)}
              >
                <option value="">Todos</option>
                {catalog.types
                  .filter((t) => t.showOnBoard !== false)
                  .map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="f-location">Local</Label>
              <select
                id="f-location"
                className={SELECT}
                value={locationId}
                onChange={(e) => setLocationId(e.target.value)}
              >
                <option value="">Todos</option>
                {catalog.locations.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="col-span-2 space-y-1 sm:col-span-1">
              <Label htmlFor="f-status">Status</Label>
              <select
                id="f-status"
                className={SELECT}
                value={status}
                onChange={(e) => setStatus(e.target.value as typeof status)}
              >
                <option value="">Todos</option>
                {BOARD_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {STATUS_LABEL[s]}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {tab === 'board' && (
          <p className="max-w-prose text-sm text-muted-foreground">
            Reclamações aceitas pela gestão: aguardando envio à síndica, já encaminhadas a ela ou
            resolvidas. Antes de registrar uma nova, veja se o problema já está aqui.
          </p>
        )}

        {loading && <ListSkeleton />}
        {!loading && error && (
          <ErrorState onRetry={() => setReload((n) => n + 1)}>
            Não foi possível carregar as reclamações.
          </ErrorState>
        )}
        {!loading && !error && list.length === 0 && (
          <EmptyState
            action={
              tab === 'mine' && canCreate ? (
                <Button asChild variant="outline">
                  <Link to="/reclamacoes/nova">Registrar a primeira</Link>
                </Button>
              ) : undefined
            }
          >
            {EMPTY_TEXT[tab]}
          </EmptyState>
        )}
        {/* Mural é para folhear e reconhecer o problema (foto e descrição): cards também no
          computador. As listas de acompanhamento viram tabela. */}
        {!loading && !error && tab === 'board' && (
          <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 2xl:grid-cols-3">
            {board.map((c) => (
              <ComplaintCard key={c.id} c={c} to={`/reclamacoes/${c.id}`} />
            ))}
          </ul>
        )}
        {!loading && !error && tab !== 'board' && (
          <ComplaintList
            rows={list}
            caption={tab === 'mine' ? 'Minhas reclamações' : 'Reclamações da minha unidade'}
            complaintOf={(c) => c}
            basePath="/reclamacoes"
          />
        )}
        {tab === 'board' && !loading && boardPage.number + 1 < boardPage.totalPages && (
          <Button
            variant="outline"
            className="min-h-[44px]"
            disabled={loadingMore}
            onClick={loadMore}
          >
            Carregar mais
          </Button>
        )}
      </TabPanel>
    </Page>
  );
}
