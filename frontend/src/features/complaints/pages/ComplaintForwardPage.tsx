import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { ArrowLeft, Copy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Page, PageHeader } from '@/components/layout/Page';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { formatInstantBR } from '@/lib/date';
import {
  adminQueue,
  backendMessage,
  createBatch,
  getSyndicContact,
  listBatches,
  previewBatch,
  sendBatchToSyndic,
  setSyndicPhone,
  type Complaint,
  type ComplaintBatch,
  type SyndicContact,
} from '../api/complaintsApi';

const NO_CONTACT =
  'Não há para onde enviar: cadastre a síndica no app com telefone ou informe o WhatsApp da síndica abaixo.';

function contactLabel(c: SyndicContact): string {
  if (c.source === 'USER') return `Envio para a síndica no app (${c.maskedPhone ?? '—'}).`;
  if (c.source === 'SETTING') return `Envio para o WhatsApp da síndica (${c.maskedPhone ?? '—'}).`;
  return NO_CONTACT;
}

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

export function ComplaintForwardPage() {
  const [ready, setReady] = useState<Complaint[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [text, setText] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [total, setTotal] = useState(0);
  const [batches, setBatches] = useState<ComplaintBatch[]>([]);
  const [contact, setContact] = useState<SyndicContact | null>(null);
  const [phone, setPhone] = useState('');
  const [sending, setSending] = useState(false);

  const load = useCallback(() => {
    loadAllReady()
      .then((list) => {
        setReady(list);
        setTotal(list.length);
        setSelected(new Set(list.map((c) => c.id)));
      })
      .catch(() => toast.error('Erro ao carregar as reclamações aceitas.'));
    listBatches()
      .then(setBatches)
      .catch(() => {});
    getSyndicContact()
      .then((c) => {
        setContact(c);
        setPhone(c.configuredPhone ?? '');
      })
      .catch(() => {});
    setText('');
    setConfirming(false);
    setSending(false);
  }, []);

  useEffect(load, [load]);

  const toggle = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    setText(''); // seleção mudou: texto antigo não vale mais
    setConfirming(false);
  };

  const ids = ready.filter((c) => selected.has(c.id)).map((c) => c.id);

  const generate = async () => {
    setBusy(true);
    try {
      setText((await previewBatch(ids)).text);
    } catch (err) {
      toast.error(backendMessage(err, 'Erro ao gerar o texto.'));
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success('Texto copiado.');
    } catch {
      toast.error('Não foi possível copiar. Selecione o texto e copie manualmente.');
    }
  };

  const confirm = async () => {
    setBusy(true);
    try {
      const batch = await createBatch(ids, text);
      toast.success(`${batch.complaintCount} reclamação(ões) encaminhada(s).`);
    } catch (err) {
      toast.error(backendMessage(err, 'Erro ao confirmar o envio.'));
    } finally {
      setBusy(false);
      load();
    }
  };

  const send = async () => {
    setBusy(true);
    try {
      const batch = await sendBatchToSyndic(ids, text);
      toast.success(`${batch.complaintCount} reclamação(ões) enviada(s) à síndica por WhatsApp.`);
    } catch (err) {
      toast.error(backendMessage(err, 'Erro ao enviar para a síndica.'));
    } finally {
      setBusy(false);
      load();
    }
  };

  const savePhone = async () => {
    setBusy(true);
    try {
      const c = await setSyndicPhone(phone.trim());
      setContact(c);
      toast.success(phone.trim() ? 'WhatsApp da síndica salvo.' : 'WhatsApp da síndica removido.');
    } catch (err) {
      toast.error(backendMessage(err, 'Erro ao salvar o número.'));
    } finally {
      setBusy(false);
    }
  };

  const canSend = !!contact?.available;

  return (
    <Page variant="list">
      <Button asChild variant="ghost" className="-ml-2 min-h-[44px] px-2">
        <Link to="/admin/reclamacoes">
          <ArrowLeft aria-hidden="true" /> Voltar
        </Link>
      </Button>
      <PageHeader title="Encaminhar à síndica" />

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Aceitas, aguardando envio à síndica ({total})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {ready.length === 0 && (
            <p className="text-muted-foreground">Nenhuma reclamação aceita aguardando envio.</p>
          )}
          <ul className="space-y-1">
            {ready.map((c) => (
              <li key={c.id}>
                <label className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-md px-2 hover:bg-muted/50">
                  <input
                    type="checkbox"
                    className="h-5 w-5"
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
          <Button className="min-h-[44px]" disabled={busy || ids.length === 0} onClick={generate}>
            Gerar texto
          </Button>
        </CardContent>
      </Card>

      {text && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Texto para a síndica</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <textarea
              readOnly
              aria-label="Texto do lote"
              value={text}
              rows={Math.min(20, text.split('\n').length + 1)}
              className="w-full rounded-md border bg-muted/30 p-3 font-mono text-sm"
            />
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" className="min-h-[44px]" onClick={copy}>
                <Copy aria-hidden="true" /> Copiar
              </Button>
              {!confirming && !sending && (
                <>
                  <Button
                    className="min-h-[44px]"
                    disabled={!canSend}
                    aria-describedby="send-help"
                    onClick={() => setSending(true)}
                  >
                    Enviar para a síndica
                  </Button>
                  <Button
                    variant="outline"
                    className="min-h-[44px]"
                    onClick={() => setConfirming(true)}
                  >
                    Já enviei por fora: confirmar
                  </Button>
                </>
              )}
            </div>
            <p id="send-help" className="text-sm text-muted-foreground">
              {contact ? contactLabel(contact) : ''}
            </p>
            {sending && (
              <div
                role="alertdialog"
                aria-label="Confirmar envio por WhatsApp"
                className="space-y-2 rounded-md border p-3"
              >
                <p>
                  Enviar este texto à síndica por WhatsApp? As {ids.length} reclamação(ões) passam a
                  aparecer no mural como encaminhadas.
                </p>
                <div className="flex gap-2">
                  <Button className="min-h-[44px]" disabled={busy} onClick={send}>
                    Sim, enviar por WhatsApp
                  </Button>
                  <Button
                    variant="outline"
                    className="min-h-[44px]"
                    onClick={() => setSending(false)}
                  >
                    Voltar
                  </Button>
                </div>
              </div>
            )}
            {confirming && (
              <div
                role="alertdialog"
                aria-label="Confirmar envio"
                className="space-y-2 rounded-md border p-3"
              >
                <p>
                  Você já enviou este texto à síndica? As {ids.length} reclamação(ões) passam a
                  aparecer no mural como encaminhadas.
                </p>
                <div className="flex gap-2">
                  <Button className="min-h-[44px]" disabled={busy} onClick={confirm}>
                    Sim, marcar como encaminhadas
                  </Button>
                  <Button
                    variant="outline"
                    className="min-h-[44px]"
                    onClick={() => setConfirming(false)}
                  >
                    Voltar
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Destino na síndica</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm">{contact ? contactLabel(contact) : 'Carregando…'}</p>
          <p className="text-sm text-muted-foreground">
            Se a síndica tiver acesso ao app com telefone, as mensagens vão para ela. Sem isso,
            usamos o número abaixo.
          </p>
          <div className="space-y-1">
            <Label htmlFor="syndic-phone">WhatsApp da síndica</Label>
            <Input
              id="syndic-phone"
              inputMode="tel"
              maxLength={30}
              placeholder="11 98888-7777"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </div>
          <Button variant="outline" className="min-h-[44px]" disabled={busy} onClick={savePhone}>
            Salvar número
          </Button>
        </CardContent>
      </Card>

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
                    {formatInstantBR(b.sentAt)} — {b.complaintCount} reclamação(ões) —{' '}
                    {b.sentByName ?? '—'}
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
