import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Page, PageHeader } from '@/components/layout/Page';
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
import { ComplaintList, type ComplaintColumn } from '../components/ComplaintList';
import { useAuth } from '@/features/auth/useAuth';
import { useIsTableScreen } from '@/lib/useIsDesktop';
import { useRecords } from '@/lib/useRecords';

type Tab = 'board' | 'mine' | 'unit';
/** Aba no endereço (`?aba=minhas`): sobrevive ao voltar do detalhe. */
const TAB_PARAM: Record<Tab, string | null> = { board: null, mine: 'minhas', unit: 'unidade' };
const EMPTY_TEXT: Record<Tab, string> = {
  board: 'Nenhuma reclamação aceita, encaminhada ou resolvida.',
  mine: 'Você ainda não registrou reclamações.',
  unit: 'Nenhuma reclamação registrada pela sua unidade.',
};
const CAPTION: Record<Tab, string> = {
  board: 'Mural de reclamações',
  mine: 'Minhas reclamações',
  unit: 'Reclamações da minha unidade',
};
const BOARD_COLUMNS: ComplaintColumn[] = [
  'status',
  'type',
  'location',
  'summary',
  ['sent', 'full'],
  'forwarded',
  'due',
  ['response', 'wide'],
  'photo',
];
const OWN_COLUMNS: ComplaintColumn[] = [
  'status',
  'type',
  'location',
  'summary',
  'sent',
  ['received', 'full'],
  ['accepted', 'wide'],
  'forwarded',
  'due',
  ['closed', 'full'],
  ['photo', 'wide'],
];
/** Listas que a API devolve inteiras, sem paginação. */
const asPage = (content: Complaint[]) => ({ content, number: 0, totalPages: 1 });
const SELECT =
  'flex h-11 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

export function ComplaintsPage() {
  const { user } = useAuth();
  const desktop = useIsTableScreen();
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

  // No computador vem o mural inteiro e a barra da tabela filtra; no celular, o servidor filtra.
  const fetchPage = useCallback(
    (page: number, size?: number) => {
      if (tab === 'mine') return listMine().then(asPage);
      if (tab === 'unit') return listUnit().then(asPage);
      if (size) return listBoard({ page, size });
      return listBoard({
        typeId: typeId || undefined,
        locationId: locationId || undefined,
        status: status || undefined,
        page,
      });
    },
    [tab, typeId, locationId, status]
  );
  const list = useRecords<Complaint>(fetchPage, desktop);

  useEffect(() => {
    getCatalog()
      .then(setCatalog)
      .catch(() => {});
  }, []);

  return (
    <Page variant="table">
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
        {tab === 'board' && !desktop && (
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

        <ComplaintList
          // Busca, filtro e ordem são de cada aba.
          key={tab}
          rows={list.rows}
          total={list.total}
          loading={list.loading}
          error={list.error && 'Não foi possível carregar as reclamações.'}
          onRetry={list.refresh}
          empty={EMPTY_TEXT[tab]}
          emptyAction={
            tab === 'mine' && canCreate ? (
              <Button asChild variant="outline">
                <Link to="/reclamacoes/nova">Registrar a primeira</Link>
              </Button>
            ) : undefined
          }
          caption={CAPTION[tab]}
          complaintOf={(c) => c}
          basePath="/reclamacoes"
          show={tab === 'board' ? BOARD_COLUMNS : OWN_COLUMNS}
        />
        {!list.loading && list.hasMore && (
          <Button
            variant="outline"
            className="min-h-[44px]"
            disabled={list.loadingMore}
            onClick={list.loadMore}
          >
            Carregar mais
          </Button>
        )}
      </TabPanel>
    </Page>
  );
}
