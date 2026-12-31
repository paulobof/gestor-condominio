import { readFileSync } from 'node:fs';
import type { Locator } from '@playwright/test';
import { test, expect, type ApiMock, type Page } from './support/fixtures';

/**
 * Fotos no build de produção, sob a CSP do nginx.conf. A foto tem de vir da própria API (com o
 * Bearer): URL assinada do MinIO aponta para um host interno, que o navegador não alcança.
 */
const PHOTO = readFileSync('public/icon-512.png');

const COMPLAINT = {
  id: 'c1',
  code: 7,
  typeId: 't1',
  typeName: 'Manutenção',
  subtypeId: 's1',
  subtypeName: 'Pintura',
  locationId: 'l1',
  locationName: 'Torre 2',
  locationDetail: null,
  description: 'Parede descascando no hall',
  status: 'FORWARDED',
  dueDate: null,
  rejectionReason: null,
  disapprovalReason: null,
  resolutionNote: null,
  createdAt: '2026-10-17T12:00:00Z',
  forwardedAt: '2026-10-18T12:00:00Z',
  resolvedAt: null,
  editable: true,
  photos: [{ id: 'p1', ordering: 0, contentType: 'image/png' }],
  syndicResponse: null,
  syndicResponseAt: null,
};

const CATALOG = {
  types: [{ id: 't1', name: 'Manutenção', active: true, sortOrder: 1, subtypes: [] }],
  locations: [],
};

/** `toBeVisible` passa com imagem quebrada; aqui os pixels precisam ter sido decodificados. */
async function expectDecoded(img: Locator) {
  await expect(img).toBeVisible();
  await expect
    .poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth))
    .toBeGreaterThan(0);
}

/** O que o backend responde: antiga URL assinada (host interno) e os bytes autenticados. */
function mockPhoto(mock: ApiMock, base: string) {
  mock.get(new RegExp(`${base}/photos/p1/url$`), { url: 'http://minio-prod-svc:9000/b/p1?sig=x' });
  mock.get(new RegExp(`${base}/photos/p1/file$`), PHOTO);
}

async function expectOpensLarge(page: Page, name: string | RegExp) {
  await expectDecoded(page.getByRole('img', { name }));
  await page.getByRole('button', { name: /ampliar/i }).click();
  const dialog = page.getByRole('dialog');
  await expectDecoded(dialog.getByRole('img'));
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
}

test('formulário: prévia aparece e amplia antes de enviar', async ({ page, mock }) => {
  mock.get('/complaints/catalog', CATALOG);
  await page.goto('/reclamacoes/nova');
  await page
    .getByLabel('Adicionar foto')
    .setInputFiles({ name: 'foto.png', mimeType: 'image/png', buffer: PHOTO });
  await expectOpensLarge(page, 'Foto 1');
});

test('edição: foto já enviada aparece e amplia', async ({ page, mock }) => {
  mock.get('/complaints/catalog', CATALOG);
  mock.get('/complaints/c1', COMPLAINT);
  mockPhoto(mock, '/complaints/c1');
  await page.goto('/reclamacoes/c1/editar');
  // Abaixo da dobra: a foto só é baixada quando chega perto da tela.
  await page.getByRole('button', { name: 'Remover foto 1' }).scrollIntoViewIfNeeded();
  await expectOpensLarge(page, 'Foto 1');
});

test('detalhe do morador: miniatura aparece e amplia', async ({ page, mock }) => {
  mock.get('/complaints/c1', COMPLAINT);
  mockPhoto(mock, '/complaints/c1');
  await page.goto('/reclamacoes/c1');
  await expectOpensLarge(page, 'Foto 1 da reclamação');
});

test('mural: miniatura aparece', async ({ page, mock }) => {
  mock.get('/complaints/catalog', CATALOG);
  mock.get('/complaints/board', {
    content: [COMPLAINT],
    totalElements: 1,
    totalPages: 1,
    number: 0,
  });
  mockPhoto(mock, '/complaints/c1');
  await page.goto('/reclamacoes');
  await expectDecoded(page.getByRole('img', { name: 'Foto da reclamação #7' }));
});

for (const [tab, path] of [
  ['Minhas reclamações', '/complaints/mine'],
  ['Da minha unidade', '/complaints/unit'],
]) {
  test(`${tab}: miniatura aparece na lista`, async ({ page, mock }) => {
    mock.get('/complaints/catalog', CATALOG);
    mock.get('/complaints/board', { content: [], totalElements: 0, totalPages: 0, number: 0 });
    mock.get(path, [{ ...COMPLAINT, status: 'OPEN' }]);
    mockPhoto(mock, '/complaints/c1');
    await page.goto('/reclamacoes');
    await page.getByRole('tab', { name: tab }).click();
    await expectDecoded(page.getByRole('img', { name: 'Foto da reclamação #7' }));
  });
}

