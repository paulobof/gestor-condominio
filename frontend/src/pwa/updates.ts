const CHECK_EVERY_MS = 60 * 60 * 1000;
/** Logo ao abrir o app, antes de qualquer toque, a versão nova entra direto: ninguém perde nada. */
const STARTUP_WINDOW_MS = 10_000;
/** Com requisição em andamento na troca de tela, espera ela terminar antes de recarregar. */
const BUSY_RETRY_MS = 500;
const SETTLE_AFTER_NAVIGATION_MS = 1000;
/**
 * O Chrome às vezes segura a troca mesmo com o SKIP_WAITING recebido (o service worker antigo ainda
 * atendendo a página). Sem a troca nesse prazo, recarrega: a página nova pede de novo e assume.
 */
const TAKEOVER_TIMEOUT_MS = 3000;
const FALLBACK_RELOAD_KEY = 'sw-fallback-reload-at';
/** Recarga de contingência no máximo uma vez por minuto, para nunca virar loop. */
const FALLBACK_GUARD_MS = 60_000;
/**
 * Cache-marcador: "esta página pergunta antes de atualizar". O public/sw-legacy.js só deixa o
 * service worker novo esperando a confirmação quando ele existe; senão assume sozinho.
 */
export const PROMPT_MARKER_CACHE = 'update-prompt';

export interface UpdateOptions {
  /** Registra um callback chamado depois de cada navegação interna. */
  onRouteChange: (callback: () => void) => void;
  /** Mostra o aviso de versão nova; `apply` atualiza na hora (botão "Atualizar"). */
  notify: (apply: () => void) => void;
  /** Há chamada à API em andamento? Recarregar agora a perderia. */
  isBusy: () => boolean;
  reload?: () => void;
  now?: () => number;
}

/**
 * Mantém o app na versão publicada sem tirar a tela de ninguém no meio do uso.
 *
 * Quando o service worker de uma versão nova fica pronto, aparece o aviso "Nova versão disponível"
 * e a troca acontece quando a pessoa clica em "Atualizar" ou, sozinha, na próxima troca de tela em
 * que nada foi digitado e nenhuma chamada à API está em andamento. Logo ao abrir o app (antes de
 * qualquer toque) ou com ele em segundo plano, atualiza direto.
 *
 * Sem isso a página aberta segue no bundle antigo, chamando rotas que o backend já não tem.
 */
export function keepAppUpdated({
  onRouteChange,
  notify,
  isBusy,
  reload = () => window.location.reload(),
  now = () => Date.now(),
}: UpdateOptions) {
  if (!('serviceWorker' in navigator)) return;
  const sw = navigator.serviceWorker;
  // Avisa o public/sw-legacy.js que esta versão cuida da própria atualização.
  void window.caches?.open('self-updating').catch(() => {});
  void window.caches?.open(PROMPT_MARKER_CACHE).catch(() => {});

  const startedAt = now();
  let controlled = !!sw.controller;
  let interacted = false;
  let editing = false;
  let available = false;
  let applying = false;
  let reloading = false;
  let waiting: ServiceWorker | null = null;

  const reloadOnce = () => {
    if (reloading) return;
    reloading = true;
    reload();
  };

  const apply = () => {
    if (applying) return;
    applying = true;
    // O service worker novo assume e dispara `controllerchange`, que recarrega a página.
    if (!waiting) return reloadOnce(); // outra aba já ativou a versão nova
    waiting.postMessage({ type: 'SKIP_WAITING' });
    window.setTimeout(() => {
      if (!reloading && mayFallbackReload()) reloadOnce();
    }, TAKEOVER_TIMEOUT_MS);
  };

  const mayFallbackReload = () => {
    try {
      const last = sessionStorage.getItem(FALLBACK_RELOAD_KEY);
      if (last !== null && now() - Number(last) < FALLBACK_GUARD_MS) return false;
      sessionStorage.setItem(FALLBACK_RELOAD_KEY, String(now()));
      return true;
    } catch {
      return false;
    }
  };

  const updateAvailable = (worker: ServiceWorker | null) => {
    if (worker) waiting = worker;
    if (available) return;
    available = true;
    const justOpened = !interacted && now() - startedAt < STARTUP_WINDOW_MS;
    const inBackground = document.visibilityState === 'hidden' && !editing && !isBusy();
    if (justOpened || inBackground) apply();
    else notify(apply);
  };

  const applyAfterNavigation = () => {
    if (!available || editing || applying) return;
    if (isBusy()) window.setTimeout(applyAfterNavigation, BUSY_RETRY_MS);
    else apply();
  };

  sw.addEventListener('controllerchange', () => {
    // A primeira instalação também dispara este evento, e aí a página já é a atual.
    const firstInstall = !controlled;
    controlled = true;
    if (firstInstall) return;
    if (applying) {
      reloadOnce();
      return;
    }
    // Outra aba atualizou: o código desta ficou velho. Troca no próximo momento seguro.
    waiting = null;
    updateAvailable(null);
  });

  const markInteracted = () => (interacted = true);
  document.addEventListener('pointerdown', markInteracted, true);
  document.addEventListener('keydown', markInteracted, true);
  document.addEventListener(
    'input',
    () => {
      interacted = true;
      editing = true;
    },
    true
  );
  onRouteChange(() => {
    editing = false;
    // Dá tempo da tela nova baixar o que precisa: com o service worker antigo ocupado atendendo a
    // página, o Chrome adia a troca.
    window.setTimeout(applyAfterNavigation, SETTLE_AFTER_NAVIGATION_MS);
  });

  const watch = (registration: ServiceWorkerRegistration) => {
    if (registration.waiting && sw.controller) updateAvailable(registration.waiting);
    registration.addEventListener('updatefound', () => {
      const installing = registration.installing;
      installing?.addEventListener('statechange', () => {
        if (installing.state === 'installed' && sw.controller) updateAvailable(installing);
      });
    });
  };
  void sw.ready.then(watch).catch(() => {});

  // App instalado fica dias aberto em segundo plano, sem navegação que procure versão nova.
  const check = () =>
    void sw
      .getRegistration()
      .then((registration) => registration?.update().catch(() => {}))
      .catch(() => {});
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') check();
  });
  window.setInterval(check, CHECK_EVERY_MS);
}
