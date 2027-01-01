import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { keepAppUpdated } from './updates';

/** Service worker de mentira: só o que o updates.ts usa. */
class FakeWorker extends EventTarget {
  state = 'installing';
  postMessage = vi.fn();
  install() {
    this.state = 'installed';
    this.dispatchEvent(new Event('statechange'));
  }
}

class FakeRegistration extends EventTarget {
  installing: FakeWorker | null = null;
  waiting: FakeWorker | null = null;
  update = vi.fn(() => Promise.resolve());
  /** Publicaram uma versão nova: o service worker dela instala e fica esperando. */
  publish() {
    const worker = new FakeWorker();
    this.installing = worker;
    this.dispatchEvent(new Event('updatefound'));
    worker.install();
    this.installing = null;
    this.waiting = worker;
    return worker;
  }
}

let container: EventTarget & { controller: object | null };
let registration: FakeRegistration;
let routeChanged: () => void;
let clock: number;
let busy: boolean;
const reload = vi.fn();
const notify = vi.fn();

function start() {
  keepAppUpdated({
    onRouteChange: (cb) => (routeChanged = cb),
    notify,
    isBusy: () => busy,
    reload,
    now: () => clock,
  });
  return flush();
}

/** Deixa rodar o `serviceWorker.ready.then(...)`. */
async function flush() {
  for (let i = 0; i < 5; i++) await Promise.resolve();
}

/** O service worker novo assumiu (depois do SKIP_WAITING). */
const takeOver = () => container.dispatchEvent(new Event('controllerchange'));
const type = () => document.dispatchEvent(new Event('input'));
const touch = () => document.dispatchEvent(new Event('pointerdown'));
const clickUpdate = () => (notify.mock.calls[0][0] as () => void)();

beforeEach(() => {
  vi.clearAllMocks();
  clock = 0;
  busy = false;
  registration = new FakeRegistration();
  container = Object.assign(new EventTarget(), {
    controller: {},
    ready: Promise.resolve(registration),
    getRegistration: () => Promise.resolve(registration),
  });
  Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: container });
});

afterEach(() => {
  delete (navigator as unknown as Record<string, unknown>).serviceWorker;
});

describe('aviso de versão nova', () => {
  it('app em uso: avisa "Nova versão disponível" e só recarrega ao clicar em Atualizar', async () => {
    await start();
    touch();
    clock = 60_000;
    const worker = registration.publish();

    expect(notify).toHaveBeenCalledTimes(1);
    expect(worker.postMessage).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();

    clickUpdate();
    expect(worker.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' });
    takeOver();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('sem clicar, atualiza na próxima troca de tela', async () => {
    await start();
    touch();
    const worker = registration.publish();
    routeChanged();
    expect(worker.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' });
    takeOver();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('não descarta o que foi digitado: com formulário sujo, a troca de tela seguinte é que atualiza', async () => {
    await start();
    type();
    const worker = registration.publish();
    expect(worker.postMessage).not.toHaveBeenCalled();

    // Saiu da tela do formulário: o que foi digitado já não está na tela.
    routeChanged();
    expect(worker.postMessage).toHaveBeenCalled();
  });

  it('com chamada à API em andamento, espera ela terminar', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    try {
      await start();
      touch();
      const worker = registration.publish();
      busy = true;
      routeChanged();
      expect(worker.postMessage).not.toHaveBeenCalled();
      busy = false;
      vi.advanceTimersByTime(600);
      expect(worker.postMessage).toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('ao abrir o app, antes de qualquer toque, a versão nova entra direto', async () => {
    await start();
    const worker = registration.publish();
    expect(notify).not.toHaveBeenCalled();
    expect(worker.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' });
  });

  it('versão nova já esperando quando o app abre: entra direto', async () => {
    const worker = new FakeWorker();
    worker.state = 'installed';
    registration.waiting = worker;
    await start();
    expect(worker.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' });
  });

  it('outra aba atualizou: esta recarrega na próxima troca de tela, sem perder o que foi digitado', async () => {
    await start();
    touch();
    type();
    takeOver();
    expect(reload).not.toHaveBeenCalled();
    expect(notify).toHaveBeenCalledTimes(1);
    routeChanged();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('primeira instalação não recarrega', async () => {
    container.controller = null;
    await start();
    takeOver();
    expect(reload).not.toHaveBeenCalled();
    expect(notify).not.toHaveBeenCalled();
  });

  it('continua procurando versão nova ao voltar para o app', async () => {
    await start();
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
    document.dispatchEvent(new Event('visibilitychange'));
    await vi.waitFor(() => expect(registration.update).toHaveBeenCalled());
  });
});
