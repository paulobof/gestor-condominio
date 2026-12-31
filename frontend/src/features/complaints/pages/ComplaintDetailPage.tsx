import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { DetailLayout, Page } from '@/components/layout/Page';
import { MobileActionBar } from '@/components/layout/PageActions';
import { ListSkeleton } from '@/components/list/ListStates';
import { Card, CardContent } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useIsDesktop } from '@/lib/useIsDesktop';
import {
  backendMessage,
  CANCELLABLE,
  REOPENABLE,
  cancelComplaint,
  getComplaint,
  reopenComplaint,
  type Complaint,
} from '../api/complaintsApi';
import { RatingForm } from '../components/RatingForm';
import { BackLink, ComplaintHeading, TimelineCard } from '../components/ComplaintDetailParts';
import { SyndicResponse } from '../components/SyndicResponse';
import { ComplaintPhotos } from '../components/ComplaintPhotos';

export function ComplaintDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const desktop = useIsDesktop();
  const [c, setC] = useState<Complaint | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [reopening, setReopening] = useState(false);
  const [reopenReason, setReopenReason] = useState('');

  useEffect(() => {
    if (!id) return;
    getComplaint(id)
      .then(setC)
      .catch(() => setNotFound(true));
  }, [id]);

  const cancel = async () => {
    if (!id) return;
    setBusy(true);
    try {
      await cancelComplaint(id);
      toast.success('Reclamação cancelada.');
      navigate('/reclamacoes', { replace: true });
    } catch (err) {
      toast.error(backendMessage(err, 'Erro ao cancelar.'));
    } finally {
      setBusy(false);
    }
  };

  const reopen = async () => {
    if (!id) return;
    setBusy(true);
    try {
      setC(await reopenComplaint(id, reopenReason.trim()));
      setReopening(false);
      setReopenReason('');
      toast.success('Reclamação reaberta. A gestão vai analisar de novo.');
    } catch (err) {
      toast.error(backendMessage(err, 'Erro ao reabrir.'));
    } finally {
      setBusy(false);
    }
  };

  if (notFound)
    return (
      <Page variant="detail">
        <BackLink to="/reclamacoes" />
        <p>Reclamação não encontrada.</p>
      </Page>
    );
  if (!c)
    return (
      <Page variant="detail">
        <ListSkeleton rows={2} />
      </Page>
    );

  // Só o autor age; vizinhos da unidade e o mural só leem.
  const canCancel = !!c.mine && CANCELLABLE.includes(c.status);
  const canReopen = !!c.mine && REOPENABLE.includes(c.status);

  const actions = (canCancel || canReopen) && (
    <>
      {canCancel && !confirming && (
        <div className="flex gap-2 lg:flex-col">
          {c.editable && (
            <Button asChild variant="outline" className="flex-1 lg:flex-none">
              <Link to={`/reclamacoes/${c.id}/editar`}>Editar</Link>
            </Button>
          )}
          <Button
            variant="outline"
            className="flex-1 border-destructive/60 text-destructive lg:flex-none"
            onClick={() => setConfirming(true)}
          >
            Cancelar reclamação
          </Button>
        </div>
      )}
      {confirming && (
        <div role="alertdialog" aria-label="Confirmar cancelamento" className="space-y-2">
          <p>Cancelar esta reclamação? Essa ação não pode ser desfeita.</p>
          <div className="flex gap-2">
            <Button variant="destructive" disabled={busy} onClick={cancel}>
              Sim, cancelar
            </Button>
            <Button variant="outline" onClick={() => setConfirming(false)}>
              Voltar
            </Button>
          </div>
        </div>
      )}
      {canReopen && !reopening && (
        <Button variant="outline" className="w-full" onClick={() => setReopening(true)}>
          Reabrir reclamação
        </Button>
      )}
      {reopening && (
        <div className="space-y-2">
          <Label htmlFor="reopen-reason">Motivo da reabertura</Label>
          <Textarea
            id="reopen-reason"
            maxLength={500}
            rows={3}
            value={reopenReason}
            onChange={(e) => setReopenReason(e.target.value)}
          />
          <div className="flex gap-2">
            <Button disabled={busy || !reopenReason.trim()} onClick={reopen}>
              Reabrir
            </Button>
            <Button variant="outline" onClick={() => setReopening(false)}>
              Voltar
            </Button>
          </div>
        </div>
      )}
    </>
  );

  return (
    <Page variant="detail">
      <BackLink to="/reclamacoes" />
      <DetailLayout
        main={
          <Card>
            <ComplaintHeading c={c} />
            <CardContent className="space-y-4 p-4 pt-0 sm:p-6 sm:pt-0">
              <p className="whitespace-pre-wrap">{c.description}</p>
              <ComplaintPhotos complaintId={c.id} photos={c.photos} />
              <SyndicResponse c={c} />
              {c.rejectionReason && (
                <p className="text-red-800 dark:text-red-300">Motivo: {c.rejectionReason}</p>
              )}
              {c.disapprovalReason && (
                <p className="text-rose-800 dark:text-rose-300">
                  Motivo da reprovação: {c.disapprovalReason}
                </p>
              )}
              {c.resolutionNote && <p>Resolução: {c.resolutionNote}</p>}
              {c.reopenReason && c.status === 'OPEN' && (
                <p className="text-sm text-muted-foreground">Reaberta: {c.reopenReason}</p>
              )}
              {c.mine && c.status === 'RESOLVED' && <RatingForm c={c} onSaved={setC} />}
            </CardContent>
          </Card>
        }
        aside={
          <>
            <TimelineCard c={c} />
            {desktop && actions && (
              <Card>
                <CardContent className="space-y-3 pt-6">{actions}</CardContent>
              </Card>
            )}
          </>
        }
      />
      {!desktop && actions && <MobileActionBar>{actions}</MobileActionBar>}
    </Page>
  );
}
