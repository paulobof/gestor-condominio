import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { stubScreen } from '@/test-screen';

vi.mock('../api/accessApi', () => ({
  listUsers: vi.fn(),
  listRoles: vi.fn(),
  getUserRoleIds: vi.fn(),
  assignRole: vi.fn(),
  removeRole: vi.fn(),
  getCreatableRoles: vi.fn(),
  createUser: vi.fn(),
  deleteUser: vi.fn(),
  lookupUnit: vi.fn(),
  getUser: vi.fn(),
  updateUser: vi.fn(),
  resendUserInvite: vi.fn(),
}));
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock('@/features/auth/useAuth', () => ({ useAuth: vi.fn() }));

import { AccessManagementPage } from './AccessManagementPage';
import {
  listUsers,
  listRoles,
  getUserRoleIds,
  assignRole,
  removeRole,
  getCreatableRoles,
  createUser,
  lookupUnit,
  getUser,
  updateUser,
  resendUserInvite,
  type UserAccessRow,
} from '../api/accessApi';
import { useAuth } from '@/features/auth/useAuth';
import { toast } from 'sonner';

const listMock = vi.mocked(listUsers);
const rolesMock = vi.mocked(listRoles);
const userRolesMock = vi.mocked(getUserRoleIds);
const assignMock = vi.mocked(assignRole);
const removeMock = vi.mocked(removeRole);
const creatableMock = vi.mocked(getCreatableRoles);
const createMock = vi.mocked(createUser);
const lookupMock = vi.mocked(lookupUnit);
const getUserMock = vi.mocked(getUser);
const updateMock = vi.mocked(updateUser);
const resendMock = vi.mocked(resendUserInvite);
const authMock = vi.mocked(useAuth);

const ROLES = [
  { id: 1, name: 'MANAGER', label: 'Administrador', maxHolders: 1, assignable: false },
  { id: 2, name: 'COUNCIL', label: 'Conselheiro', maxHolders: 3, assignable: true },
  { id: 4, name: 'RESIDENT', label: 'Morador', maxHolders: null, assignable: false },
  { id: 5, name: 'DOORMAN', label: 'Porteiro', maxHolders: null, assignable: true },
  { id: 6, name: 'MURAL_EDITOR', label: 'Editor do Mural', maxHolders: null, assignable: true },
  {
    id: 11,
    name: 'ACCESS_MANAGER',
    label: 'Gestor de Acessos',
    maxHolders: null,
    assignable: true,
  },
];

function pageOf(content: UserAccessRow[], last = true, number = 0) {
  return { content, number, totalPages: last ? number + 1 : number + 2, last };
}
function setAuth(authorities: string[], roles: string[] = ['MANAGER']) {
  authMock.mockReturnValue({
    user: { authorities, roles },
  } as unknown as ReturnType<typeof useAuth>);
}

async function openAccessPanel() {
  const user = userEvent.setup();
  render(<AccessManagementPage />, { wrapper: MemoryRouter });
  await screen.findByText('Ana Lima');
  await user.click(screen.getByRole('button', { name: /^acessos$/i }));
  return user;
}

beforeEach(() => {
  vi.clearAllMocks();
  setAuth(['ROLE_ASSIGN', 'USER_MANAGE']);
  rolesMock.mockResolvedValue(ROLES);
  creatableMock.mockResolvedValue([{ id: 4, name: 'RESIDENT', label: 'Morador' }]);
  listMock.mockResolvedValue(
    pageOf([
      {
        id: 'u1',
        displayName: 'Ana Lima',
        unitLabel: 'A-101',
        phone: '+5511988887777',
        roles: [{ id: 6, label: 'Editor do Mural' }],
      },
    ])
  );
  userRolesMock.mockResolvedValue([]);
  assignMock.mockResolvedValue(undefined);
  removeMock.mockResolvedValue(undefined);
  updateMock.mockResolvedValue(undefined);
  createMock.mockResolvedValue({ id: 'u9', fullName: 'Caio Reis', inviteSentTo: '•••• 4321' });
  getUserMock.mockResolvedValue({
    id: 'u1',
    fullName: 'Ana Lima',
    greetingName: 'Ana',
    phone: '+5511988887777',
    unitCode: null,
    email: 'ana@x.com',
    gender: 'FEMALE',
    birthDate: '1990-01-02',
    pendingPassword: false,
  });
});

