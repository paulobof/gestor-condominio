import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DetailLayout, Page } from '@/components/layout/Page';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { formatDateBR, formatInstantBR } from '@/lib/date';
import {
  backendMessage,
  syndicComplaintPhotoPath,
  syndicDetail,
  syndicDisapprove,
  syndicResolve,
  syndicRespond,
  syndicSetDueDate,
  type Complaint,
} from '../api/complaintsApi';
import { ComplaintPhotos } from '../components/ComplaintPhotos';
import { StatusBadge } from '../components/StatusBadge';

/** A síndica age sobre uma encaminhada: prazo, resposta, resolver ou reprovar. Sem autor. */
export function SyndicComplaintDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [c, setC] = useState<Complaint | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [busy, setBusy] = useState(false);
  const [dueDate, setDueDate] = useState('');
  const [response, setResponse] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [disapproving, setDisapproving] = useState(false);
  const [reason, setReason] = useState('');

  useEffect(() => {
    if (!id) return;
    syndicDetail(id)
      .then(setC)
      .catch(() => setNotFound(true));
  }, [id]);

  const run = async (fn: () => Promise<Complaint>, ok: string) => {
    setBusy(true);
    try {
      setC(await fn());
      toast.success(ok);
      return true;
    } catch (err) {
      toast.error(backendMessage(err, 'Não foi possível concluir a ação.'));
      return false;
    } finally {
      setBusy(false);
    }
  };

  if (notFound) return <Page variant="detail">Reclamação não encontrada.</Page>;
  if (!c || !id) return <Page variant="detail">Carregando…</Page>;
  const open = c.status === 'FORWARDED';

  return (
    <Page variant="detail">
      <Button asChild variant="ghost" className="-ml-2 min-h-[44px] px-2">
        <Link to="/sindica/reclamacoes">
          <ArrowLeft aria-hidden="true" /> Voltar
        </Link>
      </Button>
      <DetailLayout
        main={
          <Card>
            <CardHeader className="space-y-2">
              <span className="text-sm text-muted-foreground">#{c.code}</span>
              <CardTitle>
                {c.typeName} › {c.subtypeName} — {c.locationName}
                {c.locationDetail ? ` (${c.locationDetail})` : ''}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="whitespace-pre-wrap">{c.description}</p>
              <ComplaintPhotos
                complaintId={c.id}
                photos={c.photos}
                photoPath={syndicComplaintPhotoPath}
              />
              <p className="text-sm text-muted-foreground">
                Encaminhada em {formatInstantBR(c.forwardedAt)}
              </p>
              {c.dueDate && <p className="font-medium">Prazo: {formatDateBR(c.dueDate)}</p>}
              {c.disapprovalReason && (
                <p className="text-rose-800">Motivo da reprovação: {c.disapprovalReason}</p>
              )}
              {c.resolutionNote && <p>Resolução: {c.resolutionNote}</p>}
            </CardContent>
          </Card>
        }
        aside={
          <Card>
            <CardHeader>
              <StatusBadge status={c.status} />
            </CardHeader>
            {open && (
              <CardContent className="grid gap-4">
                <div className="space-y-2">
                  <Label htmlFor="syn-due">Prazo para resolver</Label>
                  <Input
                    id="syn-due"
                    type="date"
                    value={dueDate || c.dueDate || ''}
                    onChange={(e) => setDueDate(e.target.value)}
                  />
                  <Button
                    className="min-h-[44px]"
                    disabled={busy || !dueDate}
                    onClick={() =>
                      run(
                        () => syndicSetDueDate(id, dueDate),
                        'Prazo salvo. O morador será avisado.'
                      )
                    }
                  >
                    Aceitar com este prazo
                  </Button>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="syn-response">Resposta (visível aos moradores)</Label>
                  <textarea
                    id="syn-response"
                    rows={4}
                    maxLength={2000}
                    value={response ?? c.syndicResponse ?? ''}
                    onChange={(e) => setResponse(e.target.value)}
                    className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  />
                  <Button
                    variant="outline"
                    className="min-h-[44px]"
                    disabled={busy || response === null}
                    onClick={async () => {
                      const ok = await run(
                        () => syndicRespond(id, (response ?? '').trim()),
                        'Resposta salva.'
                      );
                      if (ok) setResponse(null);
                    }}
                  >
                    Salvar resposta
                  </Button>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="syn-note">Observação da solução (opcional)</Label>
                  <Input
                    id="syn-note"
                    maxLength={500}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                  />
                  <Button
                    className="min-h-[44px]"
                    disabled={busy}
                    onClick={() =>
                      run(() => syndicResolve(id, note.trim()), 'Marcada como resolvida.')
                    }
                  >
                    Marcar como resolvida
                  </Button>
                </div>
                {!disapproving ? (
                  <Button
                    variant="destructive"
                    className="min-h-[44px]"
                    onClick={() => setDisapproving(true)}
                  >
                    Reprovar
                  </Button>
                ) : (
                  <div className="space-y-2 rounded-md border p-3">
                    <Label htmlFor="syn-reason">Motivo da reprovação</Label>
                    <Input
                      id="syn-reason"
                      maxLength={500}
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                    />
                    <div className="flex gap-2">
                      <Button
                        variant="destructive"
                        className="min-h-[44px]"
                        disabled={busy || !reason.trim()}
                        onClick={() =>
                          run(() => syndicDisapprove(id, reason.trim()), 'Reclamação reprovada.')
                        }
                      >
                        Confirmar reprovação
                      </Button>
                      <Button
                        variant="outline"
                        className="min-h-[44px]"
                        onClick={() => setDisapproving(false)}
                      >
                        Voltar
                      </Button>
                    </div>
                  </div>
                )}
              </CardContent>
            )}
          </Card>
        }
      />
    </Page>
  );
}
