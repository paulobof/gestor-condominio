import { test, expect } from './support/fixtures';

const AREAS = ['CONCIERGE', 'CLEANING', 'MAINTENANCE', 'ADMINISTRATION', 'COUNCIL', 'SYNDIC'];
const MINE = {
  hasUnit: true,
  areas: AREAS.map((area) => ({ area, canRate: true, availableFrom: null, mine: null })),
};

test.describe('Avaliação NPS', () => {
  test('celular: avalia a portaria, confirma e vê quando poderá alterar', async ({
    page,
    mock,
  }) => {
    mock.get('/nps/mine', MINE);
    mock.post(
      '/nps/ratings',
      {
        area: 'CONCIERGE',
        canRate: false,
        availableFrom: '2027-03-31',
        mine: { score: 10, comment: 'Sempre atenciosos' },
      },
      201
    );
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
    await card.getByRole('button', { name: 'Enviar avaliação' }).click();
    await expect(card.getByText('daqui a 3 meses')).toBeVisible();

    const sent = page.waitForRequest((r) => r.url().endsWith('/api/nps/ratings'));
    await card.getByRole('button', { name: 'Confirmar envio' }).click();
    expect((await sent).postDataJSON()).toEqual({
      area: 'CONCIERGE',
      score: 10,
      comment: 'Sempre atenciosos',
    });
    await expect(card.getByText('Você poderá alterar a partir de 31/03/2027.')).toBeVisible();
    await expect(card.getByRole('radio')).toHaveCount(0);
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
    await expect(page.getByRole('region', { name: 'Portaria' })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Comentários' })).toHaveCount(0);

    mock.user({ authorities: ['NPS_COMMENT_VIEW'] });
    await page.goto('/avaliacao?aba=comentarios');
    await expect(page.getByText('Hall sujo')).toBeVisible();
    await page.getByLabel('Área').selectOption({ label: 'Síndica' });
    await expect(page.getByText('Boa gestão')).toBeVisible();
    await expect(page.getByText('Hall sujo')).toHaveCount(0);
  });
});
