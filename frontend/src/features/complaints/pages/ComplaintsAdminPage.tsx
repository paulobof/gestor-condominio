import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Link, useSearchParams } from 'react-router-dom';
import { Send, ListTree } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Page, PageHeader } from '@/components/layout/Page';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/list/ListStates';
import { TabBar, TabPanel } from '@/components/list/TabBar';
import {
  adminQueue,
  backendMessage,
  chargeSyndic,
  isChargeable,
  type AdminComplaintRow,
  type ComplaintStatus,
} from '../api/complaintsApi';
import { formatInstantBR, todayIsoSP } from '@/lib/date';
import { ComplaintList } from '../components/ComplaintList';

const TABS: { key: string; label: string; statuses: ComplaintStatus[] }[] = [
  { key: 'pending', label: 'Pendentes', statuses: ['OPEN', 'IN_REVIEW'] },
  { key: 'accepted', label: 'Aceitas', statuses: ['READY'] },
  { key: 'forwarded', label: 'Encaminhadas', statuses: ['FORWARDED'] },
  { key: 'resolved', label: 'Resolvidas', statuses: ['RESOLVED'] },
  { key: 'rejected', label: 'Recusadas', statuses: ['REJECTED'] },
  { key: 'disapproved', label: 'Reprovadas', statuses: ['DISAPPROVED'] },
];

export function ComplaintsAdminPage() {
  // Aba no endereço: ao voltar do detalhe a gestão continua na fila em que estava.
  const [params, setParams] = useSearchParams();
  const tab = TABS.find((t) => t.key === params.get('aba')) ?? TABS[0];
  const [rows, setRows] = useState<AdminComplaintRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [page, setPage] = useState({ number: 0, totalPages: 1 });
  const [loadingMore, setLoadingMore] = useState(false);
  const [reload, setReload] = useState(0);
  const [confirmingCharge, setConfirmingCharge] = useState(false);
  const [charging, setCharging] = useState(false);
  const refresh = useCallback(() => setReload((n) => n + 1), []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(false);
    adminQueue(tab.statuses, 0)
      .then((p) => {
        if (!active) return;
        setRows(p.content);
        setPage({ number: p.number, totalPages: p.totalPages });
      })
      .catch(() => {
        if (!active) return;
        setError(true);
        setRows([]);
        setPage({ number: 0, totalPages: 1 });
      })
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [tab, reload]);

  const today = todayIsoSP();
  const chargeable = rows.filter((r) => isChargeable(r.complaint, today)).map((r) => r.complaint);

  const chargeAll = async () => {
    setCharging(true);
    try {
      const r = await chargeSyndic(chargeable.map((c) => c.id));
      toast.success(`Cobrança enviada à síndica (${r.count} reclamação(ões)).`);
      setConfirmingCharge(false);
      refresh();
    } catch (err) {
      toast.error(backendMessage(err, 'Não foi possível cobrar a síndica.'));
    } finally {
      setCharging(false);
    }
  };

  const loadMore = () => {
    setLoadingMore(true);
    adminQueue(tab.statuses, page.number + 1)
      .then((p) => {
        setRows((prev) => [...prev, ...p.content]);
        setPage({ number: p.number, totalPages: p.totalPages });
      })
      .catch(() => {})
      .finally(() => setLoadingMore(false));
  };

  return (
    <Page variant="list">
      <PageHeader
        title="Gestão de reclamações"
        actions={
          <>
            <Button asChild variant="outline" className="min-h-[44px]">
              <Link to="/admin/reclamacoes/catalogo">
                <ListTree aria-hidden="true" /> Catálogo
              </Link>
            </Button>
            <Button asChild className="min-h-[44px]">
              <Link to="/admin/reclamacoes/encaminhar">
                <Send aria-hidden="true" /> Encaminhar à síndica
              </Link>
            </Button>
          </>
        }
      />

      <TabBar
        id="gestao"
        label="Status"
        tabs={TABS}
        value={tab.key}
        onChange={(key) => setParams(key === TABS[0].key ? {} : { aba: key }, { replace: true })}
      />

      <TabPanel id="gestao" value={tab.key}>
        {tab.key === 'accepted' && !loading && rows.length > 0 && (
          <div className="flex flex-col gap-2 rounded-md border p-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm">
              Aceitas e ainda não enviadas à síndica. Ela só vê depois do envio.
            </p>
            <Button asChild className="min-h-[44px]">
              <Link to="/admin/reclamacoes/encaminhar">
                <Send aria-hidden="true" /> Enviar para a síndica
              </Link>
            </Button>
          </div>
        )}

        {tab.key === 'forwarded' && !loading && chargeable.length > 0 && (
          <div className="flex flex-col gap-2 rounded-md border p-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm">
              {chargeable.length} encaminhada(s) sem resposta da síndica ou com prazo vencido.
            </p>
            {!confirmingCharge ? (
              <Button
                variant="outline"
                className="min-h-[44px]"
                onClick={() => setConfirmingCharge(true)}
              >
                Cobrar síndica ({chargeable.length})
              </Button>
            ) : (
              <div
                role="alertdialog"
                aria-label="Confirmar cobrança"
                className="flex flex-wrap gap-2"
              >
                <Button className="min-h-[44px]" disabled={charging} onClick={chargeAll}>
                  Enviar cobrança por WhatsApp
                </Button>
                <Button
                  variant="outline"
                  className="min-h-[44px]"
                  onClick={() => setConfirmingCharge(false)}
                >
                  Voltar
                </Button>
              </div>
            )}
          </div>
        )}

        {loading && <ListSkeleton />}
        {!loading && error && (
          <ErrorState onRetry={refresh}>Não foi possível carregar as reclamações.</ErrorState>
        )}
        {!loading && !error && rows.length === 0 && (
          <EmptyState>
            {tab.key === 'pending'
              ? 'Nenhuma reclamação para analisar.'
              : tab.key === 'accepted'
                ? 'Nenhuma reclamação aceita aguardando envio à síndica.'
                : 'Nenhuma reclamação.'}
          </EmptyState>
        )}
        {!loading && (
          <ComplaintList
            rows={rows}
            caption={`Reclamações: ${tab.label}`}
            complaintOf={(r) => r.complaint}
            basePath="/admin/reclamacoes"
            meta={({ complaint: c, authorName, unitCode }) => (
              <>
                {authorName && (
                  <p className="text-sm">
                    {authorName} · {unitCode ?? '—'}
                  </p>
                )}
                {c.status === 'FORWARDED' && c.lastChargedAt && (
                  <p className="text-xs text-muted-foreground">
                    Última cobrança em {formatInstantBR(c.lastChargedAt)}
                  </p>
                )}
              </>
            )}
          />
        )}
        {!loading && page.number + 1 < page.totalPages && (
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
