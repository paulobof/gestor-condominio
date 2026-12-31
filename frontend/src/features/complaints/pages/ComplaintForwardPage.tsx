import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Page, PageHeader } from '@/components/layout/Page';
import { scrollToSection } from '@/components/layout/PageActions';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { DataList } from '@/components/list/DataList';
import { formatInstantBR, formatInstantTimeBR } from '@/lib/date';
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
  type AdminComplaintRow,
  type BatchPreview,
  type ComplaintBatch,
  type SyndicContact,
  type SyndicEmail,
} from '../api/complaintsApi';
import { AUTHOR_COLUMN, ComplaintList } from '../components/ComplaintList';
import { EmailPanel } from '../components/EmailPanel';
import { PhotoDownloads } from '../components/PhotoDownloads';
import { DESTINATION_ID, SyndicDestinationCard } from '../components/SyndicDestinationCard';

/** Carrega TODAS as páginas de chamados READY: o lote não pode deixar nenhum de fora. */
async function loadAllReady(): Promise<AdminComplaintRow[]> {
  const all: AdminComplaintRow[] = [];
  let pageNo = 0;
  for (;;) {
    const p = await adminQueue(['READY'], pageNo);
    all.push(...p.content);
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
  // Vindo da linha de uma reclamação, só ela começa marcada.
  const onlyId = useSearchParams()[0].get('id');
  const [ready, setReady] = useState<AdminComplaintRow[]>([]);
  const [failed, setFailed] = useState(false);
  const [openBatch, setOpenBatch] = useState<string | null>(null);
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
        const ids = list.map((r) => r.complaint.id);
        setSelected(new Set(onlyId && ids.includes(onlyId) ? [onlyId] : ids));
        setFailed(false);
      })
      .catch(() => {
        setFailed(true);
        toast.error('Erro ao carregar as reclamações aceitas.');
      })
      .finally(() => setLoaded(true));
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
  }, [onlyId]);

  useEffect(load, [load]);
  // Quem veio de "Cadastrar e-mails" cai direto no formulário.
  useEffect(() => {
    if (loaded && hash === `#${DESTINATION_ID}`) scrollToSection(DESTINATION_ID);
  }, [loaded, hash]);
  useEffect(() => {
    if (preview) messageRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  }, [preview]);

  const select = (next: Set<string>) => {
    setSelected(next);
    reset(); // seleção mudou: texto antigo não vale mais
  };
  const toggle = (id: string) => {
    const next = new Set(selected);
    if (!next.delete(id)) next.add(id);
    select(next);
  };

  const chosen = ready.map((r) => r.complaint).filter((c) => selected.has(c.id));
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
    <Page variant="table">
      <Button asChild variant="ghost" className="-ml-2 min-h-[44px] px-2">
        <Link to="/admin/reclamacoes">
          <ArrowLeft aria-hidden="true" /> Voltar
        </Link>
      </Button>
      <PageHeader
        title="Encaminhar à síndica"
        description="O app monta o e-mail e você envia da sua conta, com cópia ao conselho. Depois, marque aqui o que foi enviado."
      />

      <section aria-labelledby="aceitas-titulo" className="space-y-3">
        <h2 id="aceitas-titulo" className="text-lg font-semibold">
          Aceitas, aguardando envio à síndica ({ready.length})
        </h2>
        <ComplaintList
          rows={ready}
          loading={!loaded}
          error={failed && 'Não foi possível carregar as reclamações aceitas.'}
          onRetry={load}
          empty={
            <>
              Nenhuma reclamação aceita aguardando envio. Aceite as pendentes na{' '}
              <Link to="/admin/reclamacoes" className="underline underline-offset-4">
                gestão de reclamações
              </Link>{' '}
              para encaminhá-las por aqui.
            </>
          }
          caption="Reclamações aceitas, aguardando envio à síndica"
          complaintOf={(r) => r.complaint}
          basePath="/admin/reclamacoes"
          show={['type', 'location', 'summary', 'sent', 'accepted', 'photo']}
          author={ready.some((r) => r.authorName || r.unitCode) ? AUTHOR_COLUMN : undefined}
          selection={{ selected, onChange: select }}
          cardsClassName="gap-1 md:grid-cols-1"
          card={({ complaint: c }) => (
            <li>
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
          )}
        />
        {ready.length > 0 && (
          <div className="flex flex-wrap items-center gap-3">
            <Button disabled={busy || ids.length === 0} onClick={generate}>
              Preparar e-mail
            </Button>
            <p className="text-sm text-muted-foreground">
              {ids.length} de {ready.length} selecionada(s)
            </p>
          </div>
        )}
      </section>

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

      <section aria-labelledby="lotes-titulo" className="space-y-3">
        <h2 id="lotes-titulo" className="text-lg font-semibold">
          Lotes enviados
        </h2>
        <DataList
          rows={batches}
          getKey={(b) => b.id}
          caption="Lotes enviados à síndica"
          empty="Nenhum lote ainda."
          noun={['lote', 'lotes']}
          columns={[
            {
              header: 'Enviado em',
              className: 'w-44 tabular-nums',
              sort: (b) => b.sentAt,
              cell: (b) => formatInstantTimeBR(b.sentAt),
            },
            {
              header: 'Reclamações',
              className: 'w-32 tabular-nums',
              sort: (b) => b.complaintCount,
              cell: (b) => b.complaintCount,
            },
            {
              header: 'Canal',
              className: 'w-40',
              sort: (b) => b.channel,
              cell: (b) => (b.channel ? CHANNEL_LABEL[b.channel] : '—'),
            },
            { header: 'Enviado por', sort: (b) => b.sentByName, cell: (b) => b.sentByName ?? '—' },
            {
              header: 'Ações',
              className: 'w-32',
              actions: true,
              cell: (b) => (
                <Button
                  variant="outline"
                  aria-expanded={openBatch === b.id}
                  onClick={() => setOpenBatch(openBatch === b.id ? null : b.id)}
                >
                  {openBatch === b.id ? 'Fechar texto' : 'Ver texto'}
                </Button>
              ),
            },
          ]}
          onOpen={(b) => setOpenBatch(openBatch === b.id ? null : b.id)}
          below={(b) =>
            openBatch === b.id && (
              <pre className="whitespace-pre-wrap font-sans text-sm">{b.renderedText}</pre>
            )
          }
          cardsClassName="gap-2 md:grid-cols-1"
          card={(b) => (
            <li>
              <details className="rounded-md border p-2">
                <summary className="min-h-[44px] cursor-pointer py-2">
                  {formatInstantBR(b.sentAt)} — {b.complaintCount} reclamação(ões)
                  {b.channel ? ` ${CHANNEL_LABEL[b.channel]}` : ''} — {b.sentByName ?? '—'}
                </summary>
                <pre className="whitespace-pre-wrap text-sm">{b.renderedText}</pre>
              </details>
            </li>
          )}
        />
      </section>
    </Page>
  );
}