test('lista da gestão: miniatura aparece', async ({ page, mock }) => {
  mock.get('/admin/complaints', {
    content: [{ complaint: COMPLAINT, authorName: 'Ana', unitCode: 'T2-51' }],
    totalElements: 1,
    totalPages: 1,
    number: 0,
  });
  mockPhoto(mock, '/complaints/c1');
  await page.goto('/admin/reclamacoes');
  await expectDecoded(page.getByRole('img', { name: 'Foto da reclamação #7' }));
});

test('lista da síndica: miniatura aparece pelo endpoint dela', async ({ page, mock }) => {
  mock.user({ unitId: undefined, authorities: ['COMPLAINT_RESPOND'] });
  mock.get('/syndic/complaints', {
    content: [COMPLAINT],
    totalElements: 1,
    totalPages: 1,
    number: 0,
  });
  mock.get(/\/api\/complaints\/c1\/photos\//, { code: 'NO_UNIT' }, 403);
  mockPhoto(mock, '/syndic/complaints/c1');
  await page.goto('/sindica/reclamacoes');
  await expectDecoded(page.getByRole('img', { name: 'Foto da reclamação #7' }));
});

test('gestão: miniatura aparece e amplia', async ({ page, mock }) => {
  mock.get('/admin/complaints/c1', {
    complaint: COMPLAINT,
    authorName: 'Ana',
    unitCode: 'T2-51',
    events: [],
  });
  mockPhoto(mock, '/complaints/c1');
  await page.goto('/admin/reclamacoes/c1');
  await expectOpensLarge(page, 'Foto 1 da reclamação');
});

test('síndica: usa o endpoint dela, e a foto aparece e amplia', async ({ page, mock }) => {
  mock.user({ unitId: undefined, authorities: ['COMPLAINT_RESPOND'] });
  mock.get('/syndic/complaints/c1', COMPLAINT);
  mock.get(/\/api\/complaints\/c1\/photos\//, { code: 'NO_UNIT' }, 403);
  mockPhoto(mock, '/syndic/complaints/c1');
  await page.goto('/sindica/reclamacoes/c1');
  await expectOpensLarge(page, 'Foto 1 da reclamação');
});

test('foto que não carrega mostra aviso e permite tentar de novo', async ({ page, mock }) => {
  mock.get('/complaints/c1', COMPLAINT);
  mock.get(/\/photos\/p1\/file$/, { code: 'NOT_FOUND' }, 404);
  await page.goto('/reclamacoes/c1');
  await expect(page.getByText('Não foi possível carregar a foto')).toBeVisible();
  mockPhoto(mock, '/complaints/c1');
  await page.getByRole('button', { name: /tentar de novo/i }).click();
  await expectDecoded(page.getByRole('img', { name: 'Foto 1 da reclamação' }));
});

test('classificados: foto do anúncio aparece e amplia', async ({ page, mock }) => {
  mock.get('/classifieds/a1', {
    id: 'a1',
    title: 'Bicicleta',
    description: null,
    price: 10,
    contactPhone: null,
    status: 'ACTIVE',
    authorUserId: 'user-2',
    photos: [{ id: 'p1', ordering: 0, contentType: 'image/png' }],
    createdAt: '2026-10-17T12:00:00Z',
  });
  mockPhoto(mock, '/classifieds/a1');
  await page.goto('/classificados/a1');
  await expectOpensLarge(page, /Foto do anúncio/);
});

test('indicações: foto aparece e amplia', async ({ page, mock }) => {
  mock.get('/recommendations/r1/reviews', []);
  mock.get('/recommendations/r1', {
    id: 'r1',
    serviceName: 'Eletricista',
    professionalName: null,
    phone: null,
    status: 'ACTIVE',
    recommendedByUserId: 'user-2',
    isResident: false,
    tags: [],
    openingHours: [],
    photos: [{ id: 'p1', ordering: 0, contentType: 'image/png' }],
    createdAt: '2026-10-17T12:00:00Z',
  });
  mockPhoto(mock, '/recommendations/r1');
  await page.goto('/indicacoes/r1');
  await expectOpensLarge(page, /Foto da indicação/);
});
