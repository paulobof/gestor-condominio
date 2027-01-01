import { useCallback, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Page, PageHeader } from '@/components/layout/Page';
import { DataList, type Column } from '@/components/list/DataList';
import { TabBar, TabPanel } from '@/components/list/TabBar';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { formatInstantBR } from '@/lib/date';
import { useListLocation } from '@/lib/useBackTo';
import { useIsTableScreen } from '@/lib/useIsDesktop';
import { useRecords } from '@/lib/useRecords';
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

const COLUMNS = (to: (r: ParkingRental) => string, from: string): Column<ParkingRental>[] => [
  {
    header: 'Vaga',
    sort: (r) => r.spotNumber,
    cell: (r) => (
      <Link
        to={to(r)}
        state={{ from }}
        className="inline-flex min-h-7 items-center pointer-coarse:min-h-11 rounded font-medium text-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        Vaga {r.spotNumber}
      </Link>
    ),
  },
  { header: 'Torre', sort: (r) => r.tower, cell: (r) => r.tower },
  { header: 'Andar', sort: (r) => r.floor, cell: (r) => r.floor },
  {
    header: 'Valor por mês',
    className: 'tabular-nums',
    sort: (r) => r.monthlyPrice,
    cell: (r) => brl(r.monthlyPrice),
  },
  {
    header: 'Anunciada em',
    className: 'tabular-nums',
    sort: (r) => r.createdAt,
    cell: (r) => formatInstantBR(r.createdAt),
  },
];

export function ParkingRentalsListPage() {
  const [status, setStatus] = useState<ParkingRentalStatus>('ACTIVE');
  const fetchPage = useCallback(
    (page: number, size?: number) =>
      size || page ? listParkingRentals(status, page, size) : listParkingRentals(status),
    [status]
  );
  const list = useRecords<ParkingRental>(fetchPage, useIsTableScreen());
  const from = useListLocation();
  const navigate = useNavigate();
  const to = (r: ParkingRental) => `/vagas/aluguel/${r.id}`;

  return (
    <Page variant="table">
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
        <DataList
          key={status}
          rows={list.rows}
          getKey={(r) => r.id}
          caption={`Vagas: ${STATUS_LABEL[status]}`}
          noun={['vaga', 'vagas']}
          total={list.total}
          loading={list.loading}
          error={list.error && 'Não foi possível carregar as vagas.'}
          onRetry={list.refresh}
          empty={
            status === 'ACTIVE'
              ? 'Nenhuma vaga anunciada no momento. Aqui os moradores anunciam vagas de garagem para alugar.'
              : status === 'RENTED'
                ? 'Nenhuma vaga alugada.'
                : 'Nenhuma vaga arquivada.'
          }
          emptyAction={
            status === 'ACTIVE' && (
              <Button asChild variant="outline" className="min-h-[44px]">
                <Link to="/vagas/aluguel/novo">Anunciar a primeira vaga</Link>
              </Button>
            )
          }
          columns={COLUMNS(to, from)}
          filters={[
            { label: 'Torre', value: (r) => r.tower },
            { label: 'Andar', value: (r) => r.floor },
          ]}
          onOpen={(r) => navigate(to(r), { state: { from } })}
          cardsClassName="sm:grid-cols-2"
          card={(r) => (
            <li>
              <Link
                to={to(r)}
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
          )}
        />
        {!list.loading && list.hasMore && (
          <Button variant="outline" disabled={list.loadingMore} onClick={list.loadMore}>
            Carregar mais
          </Button>
        )}
      </TabPanel>
    </Page>
  );
}
