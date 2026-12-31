import { test, expect } from './support/fixtures';

const AREAS = ['CONCIERGE', 'CLEANING', 'MAINTENANCE', 'ADMINISTRATION', 'COUNCIL', 'SYNDIC'];
const MINE = {
  hasUnit: true,
  areas: AREAS.map((area) => ({ area, canRate: true, availableFrom: null, mine: null })),
};

test.describe('Avaliação NPS', () => {
  test('celular: avalia duas áreas, confirma uma vez e vê quando poderá alterar', async ({
    page,
    mock,
  }) => {
    mock.get('/nps/mine', MINE);
    mock.put('/nps/ratings', {
      hasUnit: true,
      areas: MINE.areas.map((a) =>
        a.area === 'CONCIERGE'
          ? {
              ...a,
              canRate: false,
              availableFrom: '2027-03-31',
              mine: { score: 10, comment: 'Sempre atenciosos' },
            }
          : a.area === 'SYNDIC'
            ? {
                ...a,
                canRate: false,
                availableFrom: '2027-03-31',
                mine: { score: 6, comment: null },
              }
            : a
      ),
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await page.getByRole('link', { name: /^Avaliação/ }).click();
    await expect(page).toHaveURL(/\/avaliacao$/);

    const card = page.getByRole('region', { name: 'Portaria' });
    const ten = card.getByRole('radio', { name: '10' });
    const box = await ten.boundingBox();
    expect(box!.width).toBeGreaterThanOrEqual(44);
    expect(box!.height).toBeGreaterThanOrEqual(44);
    await ten.check();
    await card.getByLabel('Comentário (opcional)').fill('Sempre atenciosos');
    await page.getByRole('region', { name: 'Síndica' }).getByRole('radio', { name: '6' }).check();
    await expect(page.getByText('2 de 6 áreas preenchidas')).toBeVisible();

    const submit = page.getByRole('button', { name: 'Enviar avaliação' });
    await expect(submit).toBeInViewport();
    await submit.click();
    await expect(page.getByText(/daqui a 3 meses/)).toBeVisible();

    const sent = page.waitForRequest(
      (r) => r.url().endsWith('/api/nps/ratings') && r.method() === 'PUT'
    );
    await page.getByRole('button', { name: 'Confirmar envio' }).click();
    expect((await sent).postDataJSON()).toEqual({
      ratings: [
        { area: 'CONCIERGE', score: 10, comment: 'Sempre atenciosos' },
        { area: 'SYNDIC', score: 6, comment: null },
      ],
    });
    await expect(card.getByText('Você poderá alterar a partir de 31/03/2027.')).toBeVisible();
    await expect(card.getByRole('radio')).toHaveCount(0);
  });

  test('computador: uma linha por área, nota em linha e botão de enviar sempre visível', async ({
    page,
    mock,
  }) => {
    mock.get('/nps/mine', {
      hasUnit: true,
      areas: MINE.areas.map((a) =>
        a.area === 'COUNCIL'
          ? { ...a, canRate: false, availableFrom: '2027-02-10', mine: { score: 8, comment: 'Ok' } }
          : a
      ),
    });
    mock.put('/nps/ratings', MINE);
    await page.setViewportSize({ width: 1440, height: 700 });
    await page.goto('/avaliacao');

    const table = page.getByRole('table', { name: 'Avaliação das áreas' });
    await expect(table.getByRole('row')).toHaveCount(7);
    const council = table.getByRole('row', { name: /^Conselho/ });
    await expect(council.getByText('Você poderá alterar a partir de 10/02/2027.')).toBeVisible();
    await expect(council.getByRole('radio')).toHaveCount(0);

    const maintenance = table.getByRole('row', { name: /^Manutenção/ });
    const zero = await maintenance.getByRole('radio', { name: '0', exact: true }).boundingBox();
    const ten = await maintenance.getByRole('radio', { name: '10' }).boundingBox();
    expect(Math.abs(zero!.y - ten!.y)).toBeLessThan(2);
    await maintenance.getByRole('radio', { name: '9' }).check();
    await maintenance.getByLabel(/Comentário/).fill('Rápidos');
    await expect(page.getByText('1 de 5 áreas preenchidas')).toBeVisible();

    const submit = page.getByRole('button', { name: 'Enviar avaliação' });
    await expect(submit).toBeInViewport();
    await submit.click();
    const sent = page.waitForRequest(
      (r) => r.url().endsWith('/api/nps/ratings') && r.method() === 'PUT'
    );
    await page.getByRole('button', { name: 'Confirmar envio' }).click();
    expect((await sent).postDataJSON()).toEqual({
      ratings: [{ area: 'MAINTENANCE', score: 9, comment: 'Rápidos' }],
    });
  });

  test('visitante: cadeado na Home pede login e leva à Avaliação', async ({ page, mock }) => {
    mock.user(null);
    mock.get('/nps/mine', MINE);
    await page.goto('/');
    await page
      .getByRole('main')
      .getByRole('button', { name: /Avaliação/ })
      .click();
    const dialog = page.getByRole('dialog', { name: 'Entrar' });
    await expect(dialog.getByText('Avaliação é para quem tem conta.')).toBeVisible();
    await dialog.getByLabel('E-mail', { exact: true }).fill('ana@example.com');
    await dialog.getByLabel('Senha', { exact: true }).fill('Senha@123');
    await dialog.getByRole('button', { name: 'Entrar', exact: true }).click();
    await expect(page).toHaveURL(/\/avaliacao$/);
  });

  test('gestão lê e filtra os comentários; sem a permission a aba não existe', async ({
    page,
    mock,
  }) => {
    mock.get('/nps/mine', MINE);
    mock.get('/nps/comments', [
      { area: 'CLEANING', month: '2026-12', group: 'DETRACTOR', comment: 'Hall sujo' },
      { area: 'SYNDIC', month: '2026-11', group: 'PROMOTER', comment: 'Boa gestão' },
    ]);
    await page.goto('/avaliacao?aba=comentarios');
    await expect(page.getByRole('table', { name: 'Avaliação das áreas' })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Comentários' })).toHaveCount(0);

    mock.user({ authorities: ['NPS_COMMENT_VIEW'] });
    await page.goto('/avaliacao?aba=comentarios');
    await expect(page.getByText('Hall sujo')).toBeVisible();
    await page.getByLabel('Área').selectOption({ label: 'Síndica' });
    await expect(page.getByText('Boa gestão')).toBeVisible();
    await expect(page.getByText('Hall sujo')).toHaveCount(0);
  });
});
