import { Button } from '@/components/ui/button';
import { Page, PageHeader } from '@/components/layout/Page';
import { useIsTableScreen } from '@/lib/useIsDesktop';
import { useRecords } from '@/lib/useRecords';
import { syndicComplaintPhotoPath, syndicList, type Complaint } from '../api/complaintsApi';
import { ComplaintList } from '../components/ComplaintList';

/** Tela da síndica: só as reclamações encaminhadas a ela, sem autor nem unidade. */
export function SyndicComplaintsPage() {
  const list = useRecords<Complaint>(syndicList, useIsTableScreen());

  return (
    <Page variant="table">
      <PageHeader
        title="Reclamações para a síndica"
        description="Reclamações que a gestão encaminhou. Defina o prazo, responda, marque como resolvida ou reprove com o motivo."
      />
      <ComplaintList
        rows={list.rows}
        total={list.total}
        loading={list.loading}
        error={list.error && 'Não foi possível carregar as reclamações.'}
        onRetry={list.refresh}
        empty="Nenhuma reclamação encaminhada aguardando retorno da síndica."
        caption="Reclamações encaminhadas à síndica"
        complaintOf={(c) => c}
        basePath="/sindica/reclamacoes"
        show={[
          ['status', 'full'],
          'type',
          'location',
          'summary',
          ['sent', 'wide'],
          'forwarded',
          'due',
          'response',
          'photo',
        ]}
        photoPath={syndicComplaintPhotoPath}
        meta={(c) => c.syndicResponse && <p className="text-sm">Já respondida</p>}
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
    </Page>
  );
}
