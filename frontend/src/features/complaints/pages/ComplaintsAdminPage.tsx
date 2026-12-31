import { useCallback, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Send, ListTree } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Page, PageHeader } from '@/components/layout/Page';
import { TabBar, TabPanel } from '@/components/list/TabBar';
import { formatInstantBR, todayIsoSP } from '@/lib/date';
import { useIsTableScreen } from '@/lib/useIsDesktop';
import { useRecords } from '@/lib/useRecords';
import {
  adminAction,
  adminQueue,
  backendMessage,
  isChargeable,
  type AdminComplaintRow,
  type ComplaintStatus,
} from '../api/complaintsApi';
import { AUTHOR_COLUMN, ComplaintList, type ComplaintColumn } from '../components/ComplaintList';
import { SyndicCharge } from '../components/SyndicCharge';

interface QueueTab {
  key: string;
  label: string;
  statuses: ComplaintStatus[];
  empty?: string;
  /** Colunas da tabela: cada fila mostra as datas que importam nela. */
  show: ComplaintColumn[];
  /** Largura da coluna de ações; sem ela, a fila não tem ação por linha. */
  actionsClassName?: string;
}

const TABS: QueueTab[] = [
  {
    key: 'pending',
    label: 'Pendentes',
    statuses: ['OPEN', 'IN_REVIEW'],
    empty: 'Nenhuma reclamação para analisar.',
    show: [
      ['status', 'wide'],
      'type',
      'location',
      'summary',
      'sent',
      ['received', 'wide'],
      'photo',
    ],
    actionsClassName: 'w-[8.5rem]',
  },
  {
    key: 'accepted',
    label: 'Aceitas',
    statuses: ['READY'],
    empty: 'Nenhuma reclamação aceita aguardando envio à síndica.',
    show: [
      ['status', 'wide'],
      'type',
      'location',
      'summary',
      ['sent', 'wide'],
      ['received', 'full'],
      'accepted',
      'photo',
    ],
    actionsClassName: 'w-28',
  },
  {
    key: 'forwarded',
    label: 'Encaminhadas',
    statuses: ['FORWARDED'],
    show: [
      ['status', 'full'],
      'type',
      'location',
      'summary',
      ['sent', 'full'],
      ['accepted', 'full'],
      ['forwarded', 'wide'],
      'due',
      'charged',
      ['photo', 'full'],
    ],
    actionsClassName: 'w-[5.5rem]',
  },
  {
    key: 'resolved',
    label: 'Resolvidas',
    statuses: ['RESOLVED'],
    show: [
      ['status', 'full'],
      'type',
      'location',
      'summary',
      'sent',
      ['forwarded', 'wide'],
      ['due', 'full'],
      'closed',
      'rating',
      ['photo', 'full'],
    ],
  },
  {
    key: 'rejected',
    label: 'Recusadas',
    statuses: ['REJECTED'],
    show: [
      ['status', 'wide'],
      'type',
      'location',
      'summary',
      'reason',
      'sent',
      'closed',
      ['photo', 'wide'],
    ],
  },
  {
    key: 'disapproved',
    label: 'Reprovadas',
    statuses: ['DISAPPROVED'],
    show: [
      ['status', 'full'],
      'type',
      'location',
      'summary',
      'reason',
      ['sent', 'wide'],
      'forwarded',
      'closed',
      ['photo', 'wide'],
    ],
  },
];

