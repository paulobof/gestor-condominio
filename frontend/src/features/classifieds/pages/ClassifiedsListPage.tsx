import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Page, PageHeader } from '@/components/layout/Page';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/list/ListStates';
import { TabBar, TabPanel } from '@/components/list/TabBar';
import { useAuth } from '@/features/auth/useAuth';
import { listClassifieds, type Classified, type ClassifiedStatus } from '../api/classifiedsApi';

const STATUS_LABEL: Record<ClassifiedStatus, string> = {
  ACTIVE: 'Ativos',
  SOLD: 'Vendidos',
  ARCHIVED: 'Arquivados',
};

export function ClassifiedsListPage() {
  const { user } = useAuth();
  const [status, setStatus] = useState<ClassifiedStatus>('ACTIVE');
  const [items, setItems] = useState<Classified[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setFailed(false);
    listClassifieds(status)
      .then((p) => {
        if (active) setItems(p.content);
      })
      .catch(() => {
        if (!active) return;
        setFailed(true);
        toast.error('Erro ao carregar anúncios.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [status, attempt]);

  const list = loading ? (
    <ListSkeleton rows={3} />
  ) : failed ? (
    <ErrorState onRetry={() => setAttempt((n) => n + 1)}>
      Não foi possível carregar os anúncios.
    </ErrorState>
  ) : items.length === 0 ? (
    status === 'ACTIVE' ? (
      <EmptyState
        action={
          user && (
            <Button asChild variant="outline" className="min-h-[44px]">
              <Link to="/classificados/novo">Anunciar</Link>
            </Button>
          )
        }
      >
        Ainda não há anúncios. Aqui os moradores vendem, doam ou procuram itens entre vizinhos.
        {!user && ' Os anúncios aparecem aqui assim que um morador publicar.'}
      </EmptyState>
    ) : (
      <EmptyState>
        {status === 'SOLD' ? 'Nenhum anúncio vendido.' : 'Nenhum anúncio arquivado.'}
      </EmptyState>
    )
  ) : (
    <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
      {items.map((c) => (
        <li key={c.id}>
          <Link
            to={`/classificados/${c.id}`}
            className="block h-full rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            <Card className="h-full transition-colors hover:bg-muted/50">
              <CardHeader className="p-4 pb-2">
                <CardTitle className="text-base">{c.title}</CardTitle>
              </CardHeader>
              <CardContent className="p-4 pt-0">
                {c.price != null && (
                  <p className="text-sm font-medium">
                    {c.price.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                  </p>
                )}
              </CardContent>
            </Card>
          </Link>
        </li>
      ))}
    </ul>
  );

  return (
    <Page variant="list">
      <PageHeader
        title="Classificados"
        accent="green"
        actions={
          /* Anunciar exige conta: visitante só navega. */
          user && (
            <Button asChild className="min-h-[44px]">
              <Link to="/classificados/novo">Novo anúncio</Link>
            </Button>
          )
        }
      />
      {/* Visitante só vê anúncios ativos (o backend também força isso), então o filtro some. */}
      {user && (
        <TabBar
          id="anuncios"
          label="Filtrar por status"
          tabs={(Object.keys(STATUS_LABEL) as ClassifiedStatus[]).map((s) => ({
            key: s,
            label: STATUS_LABEL[s],
          }))}
          value={status}
          onChange={setStatus}
        />
      )}
      {user ? (
        <TabPanel id="anuncios" value={status}>
          {list}
        </TabPanel>
      ) : (
        list
      )}
    </Page>
  );
}
