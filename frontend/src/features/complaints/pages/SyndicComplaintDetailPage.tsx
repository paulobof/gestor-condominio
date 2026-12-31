import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { DetailLayout, Page } from '@/components/layout/Page';
import { MobileActionBar, scrollToSection } from '@/components/layout/PageActions';
import { ListSkeleton } from '@/components/list/ListStates';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useIsDesktop } from '@/lib/useIsDesktop';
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
import { BackLink, ComplaintHeading, TimelineCard } from '../components/ComplaintDetailParts';
import { SyndicResponse } from '../components/SyndicResponse';

/** A síndica age sobre uma encaminhada: prazo, resposta, resolver ou reprovar. Sem autor. */
export function SyndicComplaintDetailPage() {
  const { id } = useParams<{ id: string }>();
  const desktop = useIsDesktop();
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

  if (notFound)
    return (
      <Page variant="detail">
        <BackLink to="/sindica/reclamacoes" />
        <p>Reclamação não encontrada.</p>
      </Page>
    );
  if (!c || !id)
    return (
      <Page variant="detail">
        <ListSkeleton rows={2} />
      </Page>
    );
  const open = c.status === 'FORWARDED';

  return (
    <Page variant="detail">
      <BackLink to="/sindica/reclamacoes" />
      <DetailLayout
        main={
          <Card>
            <ComplaintHeading c={c} />
            <CardContent className="space-y-4 p-4 pt-0 sm:p-6 sm:pt-0">
              <p className="whitespace-pre-wrap">{c.description}</p>
              <ComplaintPhotos
                complaintId={c.id}
                photos={c.photos}
                photoPath={syndicComplaintPhotoPath}
              />
              {!open && <SyndicResponse c={c} />}
              {c.disapprovalReason && (
                <p className="text-rose-800 dark:text-rose-300">
                  Motivo da reprovação: {c.disapprovalReason}
                </p>
              )}
              {c.resolutionNote && <p>Resolução: {c.resolutionNote}</p>}
            </CardContent>
          </Card>
        }
        aside={
          <>
            <TimelineCard c={c} />
            {open && (
              <Card id="acoes" tabIndex={-1} className="scroll-mt-4 outline-none">
                <CardHeader>
                  <h2 className="text-lg font-semibold leading-none">Sua decisão</h2>
                </CardHeader>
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
                    <Textarea
                      id="syn-response"
                      rows={4}
                      maxLength={2000}
                      value={response ?? c.syndicResponse ?? ''}
                      onChange={(e) => setResponse(e.target.value)}
                    />
                    <Button
                      variant="outline"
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
                      disabled={busy}
                      onClick={() =>
                        run(() => syndicResolve(id, note.trim()), 'Marcada como resolvida.')
                      }
                    >
                      Marcar como resolvida
                    </Button>
                  </div>
                  {!disapproving ? (
                    <Button variant="destructive" onClick={() => setDisapproving(true)}>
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
                          disabled={busy || !reason.trim()}
                          onClick={() =>
                            run(() => syndicDisapprove(id, reason.trim()), 'Reclamação reprovada.')
                          }
                        >
                          Confirmar reprovação
                        </Button>
                        <Button variant="outline" onClick={() => setDisapproving(false)}>
                          Voltar
                        </Button>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            )}
          </>
        }
      />
      {!desktop && open && (
        <MobileActionBar>
          <Button className="w-full" onClick={() => scrollToSection('acoes')}>
            Definir prazo, responder ou concluir
          </Button>
        </MobileActionBar>
      )}
    </Page>
  );
}
