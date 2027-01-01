import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { UnitSelector } from '@/components/UnitSelector';
import { ConsentBox } from '@/features/consent/ConsentBox';
import { registerMaster } from '@/features/consent/api/consentApi';
import { PasswordInput } from '@/components/ui/password-input';
import { PhoneInput } from '@/components/ui/phone-input';
import { PasswordChecklist } from '@/components/auth/PasswordChecklist';
import { isStrongPassword } from '@/features/auth/passwordPolicy';
import { useAuth } from '@/features/auth/useAuth';
import { parsePhone, isValidPhone } from '@/lib/phone';
import { useDocumentTitle } from '@/lib/useDocumentTitle';

/**
 * Cadastro do morador. Pede só o essencial — sem comprovante de residência.
 *
 * Quem chega primeiro numa unidade sem responsável entra na hora e passa a responder por ela.
 * Quem chega depois vira um pedido que o responsável aprova (ver `RegistrationService`).
 */
export function RegisterMasterPage() {
  const navigate = useNavigate();
  const { login } = useAuth();
  useDocumentTitle('Criar minha conta');
  const [fullName, setFullName] = useState('');
  const [greetingName, setGreetingName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [unitCode, setUnitCode] = useState<string | null>(null);
  const [hasMaster, setHasMaster] = useState<boolean | null>(null);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [consentVersion, setConsentVersion] = useState<string | null>(null);
  const [whatsappOptIn, setWhatsappOptIn] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const phoneParsed = parsePhone(phone);
  const phoneValid = isValidPhone(phoneParsed.ddi, phoneParsed.national);

  const passwordsMatch = password === confirmPassword;
  const confirmMismatch = confirmPassword.length > 0 && !passwordsMatch;

  // O que ainda falta, na ordem da tela — mostrado perto do botão enquanto ele está bloqueado.
  const missing = [
    !unitCode && 'unidade',
    !fullName && 'nome completo',
    !greetingName && 'como prefere ser chamado',
    !email && 'e-mail',
    !phoneValid && 'telefone',
    !isStrongPassword(password) && 'senha forte',
    isStrongPassword(password) && (!confirmPassword || !passwordsMatch) && 'confirmar a senha',
    !consentVersion && 'aceitar o termo',
  ].filter((m): m is string => !!m);

  const canSubmit = missing.length === 0;

  const submit = async () => {
    if (!canSubmit) return;
    setSubmitting(true);
    try {
      const resp = await registerMaster({
        fullName,
        greetingName,
        email,
        phone,
        unitCode: unitCode!,
        password,
        consentVersion: consentVersion!,
        whatsappOptIn,
      });

      if (resp?.status === 'ACTIVE') {
        // Unidade sem responsável: entra direto, sem passar pela tela de login.
        await login(email, password, false);
        toast.success('Conta criada! Bem-vindo.');
        navigate('/', { replace: true });
        return;
      }

      toast.success('Pedido enviado! O responsável pela sua unidade vai aprovar.');
      navigate('/pending-approval', { replace: true });
    } catch (e) {
      const msg =
        (e as { response?: { data?: { message?: string } } })?.response?.data?.message ??
        'Erro ao cadastrar. Tente novamente.';
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="min-h-dvh flex items-center justify-center bg-background p-4">
      <Card className="w-full max-w-2xl my-8">
        <CardHeader>
          <CardTitle>Criar minha conta</CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          <section>
            <h2 className="font-semibold mb-3">1. Sua unidade</h2>
            <UnitSelector
              value={unitCode}
              onChange={(c, h) => {
                setUnitCode(c);
                setHasMaster(h);
              }}
            />
            {unitCode && hasMaster && (
              <p className="mt-3 rounded-md bg-muted p-3 text-sm" role="status">
                A unidade <strong>{unitCode}</strong> já tem um responsável cadastrado. Seu cadastro
                vai precisar da aprovação dele — ele é avisado pelo WhatsApp assim que você enviar.
              </p>
            )}
          </section>
          <section className="space-y-3">
            <h2 className="font-semibold">2. Seus dados</h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="fullName">Nome completo</Label>
                <Input
                  id="fullName"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="greetingName">Como prefere ser chamado</Label>
                <Input
                  id="greetingName"
                  value={greetingName}
                  onChange={(e) => setGreetingName(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="email">E-mail</Label>
                <Input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="phone">Telefone (WhatsApp)</Label>
                <PhoneInput id="phone" value={phone} onChange={setPhone} />
              </div>
              <div className="sm:col-span-2">
                <Label htmlFor="password">Senha</Label>
                <PasswordInput
                  id="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <PasswordChecklist value={password} />
              </div>
              <div className="sm:col-span-2">
                <Label htmlFor="confirmPassword">Confirmar senha</Label>
                <PasswordInput
                  id="confirmPassword"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  aria-invalid={confirmMismatch}
                />
                {confirmMismatch && (
                  <p className="mt-1 text-sm text-destructive">As senhas não conferem.</p>
                )}
              </div>
            </div>
            <label className="flex min-h-[44px] cursor-pointer items-center gap-3 text-sm">
              <input
                type="checkbox"
                className="h-5 w-5 shrink-0 accent-primary"
                checked={whatsappOptIn}
                onChange={(e) => setWhatsappOptIn(e.target.checked)}
              />
              Aceito receber pelo WhatsApp, neste número, avisos sobre o andamento das minhas
              reclamações.
            </label>
          </section>
          <section>
            <h2 className="font-semibold mb-3">3. Termo de privacidade</h2>
            <ConsentBox
              accepted={!!consentVersion}
              onChange={(a, v) => setConsentVersion(a ? v : null)}
            />
          </section>
          <div className="space-y-2">
            <Button
              onClick={submit}
              disabled={!canSubmit || submitting}
              aria-describedby={canSubmit ? undefined : 'register-missing'}
              className="min-h-11 w-full"
            >
              {submitting ? 'Enviando...' : 'Criar minha conta'}
            </Button>
            {!canSubmit && (
              <p
                id="register-missing"
                data-testid="register-missing"
                className="text-center text-sm text-muted-foreground"
              >
                Falta: {missing.join(', ')}
              </p>
            )}
            <p className="text-center text-sm">
              <Link
                to="/login"
                className="inline-flex min-h-[44px] items-center rounded px-2 text-muted-foreground underline underline-offset-4 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                Já tenho conta
              </Link>
            </p>
          </div>
        </CardContent>
      </Card>
    </main>
  );
}
