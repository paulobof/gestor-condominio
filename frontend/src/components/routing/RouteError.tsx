import { useEffect, useState } from 'react';
import { useRouteError } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { isChunkLoadError, reloadOnceForNewVersion } from './chunkReload';

/**
 * Tela de erro da rota raiz: em vez da página técnica do React Router, uma mensagem em português
 * com "Recarregar". Se o erro foi um chunk que sumiu após um deploy, recarrega sozinha uma vez.
 */
export function RouteError() {
  const error = useRouteError();
  const [reloading, setReloading] = useState(false);

  useEffect(() => {
    if (isChunkLoadError(error) && reloadOnceForNewVersion()) setReloading(true);
  }, [error]);

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-background p-6 text-center text-foreground">
      {reloading ? (
        <p role="status" className="text-muted-foreground">
          Atualizando o aplicativo...
        </p>
      ) : (
        <>
          <h1 className="font-heading text-2xl font-semibold">Algo deu errado</h1>
          <p className="max-w-sm text-muted-foreground">
            {isChunkLoadError(error)
              ? 'Não foi possível carregar esta tela. Verifique a conexão e tente de novo.'
              : 'Não foi possível mostrar esta tela. Recarregue a página para tentar de novo.'}
          </p>
          <Button type="button" className="min-h-11" onClick={() => window.location.reload()}>
            Recarregar
          </Button>
        </>
      )}
    </main>
  );
}
