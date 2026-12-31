import { useEffect, useState } from 'react';
import { Page, PageHeader } from '@/components/layout/Page';
import { DataList, type Column } from '@/components/list/DataList';
import { ListCard } from '@/components/list/ListCard';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/list/ListStates';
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
import { formatDateBR } from '@/lib/date';

export function PendingRegistrationsPage() {
  const [items, setItems] = useState<PendingRegistration[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const reload = async () => {
    setLoading(true);
    setFailed(false);
    try {
      const data = await listPending();
      setItems(data.content);
    } catch {
      setFailed(true);
      toast.error('Erro ao carregar pendentes.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    reload();
  }, []);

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
        />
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
    { header: 'Nome', cell: (it) => <span className="font-medium">{it.fullName}</span> },
    { header: 'Unidade', className: 'whitespace-nowrap', cell: (it) => it.unitCode },
    { header: 'E-mail', cell: (it) => it.email },
    { header: 'Telefone', className: 'whitespace-nowrap tabular-nums', cell: (it) => it.phone },
    {
      header: 'Nascimento',
      wideOnly: true,
      className: 'whitespace-nowrap tabular-nums',
      cell: (it) => (it.birthDate ? formatDateBR(it.birthDate) : '—'),
    },
    {
      header: 'Ações',
      headerHidden: true,
      cell: (it) => <div className="flex justify-end gap-1">{actions(it)}</div>,
    },
  ];

  return (
    <Page variant="list">
      <PageHeader title="Cadastros pendentes" accent="ink" />
      {loading && items.length === 0 && <ListSkeleton rows={3} />}
      {!loading && failed && (
        <ErrorState onRetry={() => void reload()}>
          Não foi possível carregar os cadastros pendentes.
        </ErrorState>
      )}
      {!loading && !failed && items.length === 0 && (
        <EmptyState>Nenhum cadastro pendente.</EmptyState>
      )}
      <DataList
        rows={items}
        getKey={(it) => it.userId}
        caption="Cadastros pendentes"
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
    </Page>
  );
}
