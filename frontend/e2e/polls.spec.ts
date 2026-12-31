import { test, expect } from './support/fixtures';

const POLL = {
  id: 'p1',
  title: 'Qual cor para a nova pintura do hall?',
  status: 'OPEN',
  closesAt: '2099-01-20T21:00:00Z',
  options: [
    { id: 'a', label: 'Areia' },
    { id: 'b', label: 'Cinza claro' },
  ],
  participation: { canVote: true, unitVoted: false, votedByMe: false },
};
const VOTED = {
  ...POLL,
  participation: { canVote: true, unitVoted: true, votedByMe: true },
  myOptionId: 'b',
};
const page0 = (content: unknown[]) => ({
  content,
  totalElements: content.length,
  totalPages: 1,
  number: 0,
});

test.describe('Enquetes', () => {
  test('morador vota pelo menu, no celular, e depois vê o resultado', async ({ page, mock }) => {
    mock.user({ authorities: [] });
    mock.get('/polls', page0([{ ...POLL, description: null, closedAt: null }]));
    mock.get('/polls/p1', POLL);
    mock.put('/polls/p1/vote', VOTED);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await page.getByRole('button', { name: 'Abrir menu' }).click();
    const menu = page.getByRole('dialog', { name: 'Menu' });
    await expect(menu.getByRole('link', { name: 'Gestão de enquetes' })).toHaveCount(0);
    await menu.getByRole('link', { name: 'Enquetes', exact: true }).click();
    await page.getByRole('link', { name: /Qual cor/ }).click();

    await page.getByText('Cinza claro').click();
    const sent = page.waitForRequest((r) => r.method() === 'PUT');
    await page.getByRole('button', { name: 'Confirmar voto' }).click();
    expect((await sent).postDataJSON()).toEqual({ optionId: 'b', replace: false });
    await expect(page.getByText('Seu voto está registrado')).toBeVisible();
    await expect(page.getByText('%')).toHaveCount(0);

    mock.get('/polls/p1', {
      ...VOTED,
      status: 'CLOSED',
      closedAt: '2027-01-20T21:00:00Z',
      participatingUnits: 4,
      options: [
        { id: 'a', label: 'Areia', votes: 1, percent: 25 },
        { id: 'b', label: 'Cinza claro', votes: 3, percent: 75 },
      ],
    });
    await page.reload();
    await expect(page.getByText('4 unidades participaram.')).toBeVisible();
    await expect(page.getByText('75%')).toBeVisible();
  });

  test('visitante vê o cadeado e o pedido de login', async ({ page, mock }) => {
    mock.user(null);
    await page.goto('/');
    await page
      .getByRole('navigation', { name: 'Áreas do portal' })
      .getByRole('button', { name: /Enquetes/ })
      .click();
    await expect(page.getByText('Enquetes é para quem tem conta.')).toBeVisible();
  });

  test('gestão cria o rascunho, abre e encerra', async ({ page, mock }) => {
    const admin = {
      ...POLL,
      description: null,
      createdAt: '2027-01-01T12:00:00Z',
      openedAt: null as string | null,
      closedAt: null as string | null,
      status: 'DRAFT',
      participatingUnits: 0,
    };
    const open = { ...admin, status: 'OPEN', openedAt: '2027-01-02T12:00:00Z' };
    mock.user({ authorities: ['POLL_MANAGE'] });
    mock.get('/admin/polls', page0([]));
    mock.post('/admin/polls', admin, 201);
    mock.get('/admin/polls/p1', admin);
    mock.post('/admin/polls/p1/open', { ...open, participatingUnits: 2 });
    mock.post('/admin/polls/p1/close', {
      ...open,
      status: 'CLOSED',
      closedAt: '2027-01-03T12:00:00Z',
      participatingUnits: 2,
      options: [
        { id: 'a', label: 'Areia', votes: 2, percent: 100 },
        { id: 'b', label: 'Cinza claro', votes: 0, percent: 0 },
      ],
    });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/admin/enquetes');
    await page.getByRole('link', { name: 'Nova enquete' }).click();
    await page.getByLabel('Pergunta').fill(POLL.title);
    await page.getByLabel('Opção 1').fill('Areia');
    await page.getByLabel('Opção 2').fill('Cinza claro');
    await page.getByLabel(/^Encerramento/).fill('2099-01-20T18:00');
    await page.getByRole('button', { name: 'Salvar rascunho' }).click();

    await page.getByRole('button', { name: 'Abrir votação' }).click();
    await page.getByRole('button', { name: 'Abrir agora' }).click();
    await expect(page.getByText('2 unidades votaram até agora')).toBeVisible();
    await expect(page.getByText('%')).toHaveCount(0);

    await page.getByRole('button', { name: 'Encerrar agora' }).click();
    await page.getByRole('button', { name: 'Encerrar e divulgar' }).click();
    await expect(page.getByText('100%')).toBeVisible();
  });
});
