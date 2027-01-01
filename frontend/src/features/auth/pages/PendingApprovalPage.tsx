import { Link } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Home, Clock } from 'lucide-react';
import { useDocumentTitle } from '@/lib/useDocumentTitle';

/**
 * Espera da aprovação. Quem aprova é o responsável pela unidade (avisado pelo WhatsApp quando tem
 * telefone cadastrado); a administração também pode aprovar. Quando o cadastro é aprovado ou
 * recusado, o morador recebe um aviso pelo WhatsApp no telefone que informou.
 */
export function PendingApprovalPage() {
  useDocumentTitle('Cadastro recebido');
  return (
    <main className="min-h-dvh flex items-center justify-center bg-background p-4">
      <Card className="w-full max-w-lg">
        <CardHeader className="space-y-3 text-center">
          <div className="flex justify-center gap-2 items-center">
            <Home className="text-primary" aria-hidden="true" />
            <span className="font-heading font-semibold">HELBOR TRILOGY HOME</span>
          </div>
          <CardTitle>Cadastro recebido</CardTitle>
        </CardHeader>
        <CardContent className="text-center space-y-4">
          <Clock className="mx-auto w-12 h-12 text-accent" aria-hidden="true" />
          <p>
            Seu pedido foi enviado ao responsável pela sua unidade, que recebe um aviso pelo
            WhatsApp e aprova pelo aplicativo. A administração do condomínio também pode aprovar.
          </p>
          <p className="text-sm text-muted-foreground">
            Assim que o cadastro for aprovado ou recusado, você recebe um aviso no telefone que
            informou. Se estiver demorando, fale diretamente com o responsável pela unidade ou com a
            administração do condomínio.
          </p>
          <Link
            to="/login"
            className="inline-flex min-h-[44px] items-center rounded px-2 text-sm text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Voltar para o login
          </Link>
        </CardContent>
      </Card>
    </main>
  );
}
