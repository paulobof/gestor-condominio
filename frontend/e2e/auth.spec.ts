import { test, expect } from './support/fixtures';

test.describe('Autenticação', () => {
  test('visitante entra direto na home, sem tela de senha', async ({ page, mock }) => {
    mock.user(null); // /auth/refresh falha -> unauthenticated
    await page.goto('/');
    await expect(page).toHaveURL(/\/$/);
    // A home nao vende cadastro: mostra o conteudo. Entrar fica no topo; o resto pede quando precisa.
    await expect(page.getByRole('heading', { name: 'HELBOR TRILOGY HOME' })).toBeVisible();
    await expect(page.getByRole('button', { name: /entrar/i }).first()).toBeVisible();
    await expect(page.getByText('Entrar no sistema')).toHaveCount(0);
    await expect(page.getByRole('link', { name: /criar minha conta/i })).toHaveCount(0);
  });

  test('visitante lê o conteúdo aberto sem conta', async ({ page, mock }) => {
    mock.user(null);
    await page.goto('/indicacoes');
    await expect(page).toHaveURL(/\/indicacoes$/);
    await expect(page.getByRole('button', { name: /entrar/i }).first()).toBeVisible();
  });

  test('mural exige conta: o login vem em popup, sem tirar o visitante do portal', async ({
    page,
    mock,
  }) => {
    mock.user(null);
    await page.goto('/avisos');
    // Nao ha desvio para a tela de senha: volta para a home com o popup de entrada por cima.
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page.getByText('Entrar no sistema')).toHaveCount(0);
  });

  test('área da unidade também pede a conta em popup', async ({ page, mock }) => {
    mock.user(null);
    await page.goto('/minha-unidade/moradores');
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('dialog')).toBeVisible();
  });

  test('link direto para área com conta: ao entrar pelo popup, chega ao destino', async ({
    page,
    mock,
  }) => {
    mock.user(null);
    mock.get('/announcements', { content: [], totalElements: 0, totalPages: 0, number: 0 });
    await page.goto('/avisos?origem=link');
    const popup = page.getByRole('dialog');
    await popup.getByLabel('E-mail', { exact: true }).fill('sindico@example.com');
    await popup.getByLabel('Senha', { exact: true }).fill('senha-correta');
    await popup.getByRole('button', { name: 'Entrar', exact: true }).click();

    await expect(page).toHaveURL(/\/avisos\?origem=link$/);
    await expect(popup).toHaveCount(0);
  });

  test('sair de uma área com conta volta para a home, sem pedir login', async ({ page, mock }) => {
    mock.get('/announcements', { content: [], totalElements: 0, totalPages: 0, number: 0 });
    await page.goto('/avisos');
    await page.getByRole('button', { name: 'Sair' }).click();

    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('button', { name: 'Entrar' })).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('o "Entrar" do topo abre o popup, sem sair da página', async ({ page, mock }) => {
    mock.user(null);
    // Sem isto a lista falha e o aviso de erro cobre o botão "Entrar".
    mock.get('/recommendations', { content: [], totalElements: 0, totalPages: 0, number: 0 });
    mock.get('/tags', []);
    await page.goto('/indicacoes');
    await page
      .getByRole('button', { name: /entrar/i })
      .first()
      .click();

    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(page).toHaveURL(/\/indicacoes$/);
  });

  test('login com credenciais válidas leva à home', async ({ page, mock }) => {
    mock.user(null); // boot deslogado → cai no /login
    mock.loginAs({}); // /auth/login responde 200 com o usuário padrão
    await page.goto('/login');

    await page.getByLabel('E-mail', { exact: true }).fill('sindico@example.com');
    await page.getByLabel('Senha', { exact: true }).fill('senha-correta');
    await page.getByRole('button', { name: 'Entrar', exact: true }).click();

    await page.waitForURL((url) => url.pathname === '/');
    await expect(page.getByText('Entrar no sistema')).toBeHidden();
  });

  test('credenciais inválidas mostram erro e permanecem no /login', async ({ page, mock }) => {
    mock.user(null);
    mock.loginAs(null); // /auth/login → 401
    await page.goto('/login');

    await page.getByLabel('E-mail', { exact: true }).fill('sindico@example.com');
    await page.getByLabel('Senha', { exact: true }).fill('senha-errada');
    await page.getByRole('button', { name: 'Entrar', exact: true }).click();

    await expect(page.getByText(/inválidos|não ativo/i)).toBeVisible();
    await expect(page).toHaveURL(/\/login$/);
  });

  test('"Permanecer conectado" vem desmarcado e a escolha vai no login (página)', async ({
    page,
    mock,
  }) => {
    mock.user(null);
    mock.loginAs({});
    await page.goto('/login');

    const remember = page.getByRole('checkbox', { name: 'Permanecer conectado' });
    await expect(remember).not.toBeChecked();
    await remember.check();
    await page.getByLabel('E-mail', { exact: true }).fill('sindico@example.com');
    await page.getByLabel('Senha', { exact: true }).fill('senha-correta');
    const request = page.waitForRequest('**/api/auth/login');
    await page.getByRole('button', { name: 'Entrar', exact: true }).click();

    expect((await request).postDataJSON()).toMatchObject({ rememberMe: true });
  });

  test('popup de login também oferece "Permanecer conectado"', async ({ page, mock }) => {
    mock.user(null);
    mock.loginAs({});
    await page.goto('/indicacoes');
    await page
      .getByRole('button', { name: /entrar/i })
      .first()
      .click();

    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('checkbox', { name: 'Permanecer conectado' })).not.toBeChecked();
    await dialog.getByLabel('E-mail', { exact: true }).fill('sindico@example.com');
    await dialog.getByLabel('Senha', { exact: true }).fill('senha-correta');
    const request = page.waitForRequest('**/api/auth/login');
    await dialog.getByRole('button', { name: 'Entrar', exact: true }).click();

    expect((await request).postDataJSON()).toMatchObject({ rememberMe: false });
  });
});
