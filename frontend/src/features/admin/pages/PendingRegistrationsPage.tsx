import { useEffect, useState } from 'react';
import { Page, PageHeader } from '@/components/layout/Page';
import { DataList, type Column } from '@/components/list/DataList';
import { ListCard } from '@/components/list/ListCard';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  approveRegistration,
  listPending,
  rejectRegistration,
  type PendingRegistration,
} from '../api/adminApi';
import { Check, X } from 'lucide-react';
import { formatDateBR, formatInstantBR } from '@/lib/date';
import { useIsTableScreen } from '@/lib/useIsDesktop';
import { useRecords } from '@/lib/useRecords';

export function PendingRegistrationsPage() {
  const list = useRecords<PendingRegistration>(listPending, useIsTableScreen());
  const { rows: items, refresh: reload } = list;
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  useEffect(() => {
    if (rejecting) document.getElementById('reject-reason')?.focus();
  }, [rejecting]);

  const handleApprove = async (id: string) => {
    try {
      await approveRegistration(id);
      toast.success('Cadastro aprovado.');
      reload();
    } catch {
      toast.error('Erro ao aprovar.');
    }
  };

  const handleReject = async (id: string) => {
    if (!rejectReason.trim()) return;
    try {
      await rejectRegistration(id, rejectReason);
      toast.success('Cadastro rejeitado.');
      setRejecting(null);
      setRejectReason('');
      reload();
    } catch {
      toast.error('Erro ao rejeitar.');
    }
  };

  const cancelReject = () => {
    setRejecting(null);
    setRejectReason('');
  };

  const actions = (it: PendingRegistration) => (
    <>
      <Button aria-label={`Aprovar ${it.fullName}`} onClick={() => handleApprove(it.userId)}>
        <Check aria-hidden="true" /> Aprovar
      </Button>
      <Button
        variant="outline"
        className="text-destructive"
        aria-label={`Rejeitar ${it.fullName}`}
        onClick={() => setRejecting(it.userId)}
      >
        <X aria-hidden="true" /> Rejeitar
      </Button>
    </>
  );
  const rejectForm = (it: PendingRegistration) =>
    rejecting === it.userId && (
      <div className="max-w-xl space-y-2">
        <Label htmlFor="reject-reason">Motivo da rejeição</Label>
        <Input
          id="reject-reason"
          value={rejectReason}
          onChange={(e) => setRejectReason(e.target.value)}
          placeholder="Ex.: não é morador da unidade"
          aria-describedby="reject-reason-hint"
        />
        <p id="reject-reason-hint" className="text-sm text-muted-foreground">
          O morador recebe este motivo pelo WhatsApp.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="destructive"
            onClick={() => handleReject(it.userId)}
            disabled={!rejectReason.trim()}
          >
            Confirmar rejeição
          </Button>
          <Button variant="outline" onClick={cancelReject}>
            Cancelar
          </Button>
        </div>
      </div>
    );
  const columns: Column<PendingRegistration>[] = [
    {
      header: 'Nome',
      sort: (it) => it.fullName,
      cell: (it) => <span className="font-medium">{it.fullName}</span>,
    },
    { header: 'Unidade', className: 'w-24', sort: (it) => it.unitCode, cell: (it) => it.unitCode },
    { header: 'E-mail', sort: (it) => it.email, cell: (it) => it.email },
    { header: 'Telefone', className: 'w-36 tabular-nums', cell: (it) => it.phone },
    {
      header: 'Nascimento',
      from: 'wide',
      className: 'w-28 tabular-nums',
      sort: (it) => it.birthDate,
      cell: (it) => (it.birthDate ? formatDateBR(it.birthDate) : '—'),
    },
    {
      header: 'Pedido em',
      className: 'w-28 tabular-nums',
      sort: (it) => it.createdAt,
      cell: (it) => formatInstantBR(it.createdAt),
    },
    { header: 'Ações', className: 'w-52', actions: true, cell: actions },
  ];

  return (
    <Page variant="table">
      <PageHeader title="Cadastros pendentes" accent="ink" />
      <DataList
        rows={items}
        getKey={(it) => it.userId}
        caption="Cadastros pendentes"
        noun={['cadastro', 'cadastros']}
        total={list.total}
        loading={list.loading}
        error={list.error && 'Não foi possível carregar os cadastros pendentes.'}
        onRetry={reload}
        empty="Nenhum cadastro pendente."
        search={(it) => `${it.fullName} ${it.unitCode} ${it.email} ${it.phone}`}
        searchPlaceholder="Buscar nome ou contato"
        columns={columns}
        below={rejectForm}
        card={(it) => (
          <ListCard title={it.fullName} actions={rejectForm(it) || actions(it)}>
            <p>Unidade {it.unitCode}</p>
            <p className="break-all text-muted-foreground">{it.email}</p>
            <p className="tabular-nums text-muted-foreground">{it.phone}</p>
            {it.birthDate && (
              <p className="tabular-nums text-muted-foreground">
                Nascimento: <span>{formatDateBR(it.birthDate)}</span>
              </p>
            )}
          </ListCard>
        )}
      />
      {!list.loading && list.hasMore && (
        <Button variant="outline" disabled={list.loadingMore} onClick={list.loadMore}>
          Carregar mais
        </Button>
      )}
    </Page>
  );
}
