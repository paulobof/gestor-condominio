import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  backendMessage,
  chargeSyndic,
  confirmChargeByEmail,
  getSyndicContact,
  getSyndicEmail,
  previewChargeEmail,
  type EmailDraft,
  type SyndicContact,
  type SyndicEmail,
} from '../api/complaintsApi';
import { EmailPanel } from './EmailPanel';
import { DESTINATION_ID } from './SyndicDestinationCard';

interface Prepared {
  /** As reclamações deste texto: a lista da tela pode mudar enquanto o painel está aberto. */
  ids: string[];
  draft: EmailDraft;
  email: SyndicEmail;
  contact: SyndicContact | null;
}

/** Cobrar a síndica, uma ou várias: por e-mail (a gestão envia e confirma) ou WhatsApp, se houver. */
export function SyndicCharge({
  ids,
  label,
  onCharged,
  onClose,
}: {
  ids: string[];
  label: string;
  onCharged: () => void;
  /** Quem abriu foi outro botão (ação da linha): já começa preparando e avisa ao fechar. */
  onClose?: () => void;
}) {
  const [prepared, setPrepared] = useState<Prepared | null>(null);
  const [busy, setBusy] = useState(false);

  const prepare = async (target: string[]) => {
    setBusy(true);
    try {
      const [draft, email, contact] = await Promise.all([
        previewChargeEmail(target),
        getSyndicEmail(),
        // Sem saber do WhatsApp, segue só com o e-mail.
        getSyndicContact().catch(() => null),
      ]);
      setPrepared({ ids: target, draft, email, contact });
    } catch (err) {
      setPrepared(null);
      toast.error(backendMessage(err, 'Não foi possível preparar a cobrança.'));
    } finally {
      setBusy(false);
    }
  };

  const openedOutside = !!onClose;
  useEffect(() => {
    if (openedOutside) void prepare(ids);
    // Só ao abrir: o texto é das reclamações daquele momento.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const finish = async (p: Prepared, action: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    try {
      await action();
      toast.success(ok);
      setPrepared(null);
      setBusy(false);
      onCharged();
    } catch (err) {
      toast.error(backendMessage(err, 'Não foi possível registrar a cobrança.'));
      await prepare(p.ids); // o texto pode ter ficado velho
    }
  };

  if (!prepared && openedOutside && busy) return <p role="status">Preparando a cobrança…</p>;
  if (!prepared)
    return (
      <Button variant="outline" disabled={busy} onClick={() => prepare(ids)}>
        {label}
      </Button>
    );

  const p = prepared;
  return (
    <section aria-label="Cobrança à síndica" className="space-y-4">
      <EmailPanel
        draft={p.draft}
        recipients={p.email}
        missingRecipient={
          <div className="space-y-2 rounded-md border border-amber-600/60 p-3">
            <p className="text-sm">
              Falta dizer para quem enviar: cadastre o e-mail da síndica ou administração e os do
              conselho.
            </p>
            <Button asChild>
              <Link to={`/admin/reclamacoes/encaminhar#${DESTINATION_ID}`}>Cadastrar e-mails</Link>
            </Button>
          </div>
        }
        confirm={
          <div className="space-y-2 border-t pt-4">
            <p className="text-sm">
              Depois de enviar o e-mail, registre a cobrança. A data só é gravada aqui.
            </p>
            <Button
              disabled={busy}
              onClick={() =>
                finish(
                  p,
                  () => confirmChargeByEmail(p.ids, p.draft.body),
                  'Cobrança por e-mail registrada.'
                )
              }
            >
              Já enviei, registrar cobrança
            </Button>
          </div>
        }
      />
      <div className="flex flex-wrap gap-2 border-t pt-4">
        {p.contact?.available && (
          <Button
            variant="outline"
            disabled={busy}
            onClick={() =>
              finish(p, () => chargeSyndic(p.ids), 'Cobrança enviada à síndica por WhatsApp.')
            }
          >
            Cobrar por WhatsApp ({p.contact.maskedPhone})
          </Button>
        )}
        <Button
          variant="ghost"
          disabled={busy}
          onClick={() => {
            setPrepared(null);
            onClose?.();
          }}
        >
          Fechar
        </Button>
      </div>
    </section>
  );
}
