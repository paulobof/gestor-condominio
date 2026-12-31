import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { Page, PageHeader } from '@/components/layout/Page';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/list/ListStates';
import { TabBar, TabPanel } from '@/components/list/TabBar';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  listParkingRentals,
  type ParkingRental,
  type ParkingRentalStatus,
} from '../api/parkingRentalsApi';

const STATUS_LABEL: Record<ParkingRentalStatus, string> = {
  ACTIVE: 'Ativos',
  RENTED: 'Alugados',
  ARCHIVED: 'Arquivados',
};

const brl = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export function ParkingRentalsListPage() {
  const [status, setStatus] = useState<ParkingRentalStatus>('ACTIVE');
  const [items, setItems] = useState<ParkingRental[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setFailed(false);
    listParkingRentals(status)
      .then((p) => {
        if (active) setItems(p.content);
      })
      .catch(() => {
        if (!active) return;
        setFailed(true);
        toast.error('Erro ao carregar anúncios de vagas.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [status, attempt]);

  return (
    <Page variant="list">
      <PageHeader
        title="Aluguel de Vagas"
        accent="blue"
        actions={
          <Button asChild className="min-h-[44px]">
            <Link to="/vagas/aluguel/novo">Anunciar vaga</Link>
          </Button>
        }
      />
      <TabBar
        id="vagas"
        label="Filtrar por status"
        tabs={(Object.keys(STATUS_LABEL) as ParkingRentalStatus[]).map((s) => ({
          key: s,
          label: STATUS_LABEL[s],
        }))}
        value={status}
        onChange={setStatus}
      />
      <TabPanel id="vagas" value={status}>
        {loading ? (
          <ListSkeleton rows={3} />
        ) : failed ? (
          <ErrorState onRetry={() => setAttempt((n) => n + 1)}>
            Não foi possível carregar as vagas.
          </ErrorState>
        ) : items.length === 0 ? (
          <EmptyState>Nenhuma vaga anunciada.</EmptyState>
        ) : (
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {items.map((r) => (
              <li key={r.id}>
                <Link
                  to={`/vagas/aluguel/${r.id}`}
                  className="block h-full rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                >
                  <Card className="h-full transition-colors hover:bg-muted/50">
                    <CardHeader className="p-4 pb-2">
                      <CardTitle className="text-base">
                        Torre {r.tower} · Andar {r.floor} · Vaga {r.spotNumber}
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="p-4 pt-0">
                      <p className="text-sm font-medium">{brl(r.monthlyPrice)}/mês</p>
                    </CardContent>
                  </Card>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </TabPanel>
    </Page>
  );
}
