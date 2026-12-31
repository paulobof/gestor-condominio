import { test, expect } from './support/fixtures';

const CATALOG = {
  types: [
    {
      id: 't1',
      name: 'Manutenção',
      active: true,
      sortOrder: 1,
      subtypes: [{ id: 's1', name: 'Pintura', active: true, sortOrder: 1 }],
    },
  ],
  locations: [{ id: 'l1', name: 'Torre 2', active: true, sortOrder: 1 }],
};

const COMPLAINT = {
  id: 'c1',
  code: 123,
  typeId: 't1',
  typeName: 'Manutenção',
  subtypeId: 's1',
  subtypeName: 'Pintura',
  locationId: 'l1',
  locationName: 'Torre 2',
  locationDetail: 'hall',
  description: 'Parede descascando no hall',
  status: 'OPEN',
  dueDate: null,
  rejectionReason: null,
  resolutionNote: null,
  createdAt: '2026-10-17T12:00:00Z',
  forwardedAt: null,
  resolvedAt: null,
  editable: true,
  photos: [],
  syndicResponse: null,
  syndicResponseAt: null,
};

test.describe('Reclamações', () => {
  test.beforeEach(async ({ mock }) => {
    mock.get('/complaints/catalog', CATALOG);
  });

  test('morador registra reclamação com foto', async ({ page, mock }) => {
    mock.post('/complaints', COMPLAINT);
    mock.post('/complaints/c1/photos', { id: 'p1', ordering: 0, contentType: 'image/png' });
    mock.get('/complaints/c1', COMPLAINT);
    mock.get(/\/complaints\/c1\/photos\/p1\/url$/, { url: 'about:blank' });

    await page.goto('/reclamacoes/nova');
    await page.getByLabel('Tipo', { exact: true }).selectOption('t1');
    await page.getByLabel('Subtipo').selectOption('s1');
    await page.getByLabel('Local', { exact: true }).selectOption('l1');
    await page.getByLabel('Descrição').fill('Parede descascando no hall');
    await page.getByLabel('Adicionar foto').setInputFiles({
      name: 'parede.png',
      mimeType: 'image/png',
      // PNG 1x1
      buffer: Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
        'base64'
      ),
    });

    // a compressão é assíncrona: espera a miniatura antes de enviar
    await expect(page.getByAltText('Foto 1')).toBeVisible();

    const created = page.waitForRequest(
      (r) => r.method() === 'POST' && new URL(r.url()).pathname === '/api/complaints'
    );
    const uploaded = page.waitForRequest(
      (r) => r.method() === 'POST' && r.url().endsWith('/api/complaints/c1/photos')
    );
    await page.getByRole('button', { name: 'Enviar reclamação' }).click();
    expect((await created).postDataJSON()).toMatchObject({
      typeId: 't1',
      subtypeId: 's1',
      locationId: 'l1',
    });
    await uploaded;
    await expect(page).toHaveURL(/\/reclamacoes\/c1$/);
    await expect(page.getByText('Parede descascando no hall')).toBeVisible();
  });

  test('admin encaminha lote e define prazo; mural mostra o prazo', async ({ page, mock }) => {
    const ready = { ...COMPLAINT, status: 'READY', editable: false };
    mock.get('/admin/complaints', {
      content: [{ complaint: ready, authorName: 'Ana', unitCode: 'T2-51' }],
      totalElements: 1,
      totalPages: 1,
      number: 0,
    });
    mock.get('/admin/complaints/batches', []);
    mock.get('/admin/complaints/syndic/contact', {
      source: 'NONE',
      available: false,
      maskedPhone: null,
      configuredPhone: null,
    });
    mock.post('/admin/complaints/batches/preview', {
      text: 'Reclamações — HELBOR TRILOGY HOME\nLote de 17/10/2026 (1 reclamação)',
      count: 1,
    });
    mock.post('/admin/complaints/batches', {
      id: 'b1',
      sentAt: '2026-10-17T12:00:00Z',
      sentByName: 'Síndico de Teste',
      complaintCount: 1,
      renderedText: 'x',
    });

    await page.goto('/admin/reclamacoes/encaminhar');
    await expect(page.getByRole('checkbox')).toBeChecked();
    await page.getByRole('button', { name: 'Gerar texto' }).click();
    await expect(page.getByLabel('Texto do lote')).toHaveValue(/Lote de 17\/10\/2026/);
    // Sem destino da síndica: o envio por WhatsApp fica desabilitado; confirma o envio manual.
    await expect(page.getByRole('button', { name: 'Enviar para a síndica' })).toBeDisabled();
    await page.getByRole('button', { name: 'Já enviei por fora: confirmar' }).click();
    const batch = page.waitForRequest(
      (r) => r.method() === 'POST' && r.url().endsWith('/api/admin/complaints/batches')
    );
    await page.getByRole('button', { name: /sim, marcar como encaminhadas/i }).click();
    expect((await batch).postDataJSON()).toEqual({
      ids: ['c1'],
      expectedText: 'Reclamações — HELBOR TRILOGY HOME\nLote de 17/10/2026 (1 reclamação)',
    });

    const forwarded = { ...ready, status: 'FORWARDED', forwardedAt: '2026-10-17T12:00:00Z' };
    mock.get('/admin/complaints/c1', {
      complaint: forwarded,
      authorName: 'Ana',
      unitCode: 'T2-51',
      events: [],
    });
    mock.put('/admin/complaints/c1/due-date', {
      complaint: { ...forwarded, dueDate: '2026-11-30' },
      authorName: 'Ana',
      unitCode: 'T2-51',
      events: [],
    });
    await page.goto('/admin/reclamacoes/c1');
    await page.getByLabel('Prazo informado pela síndica').fill('2026-11-30');
    await page.getByRole('button', { name: 'Salvar prazo' }).click();
    await expect(
      page.getByRole('list', { name: 'Andamento' }).getByText('30/11/2026', { exact: true })
    ).toBeVisible();

    mock.get(/\/complaints\/board$/, {
      content: [{ ...forwarded, dueDate: '2026-11-30' }],
      totalElements: 1,
      totalPages: 1,
      number: 0,
    });
    await page.goto('/reclamacoes');
    await expect(page.getByText('Prazo: 30/11/2026')).toBeVisible();
  });

  test('aceita aparece no mural e na aba Aceitas da gestão, e cabe em 360px', async ({
    page,
    mock,
  }) => {
    const ready = { ...COMPLAINT, status: 'READY', editable: false };
    const pageOf = (content: unknown[]) => ({
      content,
      totalElements: content.length,
      totalPages: 1,
      number: 0,
    });
    const label = 'Aceita – aguardando envio à síndica';
    const noSideScroll = () =>
      page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
    mock.get(/\/complaints\/board$/, pageOf([ready]));
    mock.get('/admin/complaints', pageOf([{ complaint: ready, authorName: null, unitCode: null }]));

    await page.setViewportSize({ width: 360, height: 780 });
    await page.goto('/reclamacoes');
    await expect(page.getByRole('link', { name: /#123/ }).getByText(label)).toBeVisible();
    expect(await noSideScroll()).toBe(true);
    const filtered = page.waitForRequest((r) => r.url().includes('status=READY'));
    await page.getByLabel('Status').selectOption({ label });
    await filtered;

    await page.goto('/admin/reclamacoes');
    await page.getByRole('tab', { name: 'Aceitas' }).click();
    await expect(page.getByRole('link', { name: /#123/ }).getByText(label)).toBeVisible();
    expect(await noSideScroll()).toBe(true);
    await page.getByRole('link', { name: 'Enviar para a síndica' }).click();
    await expect(page).toHaveURL(/\/admin\/reclamacoes\/encaminhar$/);
  });

  test('datas do andamento: tabela no computador, cards no celular', async ({ page, mock }) => {
    const mine = {
      ...COMPLAINT,
      status: 'FORWARDED',
      editable: false,
      mine: true,
      dueDate: '2099-02-10',
      progress: {
        reopenedAt: null,
        receivedAt: '2026-10-18T12:00:00Z',
        acceptedAt: '2026-10-19T12:00:00Z',
        forwardedAt: '2026-10-21T01:30:00Z',
        closedAt: null,
      },
    };
    mock.get(/\/complaints\/mine$/, [mine]);
    mock.get('/complaints/c1', mine);

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/reclamacoes?aba=minhas');
    const row = page.getByRole('table', { name: 'Minhas reclamações' }).getByRole('row').nth(1);
    await expect(row).toContainText('17/10/2026');
    await expect(row).toContainText('Enviada para a síndica');
    await expect(row).toContainText('10/02/2099');

    await page.setViewportSize({ width: 360, height: 780 });
    await expect(page.getByRole('table')).toHaveCount(0);
    await page.getByRole('link', { name: /#123/ }).click();
    const steps = page.getByRole('list', { name: 'Andamento' }).getByRole('listitem');
    await expect(steps).toHaveText([
      /Enviada.*17\/10\/2026/,
      /Recebida pela gestão.*18\/10\/2026/,
      /Aceita pela gestão.*19\/10\/2026/,
      /Enviada para a síndica.*20\/10\/2026 às 22:30/,
      /Prazo de conclusão.*10\/02\/2099/,
      /Conclusão.*Pendente/,
    ]);
    // Voltar leva à aba de onde a pessoa saiu.
    await page.getByRole('link', { name: 'Voltar' }).click();
    await expect(page.getByRole('tab', { name: 'Minhas reclamações' })).toHaveAttribute(
      'aria-selected',
      'true'
    );
  });

  test('endereço antigo /chamados redireciona para /reclamacoes', async ({ page, mock }) => {
    mock.get('/complaints/c1', COMPLAINT);

    await page.goto('/chamados/c1');
    await expect(page).toHaveURL(/\/reclamacoes\/c1$/);
    await expect(page.getByText('Parede descascando no hall')).toBeVisible();
  });
});