describe('AccessManagementPage', () => {
  it('mostra o título "Gestão de usuários" e a lista com telefone', async () => {
    render(<AccessManagementPage />, { wrapper: MemoryRouter });
    expect(screen.getByRole('heading', { name: /gestão de usuários/i })).toBeInTheDocument();
    expect(await screen.findByText('Ana Lima')).toBeInTheDocument();
    expect(screen.getByText('+5511988887777')).toBeInTheDocument();
  });

  it('"Acessos" abre os toggles e marcar role chama assignRole', async () => {
    const user = userEvent.setup();
    render(<AccessManagementPage />, { wrapper: MemoryRouter });
    await screen.findByText('Ana Lima');
    await user.click(screen.getByRole('button', { name: /^acessos$/i }));
    await user.click(await screen.findByLabelText('Editor do Mural'));
    await waitFor(() => expect(assignMock).toHaveBeenCalledWith('u1', 6));
  });

  it('"Dados" abre o form preenchido e salvar chama updateUser', async () => {
    const user = userEvent.setup();
    render(<AccessManagementPage />, { wrapper: MemoryRouter });
    await screen.findByText('Ana Lima');
    await user.click(screen.getByRole('button', { name: /^dados$/i }));
    expect(await screen.findByDisplayValue('ana@x.com')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^salvar$/i }));
    await waitFor(() => expect(updateMock).toHaveBeenCalled());
    expect(updateMock.mock.calls[0][0]).toBe('u1');
  });

  it('preserva um gênero desconhecido do backend ao salvar (não zera)', async () => {
    getUserMock.mockResolvedValue({
      id: 'u1',
      fullName: 'Ana Lima',
      greetingName: 'Ana',
      phone: '+5511988887777',
      unitCode: null,
      email: 'ana@x.com',
      gender: 'CUSTOM_X',
      birthDate: null,
      pendingPassword: false,
    });
    const user = userEvent.setup();
    render(<AccessManagementPage />, { wrapper: MemoryRouter });
    await screen.findByText('Ana Lima');
    await user.click(screen.getByRole('button', { name: /^dados$/i }));
    await screen.findByDisplayValue('ana@x.com');
    await user.click(screen.getByRole('button', { name: /^salvar$/i }));
    await waitFor(() => expect(updateMock).toHaveBeenCalled());
    expect(updateMock.mock.calls[0][1].gender).toBe('CUSTOM_X');
  });

  it('abrir "Acessos" com erro no fetch fecha o painel e avisa', async () => {
    userRolesMock.mockRejectedValue(new Error('boom'));
    const user = userEvent.setup();
    render(<AccessManagementPage />, { wrapper: MemoryRouter });
    await screen.findByText('Ana Lima');
    await user.click(screen.getByRole('button', { name: /^acessos$/i }));
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    // voltou pra lista (sem checkboxes abertos)
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: /voltar à lista/i })).not.toBeInTheDocument()
    );
  });

  it('busca por ap chama listUsers com o termo', async () => {
    const user = userEvent.setup();
    render(<AccessManagementPage />, { wrapper: MemoryRouter });
    await screen.findByText('Ana Lima');
    await user.type(screen.getByLabelText(/buscar/i), '101');
    await waitFor(() => expect(listMock).toHaveBeenCalledWith('101', 0, expect.anything()));
  });

  it('criar usuário avisa que o link para criar a senha foi pelo WhatsApp (sem senha)', async () => {
    const user = userEvent.setup();
    render(<AccessManagementPage />, { wrapper: MemoryRouter });
    await screen.findByText('Ana Lima');
    await user.click(screen.getByRole('button', { name: /adicionar usuário/i }));
    await user.type(screen.getByLabelText('Nome'), 'Caio Reis');
    await user.type(screen.getByLabelText('E-mail'), 'caio@x.com');
    await user.type(screen.getByLabelText('Telefone'), '+5511999994321');
    await user.click(screen.getByRole('button', { name: /^criar$/i }));

    await waitFor(() => expect(createMock).toHaveBeenCalled());
    expect(createMock.mock.calls[0][0].phone).toBe('+5511999994321');
    expect(lookupMock).not.toHaveBeenCalled();
    expect(
      await screen.findByText(
        'Usuário cadastrado. Enviamos por WhatsApp o link para criar a senha para o número terminado em 4321.'
      )
    ).toBeInTheDocument();
    expect(screen.queryByText(/senha provisória/i)).not.toBeInTheDocument();
  });

  it('sem USER_MANAGE esconde Dados/Excluir mas mostra Acessos', async () => {
    setAuth(['ROLE_ASSIGN']);
    render(<AccessManagementPage />, { wrapper: MemoryRouter });
    await screen.findByText('Ana Lima');
    expect(screen.getByRole('button', { name: /^acessos$/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^dados$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /excluir ana lima/i })).not.toBeInTheDocument();
  });
  it('"Dados" de quem não criou a senha permite reenviar o link', async () => {
    getUserMock.mockResolvedValue({
      id: 'u1',
      fullName: 'Ana Lima',
      greetingName: 'Ana',
      phone: '+5511988887777',
      unitCode: null,
      email: 'ana@x.com',
      gender: 'FEMALE',
      birthDate: null,
      pendingPassword: true,
    });
    resendMock.mockResolvedValue({ inviteSentTo: '•••• 7777' });
    const user = userEvent.setup();
    render(<AccessManagementPage />, { wrapper: MemoryRouter });
    await screen.findByText('Ana Lima');
    await user.click(screen.getByRole('button', { name: /^dados$/i }));

    expect(await screen.findByText('Aguardando criar senha')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /reenviar link/i }));

    await waitFor(() => expect(resendMock).toHaveBeenCalledWith('u1'));
    expect(toast.success).toHaveBeenCalledWith(
      'Link reenviado por WhatsApp para o número terminado em 7777.'
    );
  });

  it('"Dados" de quem já criou a senha não mostra reenviar', async () => {
    const user = userEvent.setup();
    render(<AccessManagementPage />, { wrapper: MemoryRouter });
    await screen.findByText('Ana Lima');
    await user.click(screen.getByRole('button', { name: /^dados$/i }));
    await screen.findByDisplayValue('ana@x.com');
    expect(screen.queryByText('Aguardando criar senha')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /reenviar link/i })).not.toBeInTheDocument();
  });

  describe('painel de perfis (várias roles por usuário)', () => {
    it('mostra as roles geríveis como caixas e as fixas (Morador) só como leitura', async () => {
      userRolesMock.mockResolvedValue([4, 5]);
      await openAccessPanel();
      expect(await screen.findByLabelText('Porteiro')).toBeChecked();
      expect(screen.getByLabelText('Conselheiro')).not.toBeChecked();
      expect(screen.queryByLabelText('Morador')).not.toBeInTheDocument();
      expect(screen.getByText('Perfis fixos')).toBeInTheDocument();
      expect(screen.getByText('Morador')).toBeInTheDocument();
    });

    it('mostra o limite de titulares da role', async () => {
      userRolesMock.mockResolvedValue([4]);
      await openAccessPanel();
      await screen.findByLabelText('Conselheiro');
      expect(screen.getByText('máx. 3')).toBeInTheDocument();
    });

    it('desmarcar uma role (tendo outras) chama removeRole', async () => {
      userRolesMock.mockResolvedValue([4, 5]);
      const user = await openAccessPanel();
      await user.click(await screen.findByLabelText('Porteiro'));
      await waitFor(() => expect(removeMock).toHaveBeenCalledWith('u1', 5));
    });

    it('não deixa desmarcar o último perfil do usuário', async () => {
      userRolesMock.mockResolvedValue([5]);
      await openAccessPanel();
      expect(await screen.findByLabelText('Porteiro')).toBeDisabled();
      expect(screen.getByText('O usuário precisa ter ao menos um perfil.')).toBeInTheDocument();
    });

    it('erro do backend (ex.: limite atingido) aparece em português e desfaz a marcação', async () => {
      userRolesMock.mockResolvedValue([4]);
      assignMock.mockRejectedValue({
        response: { data: { message: 'Limite de 3 atingido para Conselheiro.' } },
      });
      const user = await openAccessPanel();
      await user.click(await screen.findByLabelText('Conselheiro'));
      await waitFor(() =>
        expect(toast.error).toHaveBeenCalledWith('Limite de 3 atingido para Conselheiro.')
      );
      expect(screen.getByLabelText('Conselheiro')).not.toBeChecked();
    });

    it('admin pode conceder Gestor de Acessos', async () => {
      userRolesMock.mockResolvedValue([4]);
      const user = await openAccessPanel();
      const box = await screen.findByLabelText('Gestor de Acessos');
      expect(box).toBeEnabled();
      await user.click(box);
      await waitFor(() => expect(assignMock).toHaveBeenCalledWith('u1', 11));
    });

    it('Gestor de Acessos (não-admin) não concede Gestor de Acessos, mas dá Porteiro', async () => {
      setAuth(['ROLE_ASSIGN'], ['ACCESS_MANAGER', 'RESIDENT']);
      userRolesMock.mockResolvedValue([4]);
      const user = await openAccessPanel();
      expect(await screen.findByLabelText('Gestor de Acessos')).toBeDisabled();
      expect(
        screen.getByText('Só o administrador concede ou remove este perfil.')
      ).toBeInTheDocument();
      await user.click(screen.getByLabelText('Porteiro'));
      await waitFor(() => expect(assignMock).toHaveBeenCalledWith('u1', 5));
    });

    it('Gestor de Acessos (não-admin) não altera os perfis do admin', async () => {
      setAuth(['ROLE_ASSIGN'], ['ACCESS_MANAGER']);
      userRolesMock.mockResolvedValue([1, 4]);
      await openAccessPanel();
      expect(await screen.findByLabelText('Porteiro')).toBeDisabled();
      expect(screen.getByLabelText('Conselheiro')).toBeDisabled();
      expect(
        screen.getByText('Somente o administrador pode alterar os perfis do administrador.')
      ).toBeInTheDocument();
    });

    it('ao voltar, a linha mostra todas as roles do usuário (inclusive Morador)', async () => {
      userRolesMock.mockResolvedValue([4]);
      const user = await openAccessPanel();
      await user.click(await screen.findByLabelText('Porteiro'));
      await waitFor(() => expect(assignMock).toHaveBeenCalledWith('u1', 5));
      await user.click(screen.getByRole('button', { name: /voltar à lista/i }));
      expect(await screen.findByText('Morador')).toBeInTheDocument();
      expect(screen.getByText('Porteiro')).toBeInTheDocument();
    });
  });

  it('cadastro: não-admin não vê Gestor de Acessos entre os perfis', async () => {
    setAuth(['ROLE_ASSIGN', 'USER_MANAGE'], ['ACCESS_MANAGER']);
    creatableMock.mockResolvedValue([
      { id: 4, name: 'RESIDENT', label: 'Morador' },
      { id: 5, name: 'DOORMAN', label: 'Porteiro' },
      { id: 11, name: 'ACCESS_MANAGER', label: 'Gestor de Acessos' },
    ]);
    const user = userEvent.setup();
    render(<AccessManagementPage />, { wrapper: MemoryRouter });
    await screen.findByText('Ana Lima');
    await user.click(screen.getByRole('button', { name: /adicionar usuário/i }));
    expect(await screen.findByLabelText('Porteiro')).toBeInTheDocument();
    expect(screen.queryByLabelText('Gestor de Acessos')).not.toBeInTheDocument();
  });

  it('cadastro: admin cria usuário já com perfil administrativo (Porteiro)', async () => {
    creatableMock.mockResolvedValue([
      { id: 4, name: 'RESIDENT', label: 'Morador' },
      { id: 5, name: 'DOORMAN', label: 'Porteiro' },
    ]);
    const user = userEvent.setup();
    render(<AccessManagementPage />, { wrapper: MemoryRouter });
    await screen.findByText('Ana Lima');
    await user.click(screen.getByRole('button', { name: /adicionar usuário/i }));
    await user.click(await screen.findByLabelText('Porteiro'));
    await user.type(screen.getByLabelText('Nome'), 'Rita Souza');
    await user.type(screen.getByLabelText('E-mail'), 'rita@x.com');
    await user.type(screen.getByLabelText('Telefone'), '+5511999991111');
    await user.click(screen.getByRole('button', { name: /^criar$/i }));
    await waitFor(() => expect(createMock).toHaveBeenCalled());
    expect(createMock.mock.calls[0][0].roleIds).toEqual(expect.arrayContaining([4, 5]));
  });
});

