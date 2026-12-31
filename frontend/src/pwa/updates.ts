const CHECK_EVERY_MS = 60 * 60 * 1000;

/**
 * Troca a página pela versão nova assim que o service worker novo assume. Sem isso ele só atualiza
 * o cache: a página aberta segue no bundle antigo, chamando rotas que o backend já não tem.
 *
 * Se a pessoa já digitou ou anexou algo na tela, espera a próxima troca de tela para não descartar.
 *
 * @param onRouteChange registra um callback chamado depois de cada navegação interna
 */
export function keepAppUpdated(onRouteChange: (callback: () => void) => void) {
  if (!('serviceWorker' in navigator)) return;
  const sw = navigator.serviceWorker;
  // Avisa o public/sw-legacy.js que esta versão se recarrega sozinha.
  void window.caches?.open('self-updating').catch(() => {});
  let controlled = !!sw.controller;
  let updated = false;
  let editing = false;
  let reloading = false;

  const reloadIfSafe = () => {
    if (!updated || editing || reloading) return;
    reloading = true;
    window.location.reload();
  };

  sw.addEventListener('controllerchange', () => {
    // A primeira instalação também dispara este evento, e aí a página já é a atual.
    if (controlled) updated = true;
    controlled = true;
    reloadIfSafe();
  });
  document.addEventListener('input', () => (editing = true), true);
  onRouteChange(() => {
    editing = false;
    reloadIfSafe();
  });

  // App instalado fica dias aberto em segundo plano, sem navegação que procure versão nova.
  const check = () =>
    void sw.getRegistration().then((registration) => registration?.update().catch(() => {}));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') check();
  });
  window.setInterval(check, CHECK_EVERY_MS);
}
