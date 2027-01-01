import { lazy, Suspense, type ComponentProps, type ComponentType } from 'react';
import { PageSkeleton } from './PageSkeleton';

/**
 * Tela carregada sob demanda: o código dela vira um chunk próprio, baixado só quando a rota abre.
 * Enquanto baixa, a casca (cabeçalho e menu) continua na tela e o conteúdo mostra um esqueleto.
 *
 * @param load import dinâmico do módulo da tela
 * @param pick escolhe o componente exportado pelo módulo
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function lazyPage<M, C extends ComponentType<any>>(
  load: () => Promise<M>,
  pick: (module: M) => C
) {
  const Page = lazy(() => load().then((module) => ({ default: pick(module) })));
  function LazyPage(props: ComponentProps<C>) {
    return (
      <Suspense fallback={<PageSkeleton />}>
        <Page {...props} />
      </Suspense>
    );
  }
  return LazyPage;
}