describe('AccessManagementPage no computador', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('tabela com todas as páginas, filtro por perfil e nome que é link para os dados', async () => {
    stubScreen(true);
    setAuth(['USER_MANAGE', 'ROLE_ASSIGN']);
    rolesMock.mockResolvedValue(ROLES);
    const row = (id: string, name: string, role: string): UserAccessRow => ({
      id,
      displayName: name,
      unitLabel: 'T1-10',
      phone: null,
      roles: [{ id: 1, label: role }],
    });
    listMock
      .mockResolvedValueOnce(pageOf([row('u1', 'Ana Lima', 'Morador')], false))
      .mockResolvedValueOnce(pageOf([row('u2', 'Beto Reis', 'Porteiro')], true, 1));
    getUserMock.mockReturnValue(new Promise(() => {}));
    render(<AccessManagementPage />, { wrapper: MemoryRouter });
    await screen.findByRole('table', { name: 'Usuários' });
    expect(listMock).toHaveBeenNthCalledWith(1, '', 0, 100);
    expect(listMock).toHaveBeenNthCalledWith(2, '', 1, 100);
    expect(screen.getByRole('status')).toHaveTextContent('2 usuários');

    await userEvent.selectOptions(screen.getByLabelText('Perfil'), 'Porteiro');
    expect(screen.queryByText('Ana Lima')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('link', { name: 'Beto Reis' }));
    expect(await screen.findByText('Editar dados')).toBeInTheDocument();
    expect(getUserMock).toHaveBeenCalledWith('u2');
  });
});
