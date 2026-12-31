import { useEffect, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  backendMessage,
  setSyndicEmail,
  setSyndicPhone,
  type SyndicContact,
  type SyndicEmail,
} from '../api/complaintsApi';
import { splitEmails } from '../emailLinks';

export const DESTINATION_ID = 'destino';

/** Para quem vão as reclamações: e-mail (principal) e, se quiserem, WhatsApp. */
export function SyndicDestinationCard({
  email,
  contact,
  onEmail,
  onContact,
}: {
  email: SyndicEmail | null;
  contact: SyndicContact | null;
  onEmail: (e: SyndicEmail) => void;
  onContact: (c: SyndicContact) => void;
}) {
  const [to, setTo] = useState('');
  const [cc, setCc] = useState('');
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setTo(email?.to ?? '');
    setCc(email?.cc.join('\n') ?? '');
  }, [email]);
  useEffect(() => setPhone(contact?.configuredPhone ?? ''), [contact]);

  const save = async (action: () => Promise<void>, fallback: string) => {
    setBusy(true);
    try {
      await action();
    } catch (err) {
      toast.error(backendMessage(err, fallback));
    } finally {
      setBusy(false);
    }
  };

  const saveEmail = (e: FormEvent) => {
    e.preventDefault();
    void save(async () => {
      const saved = await setSyndicEmail(to.trim(), splitEmails(cc));
      onEmail(saved);
      toast.success(saved.to ? 'Destinatários salvos.' : 'Destinatários removidos.');
    }, 'Erro ao salvar os e-mails.');
  };

  const savePhone = (e: FormEvent) => {
    e.preventDefault();
    void save(async () => {
      onContact(await setSyndicPhone(phone.trim()));
      toast.success(phone.trim() ? 'WhatsApp da síndica salvo.' : 'WhatsApp da síndica removido.');
    }, 'Erro ao salvar o número.');
  };

  return (
    <Card id={DESTINATION_ID} tabIndex={-1} className="scroll-mt-4 outline-none">
      <CardHeader>
        <CardTitle className="text-lg">Para quem enviar</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <form noValidate className="space-y-3" onSubmit={saveEmail}>
          <div className="space-y-1">
            <Label htmlFor="syndic-email">E-mail da síndica ou administração</Label>
            <Input
              id="syndic-email"
              type="email"
              autoComplete="off"
              maxLength={254}
              placeholder="nome@exemplo.com.br"
              value={to}
              disabled={!email}
              onChange={(e) => setTo(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="council-emails">E-mails do conselho, em cópia (até 10)</Label>
            <Textarea
              id="council-emails"
              rows={3}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              aria-describedby="council-help"
              value={cc}
              disabled={!email}
              onChange={(e) => setCc(e.target.value)}
            />
            <p id="council-help" className="text-sm text-muted-foreground">
              Um por linha. Só quem administra as reclamações vê estes endereços.
            </p>
          </div>
          <Button type="submit" variant="outline" disabled={busy || !email}>
            Salvar e-mails
          </Button>
        </form>

        <details className="rounded-md border px-3">
          <summary className="min-h-[44px] cursor-pointer py-3 text-sm font-medium">
            WhatsApp da síndica (opcional)
          </summary>
          <form noValidate className="space-y-3 pb-3" onSubmit={savePhone}>
            <p className="text-sm text-muted-foreground">
              Com um número salvo, o app também oferece o envio por WhatsApp e avisa a síndica, por
              ali, dos prazos vencidos.
              {contact?.source === 'USER' &&
                ` Hoje ele iria para a síndica cadastrada no app (${contact.maskedPhone ?? '—'}).`}
            </p>
            <div className="space-y-1">
              <Label htmlFor="syndic-phone">Número com DDD</Label>
              <Input
                id="syndic-phone"
                inputMode="tel"
                maxLength={30}
                placeholder="11 98888-7777"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>
            <Button type="submit" variant="outline" disabled={busy}>
              Salvar número
            </Button>
          </form>
        </details>
      </CardContent>
    </Card>
  );
}
