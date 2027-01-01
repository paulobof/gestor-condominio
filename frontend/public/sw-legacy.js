/*
 * Importado pelo sw.js.
 *
 * Versão nova espera a confirmação da página ("Nova versão disponível — Atualizar"). Só que as
 * páginas de antes desse aviso não sabem pedir a troca, e o service worker novo ficaria esperando
 * para sempre. Sem o cache-marcador das páginas que perguntam, ele assume sozinho, como antes.
 */
self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      if (!(await caches.has('update-prompt'))) await self.skipWaiting();
    })()
  );
});

/*
 * Versões do app anteriores ao src/pwa/updates.ts não se recarregam quando o
 * service worker novo assume e ficariam na tela velha até a abertura seguinte. Aqui o próprio
 * service worker as recarrega. Quem já tem o updates.ts cria o cache-marcador e cuida disso sozinho
 * (sem descartar o que a pessoa digitou).
 */
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      if (await caches.has('self-updating')) return;
      await self.clients.claim();
      const pages = await self.clients.matchAll({ type: 'window' });
      // Sem await: a navegação só anda depois que esta ativação termina.
      for (const page of pages) page.navigate(page.url).catch(() => {});
    })()
  );
});