export function ComplaintsAdminPage() {
  const desktop = useIsTableScreen();
  // Aba no endereço: ao voltar do detalhe a gestão continua na fila em que estava.
  const [params, setParams] = useSearchParams();
  const tab = TABS.find((t) => t.key === params.get('aba')) ?? TABS[0];
  const fetchPage = useCallback(
    (page: number, size?: number) =>
      size ? adminQueue(tab.statuses, page, size) : adminQueue(tab.statuses, page),
    [tab]
  );
  const list = useRecords<AdminComplaintRow>(fetchPage, desktop);
  const { rows, loading, refresh } = list;
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [chargingId, setChargingId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const today = todayIsoSP();
  const canCharge = (r: AdminComplaintRow) => isChargeable(r.complaint, today);
  const chargeable = rows.filter(canCharge).map((r) => r.complaint.id);
  const chosen = chargeable.filter((id) => selected.has(id));
  const toCharge = chosen.length > 0 ? chosen : chargeable;

  const resetCharge = () => {
    setSelected(new Set());
    setChargingId(null);
  };
  const changeTab = (key: string) => {
    resetCharge();
    setParams(key === TABS[0].key ? {} : { aba: key }, { replace: true });
  };
  const onCharged = () => {
    resetCharge();
    refresh();
  };

  const advance = async (id: string, action: 'start-review' | 'ready', ok: string) => {
    setBusyId(id);
    try {
      await adminAction(id, action);
      toast.success(ok);
    } catch (err) {
      toast.error(backendMessage(err, 'Não foi possível concluir a ação.'));
    } finally {
      setBusyId(null);
      refresh();
    }
  };

  /** O próximo passo de cada situação; o resto continua no detalhe. */
  const actions = (row: AdminComplaintRow) => {
    const c = row.complaint;
    if (c.status === 'OPEN')
      return (
        <Button
          variant="outline"
          disabled={busyId === c.id}
          aria-label={`Iniciar análise da #${c.code}`}
          onClick={() => advance(c.id, 'start-review', 'Análise iniciada.')}
        >
          Iniciar análise
        </Button>
      );
    if (c.status === 'IN_REVIEW')
      return (
        <Button
          disabled={busyId === c.id}
          aria-label={`Aceitar a #${c.code}`}
          onClick={() => advance(c.id, 'ready', 'Reclamação aceita.')}
        >
          Aceitar
        </Button>
      );
    if (c.status === 'READY')
      return (
        <Button asChild variant="outline">
          <Link
            to={`/admin/reclamacoes/encaminhar?id=${c.id}`}
            aria-label={`Encaminhar a #${c.code}`}
          >
            Encaminhar
          </Link>
        </Button>
      );
    if (canCharge(row))
      return (
        <Button
          variant="outline"
          aria-label={`Cobrar a síndica pela #${c.code}`}
          onClick={() => setChargingId(c.id)}
        >
          Cobrar
        </Button>
      );
    return null;
  };

  return (
    <Page variant="table">
      <PageHeader
        title="Gestão de reclamações"
        actions={
          <>
            <Button asChild variant="outline">
              <Link to="/admin/reclamacoes/catalogo">
                <ListTree aria-hidden="true" /> Catálogo
              </Link>
            </Button>
            <Button asChild>
              <Link to="/admin/reclamacoes/encaminhar">
                <Send aria-hidden="true" /> Encaminhar à síndica
              </Link>
            </Button>
          </>
        }
      />

      <TabBar id="gestao" label="Status" tabs={TABS} value={tab.key} onChange={changeTab} />

      <TabPanel id="gestao" value={tab.key}>
        {tab.key === 'accepted' && rows.length > 0 && (
          <div className="flex flex-col gap-2 rounded-md border p-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm">
              Aceitas e ainda não levadas à síndica. O app monta o e-mail para você enviar.
            </p>
            <Button asChild>
              <Link to="/admin/reclamacoes/encaminhar">
                <Send aria-hidden="true" /> Preparar e-mail
              </Link>
            </Button>
          </div>
        )}

        {tab.key === 'forwarded' && chargeable.length > 0 && (
          <div className="space-y-3 rounded-md border p-3 lg:flex lg:flex-wrap lg:items-center lg:justify-between lg:gap-3 lg:space-y-0 [&>section]:w-full">
            <p className="text-sm">
              {chosen.length > 0
                ? `${chosen.length} selecionada(s) para cobrar.`
                : `${chargeable.length} encaminhada(s) sem resposta da síndica ou com prazo vencido.`}
            </p>
            <SyndicCharge
              // Seleção mudou: o texto já preparado não vale mais.
              key={toCharge.join()}
              ids={toCharge}
              label={`Cobrar síndica (${toCharge.length})`}
              onCharged={onCharged}
            />
          </div>
        )}

        <ComplaintList
          // Busca, filtro e ordem são de cada fila.
          key={tab.key}
          rows={rows}
          total={list.total}
          loading={loading}
          error={list.error && 'Não foi possível carregar as reclamações.'}
          onRetry={refresh}
          empty={tab.empty ?? 'Nenhuma reclamação.'}
          caption={`Reclamações: ${tab.label}`}
          complaintOf={(r) => r.complaint}
          basePath="/admin/reclamacoes"
          show={tab.show}
          author={rows.some((r) => r.authorName || r.unitCode) ? AUTHOR_COLUMN : undefined}
          actions={tab.actionsClassName ? actions : undefined}
          actionsClassName={tab.actionsClassName}
          selection={
            chargeable.length > 0
              ? { selected, onChange: setSelected, canSelect: canCharge }
              : undefined
          }
          below={({ complaint: c }) =>
            chargingId === c.id && (
              <SyndicCharge
                ids={[c.id]}
                label="Tentar de novo"
                onCharged={onCharged}
                onClose={() => setChargingId(null)}
              />
            )
          }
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
        {!loading && list.hasMore && (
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
