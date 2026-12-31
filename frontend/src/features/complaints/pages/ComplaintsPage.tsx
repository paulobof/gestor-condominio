import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Page, PageHeader } from '@/components/layout/Page';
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
import { useAuth } from '@/features/auth/useAuth';

type Tab = 'board' | 'mine' | 'unit';
const SELECT =
  'flex h-11 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

export function ComplaintsPage() {
  const { user } = useAuth();
  // Só quem tem unidade registra reclamação (o backend recusa os demais com 403).
  const canCreate = !!user?.unitId;
  const [tab, setTab] = useState<Tab>('board');
  const [catalog, setCatalog] = useState<Catalog>({ types: [], locations: [] });
  const [typeId, setTypeId] = useState('');
  const [locationId, setLocationId] = useState('');
  const [status, setStatus] = useState<'' | BoardStatus>('');
  const [board, setBoard] = useState<Complaint[]>([]);
  const [mine, setMine] = useState<Complaint[]>([]);
  const [unit, setUnit] = useState<Complaint[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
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
  }, [tab, typeId, locationId, status]);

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
  }, [tab]);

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

      <div role="tablist" aria-label="Visualização" className="flex gap-2">
        {(
          [
            ['board', 'Mural'],
            ['mine', 'Minhas reclamações'],
            // Moradores da mesma unidade veem as reclamações uns dos outros.
            ...(canCreate ? ([['unit', 'Da minha unidade']] as const) : []),
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={`min-h-[44px] rounded-md px-4 text-sm font-medium ${
              tab === key ? 'bg-primary text-primary-foreground' : 'bg-muted'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'board' && (
        <div className="grid gap-3 sm:grid-cols-3">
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
          <div className="space-y-1">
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
        <p className="text-sm text-muted-foreground">
          Reclamações aceitas pela gestão: aguardando envio à síndica, já encaminhadas a ela ou
          resolvidas. Antes de registrar uma nova, veja se o problema já está aqui.
        </p>
      )}

      {loading && <p>Carregando…</p>}
      {!loading && error && <p role="alert">Não foi possível carregar as reclamações.</p>}
      {!loading && !error && list.length === 0 && (
        <p className="text-muted-foreground">
          {tab === 'board'
            ? 'Nenhuma reclamação aceita, encaminhada ou resolvida.'
            : tab === 'mine'
              ? 'Você ainda não registrou reclamações.'
              : 'Nenhuma reclamação registrada pela sua unidade.'}
        </p>
      )}
      <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        {list.map((c) => (
          <ComplaintCard key={c.id} c={c} to={`/reclamacoes/${c.id}`} />
        ))}
      </ul>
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
    </Page>
  );
}
