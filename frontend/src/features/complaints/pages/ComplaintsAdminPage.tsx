import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Link } from 'react-router-dom';
import { Send, ListTree } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Page, PageHeader } from '@/components/layout/Page';
import {
  adminQueue,
  backendMessage,
  chargeSyndic,
  isChargeable,
  type AdminComplaintRow,
  type ComplaintStatus,
} from '../api/complaintsApi';
import { formatInstantBR, todayIsoSP } from '@/lib/date';
import { ComplaintThumbnail } from '../components/ComplaintThumbnail';
import { StatusBadge } from '../components/StatusBadge';

const TABS: { key: string; label: string; statuses: ComplaintStatus[] }[] = [
  { key: 'pending', label: 'Pendentes', statuses: ['OPEN', 'IN_REVIEW'] },
  { key: 'accepted', label: 'Aceitas', statuses: ['READY'] },
  { key: 'forwarded', label: 'Encaminhadas', statuses: ['FORWARDED'] },
  { key: 'resolved', label: 'Resolvidas', statuses: ['RESOLVED'] },
  { key: 'rejected', label: 'Recusadas', statuses: ['REJECTED'] },
  { key: 'disapproved', label: 'Reprovadas', statuses: ['DISAPPROVED'] },
];

export function ComplaintsAdminPage() {
  const [tab, setTab] = useState(TABS[0]);
  const [rows, setRows] = useState<AdminComplaintRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState({ number: 0, totalPages: 1 });
  const [loadingMore, setLoadingMore] = useState(false);
  const [reload, setReload] = useState(0);
  const [confirmingCharge, setConfirmingCharge] = useState(false);
  const [charging, setCharging] = useState(false);
  const refresh = useCallback(() => setReload((n) => n + 1), []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    adminQueue(tab.statuses, 0)
      .then((p) => {
        if (!active) return;
        setRows(p.content);
        setPage({ number: p.number, totalPages: p.totalPages });
      })
      .catch(() => {
        if (!active) return;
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

      <div role="tablist" aria-label="Status" className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button
            key={t.key}
            role="tab"
            aria-selected={tab.key === t.key}
            onClick={() => setTab(t)}
            className={`min-h-[44px] rounded-md px-4 text-sm font-medium ${
              tab.key === t.key ? 'bg-primary text-primary-foreground' : 'bg-muted'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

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
        <div className="space-y-2 rounded-md border p-3">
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
            <div role="alertdialog" aria-label="Confirmar cobrança" className="flex gap-2">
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

      {loading && <p>Carregando…</p>}
      {!loading && rows.length === 0 && (
        <p className="text-muted-foreground">
          {tab.key === 'pending'
            ? 'Nenhuma reclamação para analisar.'
            : tab.key === 'accepted'
              ? 'Nenhuma reclamação aceita aguardando envio à síndica.'
              : 'Nenhuma reclamação.'}
        </p>
      )}
      <ul className="grid grid-cols-1 gap-2 xl:grid-cols-2">
        {rows.map(({ complaint: c, authorName, unitCode }) => (
          <li key={c.id}>
            <Link
              to={`/admin/reclamacoes/${c.id}`}
              className="flex min-h-[44px] gap-3 rounded-lg border p-3 hover:bg-muted/50"
            >
              <ComplaintThumbnail c={c} />
              <div className="flex min-w-0 flex-1 flex-col items-start gap-1 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="font-medium">
                    #{c.code} {c.typeName} › {c.subtypeName} — {c.locationName}
                  </p>
                  {authorName && (
                    <p className="text-sm text-muted-foreground">
                      {authorName} · {unitCode ?? '—'}
                    </p>
                  )}
                  {c.status === 'FORWARDED' && c.lastChargedAt && (
                    <p className="text-xs text-muted-foreground">
                      Última cobrança em {formatInstantBR(c.lastChargedAt)}
                    </p>
                  )}
                </div>
                <StatusBadge status={c.status} />
              </div>
            </Link>
          </li>
        ))}
      </ul>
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
    </Page>
  );
}
