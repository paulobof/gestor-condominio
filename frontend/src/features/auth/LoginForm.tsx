import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Fingerprint } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PasswordInput } from '@/components/ui/password-input';
import { useAuth } from '@/features/auth/useAuth';
import { isPasskeyCancelled } from '@/features/passkey/passkeyClient';
import { markPasskeyOfferSeen, offerPasskeyOnce } from '@/features/passkey/passkeyOffer';
import { usePasskeySupport } from '@/features/passkey/usePasskeySupport';

/**
 * Por que a entrada falhou, em linguagem de gente. O servidor só diz "pendente"/"recusado" depois de
 * conferir a senha; senha errada ou e-mail desconhecido recebem sempre a mesma resposta genérica.
 */
function loginErrorMessage(err: unknown): string {
  const data = (err as { response?: { data?: { code?: string; message?: string } } })?.response
    ?.data;
  switch (data?.code) {
    case 'ACCOUNT_PENDING':
      return 'Seu cadastro ainda está aguardando aprovação. Quem aprova é o responsável pela sua unidade (ou a administração do condomínio). Se estiver demorando, fale com ele.';
    case 'ACCOUNT_REJECTED':
      return `${data.message ?? 'Seu cadastro não foi aprovado.'} Em caso de dúvida, fale com o responsável pela sua unidade ou com a administração do condomínio.`;
    default:
      return 'E-mail ou senha inválidos.';
  }
}

const schema = z.object({
  email: z.string().min(1, 'Informe seu e-mail').email('E-mail inválido'),
  password: z.string().min(1, 'Informe sua senha'),
  rememberMe: z.boolean(),
});

type FormValues = z.infer<typeof schema>;

/**
 * Formulário de entrada, sem casca. Usado pela página `/login` (link direto, sessão expirada) e
 * pelo popup que aparece quando o visitante esbarra em algo que exige conta — mesma lógica nos
 * dois lugares, para não haver duas verdades sobre como se entra no app.
 */
export function LoginForm({ onSuccess }: { onSuccess: () => void }) {
  const { login, loginWithPasskey } = useAuth();
  const navigate = useNavigate();
  const passkeySupported = usePasskeySupport();
  const [submitting, setSubmitting] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    getValues,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: { rememberMe: false } });

  const onSubmit = async (data: FormValues) => {
    setSubmitting(true);
    setLoginError(null);
    try {
      await login(data.email, data.password, data.rememberMe);
      onSuccess();
      if (passkeySupported) offerPasskeyOnce(() => navigate('/meu-cadastro#biometria'));
    } catch (err) {
      setLoginError(loginErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const onPasskey = async () => {
    setSubmitting(true);
    try {
      await loginWithPasskey(getValues('rememberMe'));
      markPasskeyOfferSeen();
      onSuccess();
    } catch (err) {
      const response = (err as { response?: { status?: number; data?: { message?: string } } })
        .response;
      if (isPasskeyCancelled(err)) {
        toast.info(
          'Entrada com biometria cancelada. Se este aparelho ainda não foi cadastrado, entre com a senha e ative em Meu cadastro.'
        );
      } else if (response?.status === 429 || response?.status === 503) {
        toast.error(response.data?.message ?? 'Tente novamente em alguns minutos.');
      } else {
        toast.error('Não foi possível entrar com biometria. Use e-mail e senha.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
      <div className="space-y-2">
        <Label htmlFor="email">E-mail</Label>
        <Input
          id="email"
          type="email"
          autoComplete="email"
          {...register('email')}
          aria-invalid={!!errors.email}
          aria-describedby={errors.email ? 'email-error' : undefined}
        />
        {errors.email && (
          <p id="email-error" role="alert" className="text-sm text-destructive">
            {errors.email.message}
          </p>
        )}
      </div>
      <div className="space-y-2">
        <Label htmlFor="password">Senha</Label>
        <PasswordInput
          id="password"
          autoComplete="current-password"
          {...register('password')}
          aria-invalid={!!errors.password}
          aria-describedby={errors.password ? 'password-error' : undefined}
        />
        {errors.password && (
          <p id="password-error" role="alert" className="text-sm text-destructive">
            {errors.password.message}
          </p>
        )}
      </div>
      <div>
        <label htmlFor="rememberMe" className="flex min-h-11 cursor-pointer items-center gap-3">
          <input
            id="rememberMe"
            type="checkbox"
            className="h-5 w-5 shrink-0 accent-primary"
            aria-describedby="rememberMe-hint"
            {...register('rememberMe')}
          />
          <span className="text-sm">Permanecer conectado</span>
        </label>
        <p id="rememberMe-hint" className="text-xs text-muted-foreground">
          Marque só no seu próprio aparelho.
        </p>
      </div>
      {loginError && (
        <p
          role="alert"
          className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-foreground"
        >
          {loginError}
        </p>
      )}
      <Button type="submit" disabled={submitting} className="min-h-11 w-full">
        {submitting ? 'Entrando...' : 'Entrar'}
      </Button>
      {passkeySupported && (
        <Button
          type="button"
          variant="outline"
          disabled={submitting}
          className="min-h-11 w-full"
          onClick={onPasskey}
        >
          <Fingerprint aria-hidden="true" />
          Entrar com biometria
        </Button>
      )}
      <div className="flex flex-col items-center text-sm">
        <Link
          to="/forgot-password"
          className="inline-flex min-h-[44px] items-center rounded px-2 text-muted-foreground underline underline-offset-4 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Esqueci minha senha
        </Link>
        <Link
          to="/register-master"
          className="inline-flex min-h-[44px] items-center rounded px-2 text-muted-foreground underline underline-offset-4 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Primeiro acesso? Cadastre-se
        </Link>
        <Link
          to="/sobre"
          className="inline-flex min-h-[44px] items-center rounded px-2 text-muted-foreground underline underline-offset-4 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          O que é este aplicativo?
        </Link>
      </div>
    </form>
  );
}
