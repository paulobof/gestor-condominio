import { test, expect, type Page } from './support/fixtures';

/**
 * Biometria com o autenticador virtual do Chromium (CDP): o navegador executa o WebAuthn de verdade
 * — só a API é mockada, então a verificação criptográfica do servidor não é exercitada aqui.
 */
async function addVirtualAuthenticator(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('WebAuthn.enable');
  await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: {
      protocol: 'ctap2',
      transport: 'internal',
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
}

const CHALLENGE = 'ZGVzYWZpby1kZS10ZXN0ZS1kZS0zMi1ieXRlcy0hIQ';
const USER_HANDLE = 'AAAAAAAAAAAAAAAAAAAAAQ';

const CREATE_OPTIONS = {
  requestId: 'req-cadastro',
  publicKey: {
    rp: { id: 'localhost', name: 'HELBOR TRILOGY HOME' },
    user: { id: USER_HANDLE, name: 'sindico@example.com', displayName: 'Síndico de Teste' },
    challenge: CHALLENGE,
    pubKeyCredParams: [{ type: 'public-key', alg: -7 }],
    excludeCredentials: [],
    attestation: 'none',
    authenticatorSelection: {
      authenticatorAttachment: 'platform',
      residentKey: 'required',
      requireResidentKey: true,
      userVerification: 'required',
    },
  },
};

const GET_OPTIONS = {
  requestId: 'req-login',
  publicKey: { challenge: CHALLENGE, rpId: 'localhost', userVerification: 'required' },
};

test.describe('Entrar com biometria', () => {
  test.beforeEach(({ mock }) => {
    mock.get('/users/me/profile', {
      fullName: 'Síndico de Teste',
      greetingName: 'Síndico',
      phone: null,
      email: 'sindico@example.com',
    });
    mock.get('/users/me/passkeys', []);
    mock.post('/users/me/passkeys/options', CREATE_OPTIONS);
    mock.post(
      '/users/me/passkeys',
      {
        id: 'pk-1',
        deviceName: 'Meu celular',
        createdAt: '2026-12-30T12:00:00Z',
        lastUsedAt: null,
      },
      201
    );
    mock.post('/auth/login/passkey/options', GET_OPTIONS);
    mock.post('/auth/login/passkey', {
      accessToken: 'e2e-access-token',
      user: {
        id: 'user-1',
        fullName: 'Síndico de Teste',
        greetingName: 'Síndico',
        email: 'sindico@example.com',
        unitId: 'unit-1',
        isUnitMaster: true,
        roles: [],
        authorities: [],
        mustChangePassword: false,
      },
    });
  });

  async function registerDevice(page: Page) {
    await page.goto('/meu-cadastro');
    await page.getByRole('button', { name: 'Cadastrar este aparelho' }).click();
    await page.getByLabel('Nome do aparelho').fill('Meu celular');
    await page.getByLabel('Confirme sua senha', { exact: true }).fill('senha-correta');
    const finish = page.waitForRequest(
      (r) => r.method() === 'POST' && r.url().endsWith('/api/users/me/passkeys')
    );
    await page.getByRole('button', { name: 'Continuar' }).click();
    const body = (await finish).postDataJSON();
    await expect(page.getByRole('listitem').filter({ hasText: 'Meu celular' })).toBeVisible();
    return body;
  }

  test('cadastra em Meu cadastro e entra pela página, sem e-mail', async ({ page, mock }) => {
    await addVirtualAuthenticator(page);
    const registration = await registerDevice(page);
    expect(registration).toMatchObject({ requestId: 'req-cadastro', deviceName: 'Meu celular' });
    expect(registration.credential.response.attestationObject).toBeTruthy();

    mock.user(null);
    await page.goto('/login');
    await page.getByRole('checkbox', { name: 'Permanecer conectado' }).check();
    const finish = page.waitForRequest('**/api/auth/login/passkey');
    await page.getByRole('button', { name: 'Entrar com biometria' }).click();
    const login = (await finish).postDataJSON();

    expect(login).toMatchObject({ requestId: 'req-login', rememberMe: true });
    expect(login.credential.id).toBe(registration.credential.id);
    expect(login.credential.response.userHandle).toBe(USER_HANDLE);
    await page.waitForURL((url) => url.pathname === '/');
  });

  test('entra pelo popup, sem sair da página', async ({ page, mock }) => {
    await addVirtualAuthenticator(page);
    await registerDevice(page);

    mock.user(null);
    await page.goto('/indicacoes');
    await page
      .getByRole('button', { name: /entrar/i })
      .first()
      .click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Entrar com biometria' }).click();

    await expect(dialog).toBeHidden();
    await expect(page).toHaveURL(/\/indicacoes$/);
  });

  test('sem biometria no aparelho, o botão não aparece e a senha segue funcionando', async ({
    page,
    mock,
  }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, 'PublicKeyCredential', { value: undefined });
    });
    mock.user(null);
    await page.goto('/login');
    await page.getByLabel('E-mail', { exact: true }).fill('sindico@example.com');
    await page.getByLabel('Senha', { exact: true }).fill('senha-correta');
    await expect(page.getByRole('button', { name: 'Entrar com biometria' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Entrar', exact: true }).click();
    await page.waitForURL((url) => url.pathname === '/');
  });

  test('após entrar com senha, oferece a ativação uma vez e leva a Meu cadastro', async ({
    page,
    mock,
  }) => {
    await addVirtualAuthenticator(page);
    mock.user(null);
    await page.goto('/login');
    await expect(page.getByRole('button', { name: 'Entrar com biometria' })).toBeVisible();
    await page.getByLabel('E-mail', { exact: true }).fill('sindico@example.com');
    await page.getByLabel('Senha', { exact: true }).fill('senha-correta');
    await page.getByRole('button', { name: 'Entrar', exact: true }).click();

    await page.getByRole('button', { name: 'Ativar' }).click();
    await expect(page).toHaveURL(/\/meu-cadastro#biometria$/);
    await expect(page.getByRole('button', { name: 'Cadastrar este aparelho' })).toBeInViewport();
  });
});
