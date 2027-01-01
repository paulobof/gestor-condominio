import { createServer, type Server } from 'node:http';
import { readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import type { AddressInfo } from 'node:net';
import { test, expect, type Page } from '@playwright/test';

/**
 * Publicação de uma versão nova com o app já instalado no aparelho: a página não pode continuar no
 * bundle antigo (que chama rotas que o backend já não tem). Usa o build e o service worker reais.
 */
test.use({ serviceWorkers: 'allow' });

const MIME: Record<string, string> = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
};
let server: Server;
let origin: string;
let build: string;

test.beforeEach(async () => {
  build = 'v1';
  server = createServer((req, res) => {
    const { pathname } = new URL(req.url ?? '/', 'http://x');
    if (pathname.startsWith('/api/')) {
      res.writeHead(401, { 'Content-Type': 'application/json' }).end('{}');
      return;
    }
    const file = extname(pathname) ? pathname : '/index.html';
    let body: Buffer | string = readFileSync(join('dist', file));
    // "Publicar" = index.html diferente e, portanto, outra revisão no precache do sw.js.
    if (file === '/index.html') {
      // Versão antiga: registra o service worker, mas não tem o código que recarrega.
      if (build === 'antigo')
        body = body.toString().replace(/<script type="module".*?<\/script>/, '');
      body = body.toString().replace('<head>', `<head><meta name="build" content="${build}">`);
    }
    if (file === '/sw.js') {
      if (build === 'antigo')
        body = body.toString().replace(/importScripts\("sw-legacy\.js"\),?/, '');
      body = body.toString().replace(/(url:"index\.html",revision:")[^"]+/, `$1${build}`);
    }
    res.writeHead(200, { 'Content-Type': MIME[extname(file)] ?? 'application/octet-stream' });
    res.end(body);
  });
  await new Promise<void>((resolve) => server.listen(0, 'localhost', resolve));
  origin = `http://localhost:${(server.address() as AddressInfo).port}`;
});

test.afterEach(() => {
  server.closeAllConnections();
  server.close();
});

const buildOf = (page: Page) =>
  page
    .evaluate(() => document.querySelector('meta[name=build]')?.getAttribute('content'))
    .catch(() => null); // a página pode estar recarregando

async function install(page: Page, path: string) {
  await page.goto(origin + path);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    while (!navigator.serviceWorker.controller) await new Promise((r) => setTimeout(r, 50));
  });
}

test('ao abrir o app instalado depois de um deploy, entra a versão nova', async ({ page }) => {
  await install(page, '/');
  build = 'v2';
  await page.goto(origin + '/');
  await expect.poll(() => buildOf(page), { timeout: 15_000 }).toBe('v2');
});

test('aparelho com versão antiga, sem recarga própria, se cura na primeira abertura', async ({
  page,
}) => {
  build = 'antigo';
  await install(page, '/');
  expect(await buildOf(page)).toBe('antigo');
  build = 'v2';
  await page.goto(origin + '/');
  await expect.poll(() => buildOf(page), { timeout: 15_000 }).toBe('v2');
});

test('app já aberto: avisa da versão nova sem descartar o que foi digitado; atualiza ao trocar de tela', async ({
  page,
}) => {
  await install(page, '/login');
  await page.getByLabel('E-mail', { exact: true }).fill('ana@example.com');
  build = 'v2';
  // Voltar ao app (celular: trazer de volta para a frente) procura versão nova.
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(page.getByText('Nova versão disponível')).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(500);
  await expect(page.getByLabel('E-mail', { exact: true })).toHaveValue('ana@example.com');
  expect(await buildOf(page)).toBe('v1');

  await page.locator('a[href^="/"]').first().click();
  await expect.poll(() => buildOf(page), { timeout: 15_000 }).toBe('v2');
});

test('app já aberto: "Atualizar" no aviso troca para a versão nova na hora', async ({ page }) => {
  await install(page, '/');
  await page.mouse.click(5, 5); // a pessoa já está usando o app
  build = 'v2';
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(page.getByText('Nova versão disponível')).toBeVisible({ timeout: 15_000 });
  expect(await buildOf(page)).toBe('v1');

  await page.getByRole('button', { name: 'Atualizar' }).click();
  await expect.poll(() => buildOf(page), { timeout: 15_000 }).toBe('v2');
});
