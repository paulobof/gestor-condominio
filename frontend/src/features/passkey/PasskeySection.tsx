import { useEffect, useRef, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Fingerprint, Trash2 } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { useLocation } from 'react-router-dom';
import { toast } from 'sonner';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PasswordInput } from '@/components/ui/password-input';
import { formatInstantBR } from '@/lib/date';
import { listPasskeys, removePasskey, type Passkey } from './api/passkeyApi';
import { isPasskeyCancelled, registerPasskey, suggestDeviceName } from './passkeyClient';
import { markPasskeyOfferSeen } from './passkeyOffer';
import { usePasskeySupport } from './usePasskeySupport';

const schema = z.object({
  deviceName: z.string().trim().min(1, 'Dê um nome ao aparelho').max(60, 'Máximo de 60 caracteres'),
  password: z.string().min(1, 'Informe sua senha atual'),
});

type FormValues = z.infer<typeof schema>;

function apiError(err: unknown): { code?: string; message?: string } {
  return (
    (err as { response?: { data?: { code?: string; message?: string } } } | null)?.response?.data ??
    {}
  );
}

/** "Meu cadastro" → aparelhos que entram com biometria. */
export function PasskeySection() {
  const supported = usePasskeySupport();
  const { hash } = useLocation();
  const cardRef = useRef<HTMLDivElement>(null);
  const [passkeys, setPasskeys] = useState<Passkey[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [adding, setAdding] = useState(false);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { deviceName: suggestDeviceName(), password: '' },
  });
  const { errors, isSubmitting } = form.formState;

  useEffect(() => {
    let cancelled = false;
    listPasskeys()
      .then((list) => !cancelled && setPasskeys(list))
      .catch(() => !cancelled && setLoadFailed(true));
    return () => {
      cancelled = true;
    };
  }, []);

  // Veio do convite "Ativar" (#biometria): leva direto à seção.
  useEffect(() => {
    if (hash === '#biometria') cardRef.current?.scrollIntoView?.({ block: 'start' });
  }, [hash]);

  const closeForm = () => {
    setAdding(false);
    form.reset();
  };

  const onAdd = async (data: FormValues) => {
    try {
      const created = await registerPasskey(data.password, data.deviceName.trim());
      setPasskeys((list) => [created, ...(list ?? [])]);
      markPasskeyOfferSeen();
      closeForm();
      toast.success('Pronto! Na próxima vez, entre com biometria.');
    } catch (err) {
      const { code, message } = apiError(err);
      if (code === 'INVALID_PASSWORD') {
        form.setError('password', { message: 'Senha atual incorreta.' });
      } else if (code === 'REGISTRATION_EXPIRED') {
        // Pode ter sido a senha que mudou: a que está no campo não serve mais.
        form.setValue('password', '');
        form.setError('password', {
          message: message ?? 'O cadastro expirou. Digite sua senha atual e comece de novo.',
        });
      } else if ((err as { name?: string } | null)?.name === 'InvalidStateError') {
        toast.info('Este aparelho já está cadastrado.');
      } else if (isPasskeyCancelled(err)) {
        toast.info('Cadastro da biometria cancelado.');
      } else {
        toast.error(message ?? 'Não foi possível cadastrar a biometria.');
      }
    }
  };

  const onRemove = async (id: string) => {
    setRemoving(true);
    try {
      await removePasskey(id);
      setPasskeys((list) => (list ?? []).filter((p) => p.id !== id));
      setConfirmingId(null);
      toast.success('Aparelho removido. Ele não entra mais com biometria.');
    } catch (err) {
      toast.error(apiError(err).message ?? 'Não foi possível remover o aparelho.');
    } finally {
      setRemoving(false);
    }
  };

  return (
    <Card ref={cardRef} id="biometria" className="scroll-mt-20">
      <CardHeader>
        <CardTitle>Entrar com biometria</CardTitle>
        <CardDescription>
          Use a digital ou o rosto do seu aparelho no lugar da senha. A biometria não sai do
          aparelho e o aplicativo não tem acesso a ela.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {loadFailed && (
          <p role="alert" className="text-sm text-destructive">
            Não foi possível carregar seus aparelhos.
          </p>
        )}
        {passkeys?.length === 0 && (
          <p className="text-sm text-muted-foreground">Nenhum aparelho cadastrado.</p>
        )}
        {!!passkeys?.length && (
          <ul aria-label="Aparelhos com biometria" className="divide-y rounded-md border">
            {passkeys.map((p) => (
              <li key={p.id} className="space-y-2 p-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="break-words text-sm font-medium">{p.deviceName}</p>
                    <p className="text-xs text-muted-foreground">
                      Cadastrado em {formatInstantBR(p.createdAt)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {p.lastUsedAt
                        ? `Último uso em ${formatInstantBR(p.lastUsedAt)}`
                        : 'Ainda não usado'}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    className="h-11 w-11 shrink-0 p-0"
                    aria-label={`Remover ${p.deviceName}`}
                    onClick={() => setConfirmingId(p.id)}
                  >
                    <Trash2 aria-hidden="true" />
                  </Button>
                </div>
                {confirmingId === p.id && (
                  <div role="group" aria-label={`Confirmar remoção de ${p.deviceName}`}>
                    <p className="mb-2 text-sm">
                      Remover este aparelho? Se quiser, apague também a chave salva nas
                      configurações de senhas dele.
                    </p>
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        variant="destructive"
                        className="min-h-11"
                        disabled={removing}
                        onClick={() => onRemove(p.id)}
                      >
                        {removing ? 'Removendo...' : 'Remover'}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        className="min-h-11"
                        disabled={removing}
                        onClick={() => setConfirmingId(null)}
                      >
                        Cancelar
                      </Button>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}

        {!supported && (
          <p className="text-sm text-muted-foreground">
            Este aparelho ou navegador não oferece biometria para sites.
          </p>
        )}
        {supported && !adding && (
          <Button
            type="button"
            variant="outline"
            className="min-h-11 w-full sm:w-auto"
            onClick={() => setAdding(true)}
          >
            <Fingerprint aria-hidden="true" />
            Cadastrar este aparelho
          </Button>
        )}
        {supported && adding && (
          <form onSubmit={form.handleSubmit(onAdd)} className="space-y-4" noValidate>
            <div className="space-y-2">
              <Label htmlFor="passkeyDeviceName">Nome do aparelho</Label>
              <Input
                id="passkeyDeviceName"
                maxLength={60}
                className="min-h-11"
                {...form.register('deviceName')}
                aria-invalid={!!errors.deviceName}
              />
              {errors.deviceName && (
                <p role="alert" className="text-sm text-destructive">
                  {errors.deviceName.message}
                </p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="passkeyPassword">Confirme sua senha</Label>
              <PasswordInput
                id="passkeyPassword"
                autoComplete="current-password"
                {...form.register('password')}
                aria-invalid={!!errors.password}
              />
              {errors.password && (
                <p role="alert" className="text-sm text-destructive">
                  {errors.password.message}
                </p>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="submit" className="min-h-11" disabled={isSubmitting}>
                {isSubmitting ? 'Aguardando...' : 'Continuar'}
              </Button>
              <Button
                type="button"
                variant="outline"
                className="min-h-11"
                disabled={isSubmitting}
                onClick={closeForm}
              >
                Cancelar
              </Button>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
