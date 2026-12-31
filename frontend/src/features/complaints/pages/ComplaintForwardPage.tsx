import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { toast } from 'sonner';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Page, PageHeader } from '@/components/layout/Page';
import { scrollToSection } from '@/components/layout/PageActions';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { formatInstantBR } from '@/lib/date';
import {
  CHANNEL_LABEL,
  adminQueue,
  backendMessage,
  confirmBatchByEmail,
  createBatch,
  getSyndicContact,
  getSyndicEmail,
  listBatches,
  previewBatch,
  sendBatchToSyndic,
  type BatchPreview,
  type Complaint,
  type ComplaintBatch,
  type SyndicContact,
  type SyndicEmail,
} from '../api/complaintsApi';
import { EmailPanel } from '../components/EmailPanel';
import { PhotoDownloads } from '../components/PhotoDownloads';
import { DESTINATION_ID, SyndicDestinationCard } from '../components/SyndicDestinationCard';

/** Carrega TODAS as páginas de chamados READY: o lote não pode deixar nenhum de fora. */
async function loadAllReady(): Promise<Complaint[]> {
  const all: Complaint[] = [];
  let pageNo = 0;
  for (;;) {
    const p = await adminQueue(['READY'], pageNo);
    all.push(...p.content.map((r) => r.complaint));
    if (p.number + 1 >= p.totalPages) return all;
    pageNo = p.number + 1;
  }
}

/** Como as reclamações foram (ou vão) à síndica, com o que perguntar antes de gravar. */
const CHANNELS = {
  EMAIL: {
    question: 'O e-mail já saiu da sua conta com',
    confirm: 'Sim, já enviei',
    action: confirmBatchByEmail,
  },
  WHATSAPP: {
    question: 'Enviar agora à síndica, por WhatsApp,',
    confirm: 'Sim, enviar por WhatsApp',
    action: sendBatchToSyndic,
  },
  OTHER: {
    question: 'Você já entregou à síndica, por outro meio,',
    confirm: 'Sim, marcar como encaminhadas',
    action: createBatch,
  },
} as const;
type Channel = keyof typeof CHANNELS;

