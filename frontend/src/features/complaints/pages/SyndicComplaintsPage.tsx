import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Page, PageHeader } from '@/components/layout/Page';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/list/ListStates';
import { syndicComplaintPhotoPath, syndicList, type Complaint } from '../api/complaintsApi';
import { ComplaintList } from '../components/ComplaintList';

/** Tela da síndica: só as reclamações encaminhadas a ela, sem autor nem unidade. */
export function SyndicComplaintsPage() {
  const [rows, setRows] = useState<Complaint[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [page, setPage] = useState({ number: 0, totalPages: 1 });

  const load = (pageNo: number) => {
    setLoading(true);
    setError(false);
    syndicList(pageNo)
      .then((p) => {
        setRows((prev) => (pageNo === 0 ? p.content : [...prev, ...p.content]));
        setPage({ number: p.number, totalPages: p.totalPages });
      })
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  };

  useEffect(() => load(0), []);

  return (
    <Page variant="list">
      <PageHeader
        title="Reclamações para a síndica"
        description="Reclamações que a gestão encaminhou. Defina o prazo, responda, marque como resolvida ou reprove com o motivo."
      />
      {loading && rows.length === 0 && <ListSkeleton />}
      {error && (
        <ErrorState onRetry={() => load(0)}>Não foi possível carregar as reclamações.</ErrorState>
      )}
      {!loading && !error && rows.length === 0 && (
        <EmptyState>Nenhuma reclamação encaminhada aguardando retorno da síndica.</EmptyState>
      )}
      <ComplaintList
        rows={rows}
        caption="Reclamações encaminhadas à síndica"
        complaintOf={(c) => c}
        basePath="/sindica/reclamacoes"
        photoPath={syndicComplaintPhotoPath}
        meta={(c) => c.syndicResponse && <p className="text-sm">Já respondida</p>}
      />
      {!loading && page.number + 1 < page.totalPages && (
        <Button variant="outline" className="min-h-[44px]" onClick={() => load(page.number + 1)}>
          Carregar mais
        </Button>
      )}
    </Page>
  );
}
