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

  test('gestão encaminha por e-mail e define prazo; mural mostra o prazo', async ({
    page,
    mock,
    context,
  }) => {
    // Nunca sai para o Google de verdade.
    await context.route('https://mail.google.com/**', (route) =>
      route.fulfill({ contentType: 'text/html', body: '<title>Gmail</title>' })
    );
    const ready = {
      ...COMPLAINT,
      status: 'READY',
      editable: false,
      photos: [{ id: 'p1', ordering: 0, contentType: 'image/png' }],
    };
    mock.get('/complaints/c1/photos/p1/file', Buffer.from('foto'));
    mock.get('/admin/complaints/syndic/email', { to: null, cc: [] });
    mock.put('/admin/complaints/syndic/email', {
      to: 'sindica@example.com',
      cc: ['conselho@example.com'],
    });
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
      email: { subject: 'Reclamações — lote', body: 'Olá,\n\nPortão A&B + trilho: não fecha' },
    });
    mock.post('/admin/complaints/syndic/email/confirm-batch', {
      id: 'b1',
      sentAt: '2026-10-17T12:00:00Z',
      sentByName: 'Síndico de Teste',
      complaintCount: 1,
      renderedText: 'x',
      channel: 'EMAIL',
    });

    await page.goto('/admin/reclamacoes/encaminhar');
    await expect(page.getByRole('checkbox', { name: /Selecionar #123/ })).toBeChecked();
    await page.getByRole('button', { name: 'Preparar e-mail' }).click();
    await expect(page.getByLabel('Texto do e-mail')).toHaveValue(/Portão A&B/);
    // Sem número nem síndica no app: nada de WhatsApp. Sem destinatário: ensina a cadastrar.
    await expect(page.getByRole('button', { name: /WhatsApp/ })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Abrir no e-mail' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Cadastrar e-mails' }).click();
    await page.getByLabel('E-mail da síndica ou administração').fill('sindica@example.com');
    await page.getByLabel(/E-mails do conselho/).fill('conselho@example.com');
    await page.getByRole('button', { name: 'Salvar e-mails' }).click();

    await expect(page.getByRole('link', { name: 'Abrir no e-mail' })).toHaveAttribute(
      'href',
      /^mailto:sindica@example\.com\?cc=conselho@example\.com&subject=.*A%26B%20%2B%20trilho/
    );
    const popup = page.waitForEvent('popup');
    await page.getByRole('link', { name: 'Abrir no Gmail' }).click();
    const gmail = new URL((await popup).url());
    expect(gmail.searchParams.get('to')).toBe('sindica@example.com');
    expect(gmail.searchParams.get('cc')).toBe('conselho@example.com');
    expect(gmail.searchParams.get('body')).toBe('Olá,\n\nPortão A&B + trilho: não fecha');

    const photo = page.waitForEvent('download');
    await page.getByRole('button', { name: '#123: 1 foto' }).click();
    expect((await photo).suggestedFilename()).toBe('reclamacao-123-foto-1.png');

    await page.getByRole('button', { name: 'Já enviei, marcar como encaminhadas' }).click();
    const batch = page.waitForRequest(
      (r) => r.method() === 'POST' && r.url().endsWith('/syndic/email/confirm-batch')
    );
    await page.getByRole('button', { name: 'Sim, já enviei' }).click();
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
    await expect(page.getByRole('cell', { name: '30/11/2026' })).toBeVisible();
  });

  test('cobra a síndica por e-mail em lote, no celular, só depois de confirmar', async ({
    page,
    mock,
  }) => {
    const forwarded = { ...COMPLAINT, status: 'FORWARDED', editable: false };
    mock.get('/admin/complaints', {
      content: [{ complaint: forwarded }],
      totalElements: 1,
      totalPages: 1,
      number: 0,
    });
    mock.get('/admin/complaints/syndic/email', { to: 'sindica@example.com', cc: [] });
    mock.post('/admin/complaints/syndic/email/charge-preview', {
      subject: 'Retorno pendente',
      body: 'Texto longo. '.repeat(400),
    });
    mock.post('/admin/complaints/syndic/email/confirm-charge', {
      count: 1,
      chargedAt: '2026-12-31T12:00:00Z',
    });
    await page.setViewportSize({ width: 360, height: 780 });
    await page.goto('/admin/reclamacoes?aba=forwarded');
    await page.getByRole('button', { name: 'Cobrar síndica (1)' }).click();
    // Não cabe no mailto: vai sem texto e a tela diz o que fazer.
    await expect(page.getByText('Texto longo.', { exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Abrir no e-mail' })).not.toHaveAttribute(
      'href',
      /body=/
    );
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
    ).toBe(true);
    const charge = page.waitForRequest((r) => r.url().endsWith('/syndic/email/confirm-charge'));
    await page.getByRole('button', { name: 'Já enviei, registrar cobrança' }).click();
    expect((await charge).postDataJSON().ids).toEqual(['c1']);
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
    await page.getByRole('link', { name: 'Preparar e-mail' }).click();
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
    await expect(row).toContainText('10/02/2099');
    // Com o menu lateral aberto, a tabela cabe sem rolagem horizontal.
    const overflow = await page.locator('main').evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    // Tela maior ganha as colunas secundárias.
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(row).toContainText('20/10/2026'); // enviada à síndica, no fuso de São Paulo
    // A linha inteira abre o detalhe, e "Voltar" devolve à mesma aba.
    await row.getByText(COMPLAINT.description).click();
    await expect(page).toHaveURL(/\/reclamacoes\/c1$/);
    await page.getByRole('link', { name: 'Voltar' }).click();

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