export function ComplaintForwardPage() {
  const { hash } = useLocation();
  const [ready, setReady] = useState<Complaint[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [preview, setPreview] = useState<BatchPreview | null>(null);
  const [confirming, setConfirming] = useState<Channel | null>(null);
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [batches, setBatches] = useState<ComplaintBatch[]>([]);
  const [contact, setContact] = useState<SyndicContact | null>(null);
  const [email, setEmail] = useState<SyndicEmail | null>(null);
  const messageRef = useRef<HTMLDivElement>(null);

  const reset = () => {
    setPreview(null);
    setConfirming(null);
  };

  const load = useCallback(() => {
    loadAllReady()
      .then((list) => {
        setReady(list);
        setSelected(new Set(list.map((c) => c.id)));
        setLoaded(true);
      })
      .catch(() => toast.error('Erro ao carregar as reclamações aceitas.'));
    listBatches()
      .then(setBatches)
      .catch(() => {});
    getSyndicEmail()
      .then(setEmail)
      .catch(() => toast.error('Erro ao carregar os destinatários do e-mail.'));
    getSyndicContact()
      .then(setContact)
      .catch(() => {});
    reset();
  }, []);

  useEffect(load, [load]);
  // Quem veio de "Cadastrar e-mails" cai direto no formulário.
  useEffect(() => {
    if (loaded && hash === `#${DESTINATION_ID}`) scrollToSection(DESTINATION_ID);
  }, [loaded, hash]);
  useEffect(() => {
    if (preview) messageRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  }, [preview]);

  const toggle = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    reset(); // seleção mudou: texto antigo não vale mais
  };

  const chosen = ready.filter((c) => selected.has(c.id));
  const ids = chosen.map((c) => c.id);
  const codes = chosen.map((c) => `#${c.code}`).join(', ');

  const generate = async () => {
    setBusy(true);
    try {
      setPreview(await previewBatch(ids));
    } catch (err) {
      toast.error(backendMessage(err, 'Erro ao gerar o texto.'));
    } finally {
      setBusy(false);
    }
  };

  const forward = async (channel: Channel, text: string) => {
    setBusy(true);
    try {
      const batch = await CHANNELS[channel].action(ids, text);
      toast.success(
        `${batch.complaintCount} reclamação(ões) encaminhada(s) ${CHANNEL_LABEL[channel]}.`
      );
    } catch (err) {
      toast.error(backendMessage(err, 'Não foi possível marcar como encaminhadas.'));
    } finally {
      setBusy(false);
      load();
    }
  };

  const confirmBox = (channel: Channel) =>
    preview && (
      <div
        role="alertdialog"
        aria-label="Confirmar encaminhamento"
        className="space-y-3 rounded-md border p-3"
      >
        <p className="text-sm">
          {CHANNELS[channel].question} {ids.length === 1 ? 'a reclamação' : 'as reclamações'}{' '}
          <strong>{codes}</strong>? {ids.length === 1 ? 'Ela passa' : 'Elas passam'} a Encaminhada e
          isso não pode ser desfeito.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button disabled={busy} onClick={() => forward(channel, preview.text)}>
            {CHANNELS[channel].confirm}
          </Button>
          <Button variant="outline" onClick={() => setConfirming(null)}>
            Voltar
          </Button>
        </div>
      </div>
    );

  return (
    <Page variant="list">
      <Button asChild variant="ghost" className="-ml-2 min-h-[44px] px-2">
        <Link to="/admin/reclamacoes">
          <ArrowLeft aria-hidden="true" /> Voltar
        </Link>
      </Button>
      <PageHeader
        title="Encaminhar à síndica"
        description="O app monta o e-mail e você envia da sua conta, com cópia ao conselho. Depois, marque aqui o que foi enviado."
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">
            Aceitas, aguardando envio à síndica ({ready.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {loaded && ready.length === 0 && (
            <p className="text-muted-foreground">
              Nenhuma reclamação aceita aguardando envio. Aceite as pendentes na{' '}
              <Link to="/admin/reclamacoes" className="underline underline-offset-4">
                gestão de reclamações
              </Link>{' '}
              para encaminhá-las por aqui.
            </p>
          )}
          <ul className="space-y-1">
            {ready.map((c) => (
              <li key={c.id}>
                <label className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-md px-2 hover:bg-muted/50">
                  <input
                    type="checkbox"
                    className="h-5 w-5 shrink-0"
                    checked={selected.has(c.id)}
                    onChange={() => toggle(c.id)}
                  />
                  <span>
                    #{c.code} {c.typeName} › {c.subtypeName} — {c.locationName}
                  </span>
                </label>
              </li>
            ))}
          </ul>
          {ready.length > 0 && (
            <Button disabled={busy || ids.length === 0} onClick={generate}>
              Preparar e-mail
            </Button>
          )}
        </CardContent>
      </Card>

      {preview && (
        <Card ref={messageRef} className="scroll-mt-4">
          <CardHeader>
            <CardTitle className="text-lg">E-mail para a síndica</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <EmailPanel
              draft={preview.email}
              recipients={email}
              missingRecipient={
                <div className="space-y-2 rounded-md border border-amber-600/60 p-3">
                  <p className="text-sm">
                    Falta dizer para quem enviar: cadastre o e-mail da síndica ou administração e os
                    do conselho.
                  </p>
                  <Button onClick={() => scrollToSection(DESTINATION_ID)}>Cadastrar e-mails</Button>
                </div>
              }
              attachments={<PhotoDownloads complaints={chosen} />}
              confirm={
                <div className="space-y-2 border-t pt-4">
                  <p className="text-sm">
                    Depois de enviar o e-mail, marque aqui. Só então as reclamações passam a
                    Encaminhada.
                  </p>
                  {confirming === 'EMAIL' ? (
                    confirmBox('EMAIL')
                  ) : (
                    <Button disabled={busy} onClick={() => setConfirming('EMAIL')}>
                      Já enviei, marcar como encaminhadas
                    </Button>
                  )}
                </div>
              }
            />
            <div className="space-y-2 border-t pt-4">
              <h3 className="text-sm font-medium">Sem e-mail</h3>
              {confirming === 'WHATSAPP' || confirming === 'OTHER' ? (
                confirmBox(confirming)
              ) : (
                <div className="flex flex-wrap gap-2">
                  {contact?.available && (
                    <Button
                      variant="outline"
                      disabled={busy}
                      onClick={() => setConfirming('WHATSAPP')}
                    >
                      Enviar por WhatsApp ({contact.maskedPhone})
                    </Button>
                  )}
                  <Button variant="outline" disabled={busy} onClick={() => setConfirming('OTHER')}>
                    Já entreguei por outro meio
                  </Button>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      <SyndicDestinationCard
        email={email}
        contact={contact}
        onEmail={setEmail}
        onContact={setContact}
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Lotes enviados</CardTitle>
        </CardHeader>
        <CardContent>
          {batches.length === 0 && <p className="text-muted-foreground">Nenhum lote ainda.</p>}
          <ul className="space-y-2">
            {batches.map((b) => (
              <li key={b.id}>
                <details className="rounded-md border p-2">
                  <summary className="min-h-[44px] cursor-pointer py-2">
                    {formatInstantBR(b.sentAt)} — {b.complaintCount} reclamação(ões)
                    {b.channel ? ` ${CHANNEL_LABEL[b.channel]}` : ''} — {b.sentByName ?? '—'}
                  </summary>
                  <pre className="whitespace-pre-wrap text-sm">{b.renderedText}</pre>
                </details>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </Page>
  );
}
