import { test, expect } from './support/fixtures';

const CATALOG = {
  types: [
    { id: 't1', name: 'Manutenção', active: true, sortOrder: 1, showOnBoard: true, subtypes: [] },
  ],
  locations: [{ id: 'l1', name: 'Torre 2', active: true, sortOrder: 1 }],
};

test.describe('Menu lateral', () => {
  test('mobile: Catálogo expande sem fechar o menu; o subitem abre a parte certa', async ({
    page,
    mock,
  }) => {
    mock.get('/admin/complaint-catalog', CATALOG);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await page.getByRole('button', { name: 'Abrir menu' }).click();

    const drawer = page.getByRole('dialog', { name: 'Menu' });
    await drawer.getByRole('button', { name: 'Catálogo' }).click();
    await expect(drawer).toBeVisible();
    await drawer.getByRole('link', { name: 'Locais de reclamação' }).click();

    await expect(page).toHaveURL(/\/admin\/reclamacoes\/catalogo\/locais$/);
    await expect(drawer).toBeHidden();
    await expect(page.getByText('Torre 2')).toBeVisible();
    await expect(page.getByText('Manutenção')).toHaveCount(0);

    // reaberto na rota do subitem, o Catálogo já vem expandido e só ele fica ativo
    await page.getByRole('button', { name: 'Abrir menu' }).click();
    await expect(drawer.locator('[aria-current="page"]')).toHaveText(['Locais de reclamação']);
  });

  test('endereço antigo do catálogo continua abrindo os tipos', async ({ page, mock }) => {
    mock.get('/admin/complaint-catalog', CATALOG);
    await page.goto('/admin/chamados/catalogo');
    await expect(page).toHaveURL(/\/admin\/reclamacoes\/catalogo$/);
    await expect(page.getByText('Manutenção')).toBeVisible();
    await page.getByRole('link', { name: 'Locais', exact: true }).click();
    await expect(page.getByText('Torre 2')).toBeVisible();
  });
});
