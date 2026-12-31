import { useMemo, type ReactNode } from 'react';
import { toast } from 'sonner';
import { Copy, ExternalLink, Mail } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { copyText } from '@/lib/clipboard';
import type { EmailDraft, SyndicEmail } from '../api/complaintsApi';
import { gmailLink, mailtoLink } from '../emailLinks';

async function copy(text: string, ok: string) {
  if (await copyText(text)) toast.success(ok);
  else toast.error('Não foi possível copiar. Selecione o texto e copie manualmente.');
}

function Field({ label, value, copyLabel }: { label: string; value: string; copyLabel: string }) {
  return (
    <div className="flex items-center gap-2 border-b py-1 last:border-b-0">
      <div className="min-w-0 flex-1">
        <dt className="text-xs text-muted-foreground">{label}</dt>
        <dd className="text-sm [overflow-wrap:anywhere]">{value}</dd>
      </div>
      <Button
        variant="ghost"
        size="icon"
        aria-label={copyLabel}
        onClick={() => copy(value, `${label}: copiado.`)}
      >
        <Copy aria-hidden="true" />
      </Button>
    </div>
  );
}

/**
 * E-mail pronto para a gestão enviar da conta dela. O sistema não envia e-mail e abrir não prova
 * envio: por isso a confirmação (`confirm`) é um passo à parte.
 */
export function EmailPanel({
  draft,
  recipients,
  missingRecipient,
  attachments,
  confirm,
}: {
  draft: EmailDraft;
  /** Nulo enquanto carrega. */
  recipients: SyndicEmail | null;
  /** O que mostrar quando ainda não há destinatário: como cadastrar. */
  missingRecipient: ReactNode;
  attachments?: ReactNode;
  confirm: ReactNode;
}) {
  const to = recipients?.to ?? null;
  const links = useMemo(
    () =>
      to && recipients
        ? {
            mailto: mailtoLink(to, recipients.cc, draft),
            gmail: gmailLink(to, recipients.cc, draft),
          }
        : null,
    [to, recipients, draft]
  );
  // O texto que não cabe no link vai para a área de transferência no mesmo clique.
  const onOpen = (hasBody: boolean) => {
    if (!hasBody) void copy(draft.body, 'Texto copiado: cole no corpo do e-mail.');
  };

  return (
    <div className="space-y-4">
      {recipients && !to && missingRecipient}
      <div>
        <dl className="rounded-md border px-3">
          {to && recipients && (
            <>
              <Field label="Para" value={to} copyLabel="Copiar destinatário" />
              {recipients.cc.length > 0 ? (
                <Field
                  label="Cópia"
                  value={recipients.cc.join(', ')}
                  copyLabel="Copiar e-mails em cópia"
                />
              ) : (
                <div className="border-b py-3 text-sm text-muted-foreground">
                  Sem cópia: nenhum e-mail do conselho cadastrado.
                </div>
              )}
            </>
          )}
          <Field label="Assunto" value={draft.subject} copyLabel="Copiar assunto" />
        </dl>
        <textarea
          readOnly
          aria-label="Texto do e-mail"
          value={draft.body}
          rows={Math.min(18, draft.body.split('\n').length + 1)}
          className="mt-3 w-full rounded-md border bg-muted/30 p-3 text-sm"
        />
        <p className="text-sm text-muted-foreground">
          O texto não leva nome, unidade nem telefone de quem reclamou. Confira se a descrição não
          identifica a pessoa.
        </p>
      </div>

      <div className="space-y-2">
        <div className="flex flex-wrap gap-2">
          {links && (
            <>
              <Button asChild>
                <a href={links.mailto.href} onClick={() => onOpen(links.mailto.hasBody)}>
                  <Mail aria-hidden="true" /> Abrir no e-mail
                </a>
              </Button>
              <Button asChild variant="outline">
                <a
                  href={links.gmail.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => onOpen(links.gmail.hasBody)}
                >
                  <ExternalLink aria-hidden="true" /> Abrir no Gmail
                </a>
              </Button>
            </>
          )}
          <Button variant="outline" onClick={() => copy(draft.body, 'Texto copiado.')}>
            <Copy aria-hidden="true" /> Copiar texto
          </Button>
        </div>
        {links && !links.mailto.hasBody && (
          <p role="note" className="rounded-md border border-amber-600/60 p-3 text-sm">
            <strong>Texto longo.</strong>{' '}
            {links.gmail.hasBody
              ? 'No Gmail ele vai completo. Em “Abrir no e-mail” vão só os destinatários e o assunto: o texto é copiado e você cola no corpo do e-mail.'
              : 'O e-mail abre só com os destinatários e o assunto: o texto é copiado e você cola no corpo do e-mail.'}
          </p>
        )}
        {links && (
          <p className="text-sm text-muted-foreground">
            Abrir não envia: quem envia é você, da sua conta. Se nada abrir, use o Gmail ou copie o
            texto.
          </p>
        )}
      </div>

      {attachments}
      {to && confirm}
    </div>
  );
}
