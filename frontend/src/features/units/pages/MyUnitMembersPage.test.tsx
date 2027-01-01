import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { stubScreen } from '@/test-screen';

vi.mock('../api/unitMembersApi', () => ({
  listMembers: vi.fn(),
  listMyUnits: vi.fn(),
  getMemberDetail: vi.fn(),
  createMember: vi.fn(),
  updateMember: vi.fn(),
  deleteMember: vi.fn(),
  resendMemberInvite: vi.fn(),
}));
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock('@/features/auth/useAuth', () => ({ useAuth: vi.fn() }));

import { MyUnitMembersPage } from './MyUnitMembersPage';
import {
  listMembers,
  listMyUnits,
  getMemberDetail,
  createMember,
  updateMember,
  deleteMember,
  resendMemberInvite,
  type UnitMember,
} from '../api/unitMembersApi';
import { useAuth } from '@/features/auth/useAuth';
import { toast } from 'sonner';

const listMock = vi.mocked(listMembers);
const unitsMock = vi.mocked(listMyUnits);
const detailMock = vi.mocked(getMemberDetail);
const createMock = vi.mocked(createMember);
const updateMock = vi.mocked(updateMember);
const deleteMock = vi.mocked(deleteMember);
const resendMock = vi.mocked(resendMemberInvite);
const authMock = vi.mocked(useAuth);

const MEMBER: UnitMember = {
  id: 'm1',
  fullName: 'Bia Souza',
  greetingName: 'Bia',
  email: 'bia@x.com',
  phone: '+5511988887777',
  status: 'ACTIVE',
  pendingPassword: false,
};

function setAuth(authorities: string[]) {
  authMock.mockReturnValue({ user: { authorities } } as unknown as ReturnType<typeof useAuth>);
}

beforeEach(() => {
  vi.clearAllMocks();
  setAuth(['RESIDENT_MANAGE']);
  listMock.mockResolvedValue([MEMBER]);
  unitsMock.mockResolvedValue([]);
  detailMock.mockResolvedValue({
    id: 'm1',
    fullName: 'Bia Souza',
    greetingName: 'Bia',
    phone: '+5511988887777',
    email: 'bia@x.com',
    gender: 'FEMALE',
    birthDate: '1990-01-02',
  });
  createMock.mockResolvedValue({
    id: 'm9',
    fullName: 'Novo Morador',
    inviteSentTo: '•••• 6666',
  });
  updateMock.mockResolvedValue(undefined);
  deleteMock.mockResolvedValue(undefined);
});

describe('MyUnitMembersPage — lista', () => {
  it('mostra o título e a lista de moradores com nome, e-mail e telefone', async () => {
    render(<MyUnitMembersPage />, { wrapper: MemoryRouter });
    expect(
      screen.getByRole('heading', { name: /moradores da minha unidade/i })
    ).toBeInTheDocument();
    expect(await screen.findByText('Bia Souza')).toBeInTheDocument();
    expect(screen.getByText('bia@x.com')).toBeInTheDocument();
    expect(screen.getByText('+5511988887777')).toBeInTheDocument();
  });

  it('mostra estado vazio quando não há moradores', async () => {
    listMock.mockResolvedValue([]);
    render(<MyUnitMembersPage />, { wrapper: MemoryRouter });
    expect(await screen.findByText(/nenhum morador/i)).toBeInTheDocument();
  });

  it('avisa quando a listagem falha', async () => {
    listMock.mockRejectedValue(new Error('boom'));
    render(<MyUnitMembersPage />, { wrapper: MemoryRouter });
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
  });
});

describe('MyUnitMembersPage — convite pendente', () => {
  const PENDING: UnitMember = {
    ...MEMBER,
    id: 'm2',
    fullName: 'Caio Reis',
    phone: '+5511977776666',
    pendingPassword: true,
  };

  it('mostra "Aguardando criar senha" e "Reenviar link" só para quem não criou a senha', async () => {
    listMock.mockResolvedValue([MEMBER, PENDING]);
    render(<MyUnitMembersPage />, { wrapper: MemoryRouter });
    await screen.findByText('Caio Reis');

    expect(screen.getAllByText('Aguardando criar senha')).toHaveLength(1);
    const buttons = screen.getAllByRole('button', { name: /reenviar link/i });
    expect(buttons).toHaveLength(1);
    expect(buttons[0]).toHaveAccessibleName('Reenviar link para Caio Reis');
    expect(buttons[0].className).toContain('h-11');
  });

  it('"Reenviar link" chama a API e avisa o final do número', async () => {
    listMock.mockResolvedValue([PENDING]);
    resendMock.mockResolvedValue({ inviteSentTo: '•••• 6666' });
    const user = userEvent.setup();
    render(<MyUnitMembersPage />, { wrapper: MemoryRouter });
    await screen.findByText('Caio Reis');

    await user.click(screen.getByRole('button', { name: /reenviar link para caio reis/i }));

    await waitFor(() => expect(resendMock).toHaveBeenCalledWith('m2'));
    expect(toast.success).toHaveBeenCalledWith(
      'Link reenviado por WhatsApp para o número terminado em 6666.'
    );
  });

  it('falha no reenvio mostra o erro', async () => {
    listMock.mockResolvedValue([PENDING]);
    resendMock.mockRejectedValue({ response: { data: { message: 'Já criou a senha.' } } });
    const user = userEvent.setup();
    render(<MyUnitMembersPage />, { wrapper: MemoryRouter });
    await screen.findByText('Caio Reis');

    await user.click(screen.getByRole('button', { name: /reenviar link para caio reis/i }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Já criou a senha.'));
  });

  it('sem RESIDENT_MANAGE não mostra o botão de reenviar', async () => {
    setAuth([]);
    listMock.mockResolvedValue([PENDING]);
    render(<MyUnitMembersPage />, { wrapper: MemoryRouter });
    await screen.findByText('Caio Reis');
    expect(screen.queryByRole('button', { name: /reenviar link/i })).not.toBeInTheDocument();
  });
});

describe('MyUnitMembersPage — adicionar', () => {
  it('cadastra e avisa que o link para criar a senha foi pelo WhatsApp (sem senha)', async () => {
    const user = userEvent.setup();
    render(<MyUnitMembersPage />, { wrapper: MemoryRouter });
    await screen.findByText('Bia Souza');
    await user.click(screen.getByRole('button', { name: /adicionar morador/i }));

    await user.type(screen.getByLabelText('Nome'), 'Novo Morador');
    await user.type(screen.getByLabelText('Como chamar'), 'Novo');
    await user.type(screen.getByLabelText('E-mail'), 'novo@x.com');
    await user.type(screen.getByLabelText('Telefone'), '11977776666');
    // Opt-in é do próprio morador: vem desmarcado e quem cadastra só marca se ele aceitou.
    expect(screen.getByRole('checkbox', { name: /reclama[çc][õo]es/i })).not.toBeChecked();
    await user.click(screen.getByRole('button', { name: /^cadastrar$/i }));

    await waitFor(() => expect(createMock).toHaveBeenCalled());
    const payload = createMock.mock.calls[0][0];
    expect(payload.fullName).toBe('Novo Morador');
    expect(payload.greetingName).toBe('Novo');
    expect(payload.email).toBe('novo@x.com');
    expect(payload.whatsappOptIn).toBe(false);

    expect(
      await screen.findByText(
        'Morador cadastrado. Enviamos por WhatsApp o link para criar a senha para o número terminado em 6666.'
      )
    ).toBeInTheDocument();
    expect(screen.queryByText(/senha provisória/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/não será mostrada de novo/i)).not.toBeInTheDocument();
  });

  it('"Concluir" volta para a lista e recarrega', async () => {
    const user = userEvent.setup();
    render(<MyUnitMembersPage />, { wrapper: MemoryRouter });
    await screen.findByText('Bia Souza');
    await user.click(screen.getByRole('button', { name: /adicionar morador/i }));
    await user.type(screen.getByLabelText('Nome'), 'Novo Morador');
    await user.type(screen.getByLabelText('Como chamar'), 'Novo');
    await user.type(screen.getByLabelText('E-mail'), 'novo@x.com');
    await user.type(screen.getByLabelText('Telefone'), '11977776666');
    await user.click(screen.getByRole('button', { name: /^cadastrar$/i }));

    await screen.findByText(/terminado em 6666/);
    await user.click(screen.getByRole('button', { name: /concluir/i }));

    await screen.findByRole('button', { name: /adicionar morador/i });
    await waitFor(() => expect(listMock).toHaveBeenCalledTimes(2));
  });

  it('avisa quando o cadastro falha', async () => {
    createMock.mockRejectedValue({ response: { data: { message: 'E-mail já usado.' } } });
    const user = userEvent.setup();
    render(<MyUnitMembersPage />, { wrapper: MemoryRouter });
    await screen.findByText('Bia Souza');
    await user.click(screen.getByRole('button', { name: /adicionar morador/i }));
    await user.type(screen.getByLabelText('Nome'), 'Novo Morador');
    await user.type(screen.getByLabelText('Como chamar'), 'Novo');
    await user.type(screen.getByLabelText('E-mail'), 'novo@x.com');
    await user.type(screen.getByLabelText('Telefone'), '11977776666');
    await user.click(screen.getByRole('button', { name: /^cadastrar$/i }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('E-mail já usado.'));
  });
});

describe('MyUnitMembersPage — editar', () => {
  it('"Dados" abre o form preenchido e salvar chama updateMember', async () => {
    const user = userEvent.setup();
    render(<MyUnitMembersPage />, { wrapper: MemoryRouter });
    await screen.findByText('Bia Souza');
    await user.click(screen.getByRole('button', { name: /^dados$/i }));

    expect(await screen.findByDisplayValue('bia@x.com')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Bia Souza')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^salvar$/i }));
    await waitFor(() => expect(updateMock).toHaveBeenCalled());
    expect(updateMock.mock.calls[0][0]).toBe('m1');
    expect(updateMock.mock.calls[0][1].email).toBe('bia@x.com');
  });

  it('"Dados" carrega gênero e data de nascimento salvos e os preserva ao salvar', async () => {
    const user = userEvent.setup();
    render(<MyUnitMembersPage />, { wrapper: MemoryRouter });
    await screen.findByText('Bia Souza');
    await user.click(screen.getByRole('button', { name: /^dados$/i }));

    // Busca o detalhe (gênero/nascimento não vêm na lista).
    await waitFor(() => expect(detailMock).toHaveBeenCalledWith('m1'));

    // Campos pré-preenchidos com o que estava salvo.
    expect(await screen.findByLabelText(/gênero/i)).toHaveValue('FEMALE');
    expect(screen.getByLabelText(/data de nascimento/i)).toHaveValue('1990-01-02');

    // Salvar sem mexer nesses campos não pode apagá-los.
    await user.click(screen.getByRole('button', { name: /^salvar$/i }));
    await waitFor(() => expect(updateMock).toHaveBeenCalled());
    expect(updateMock.mock.calls[0][1].gender).toBe('FEMALE');
    expect(updateMock.mock.calls[0][1].birthDate).toBe('1990-01-02');
  });

  it('cancelar a edição volta para a lista sem salvar', async () => {
    const user = userEvent.setup();
    render(<MyUnitMembersPage />, { wrapper: MemoryRouter });
    await screen.findByText('Bia Souza');
    await user.click(screen.getByRole('button', { name: /^dados$/i }));
    await screen.findByDisplayValue('bia@x.com');
    await user.click(screen.getByRole('button', { name: /^cancelar$/i }));
    await screen.findByRole('button', { name: /adicionar morador/i });
    expect(updateMock).not.toHaveBeenCalled();
  });
});

describe('MyUnitMembersPage — excluir e gating', () => {
  it('excluir pede confirmação e então chama deleteMember', async () => {
    const user = userEvent.setup();
    render(<MyUnitMembersPage />, { wrapper: MemoryRouter });
    await screen.findByText('Bia Souza');
    await user.click(screen.getByRole('button', { name: /excluir bia souza/i }));
    await user.click(screen.getByRole('button', { name: /^confirmar$/i }));
    await waitFor(() => expect(deleteMock).toHaveBeenCalledWith('m1'));
    await waitFor(() => expect(screen.queryByText('Bia Souza')).not.toBeInTheDocument());
  });

  it('cancelar a confirmação não exclui', async () => {
    const user = userEvent.setup();
    render(<MyUnitMembersPage />, { wrapper: MemoryRouter });
    await screen.findByText('Bia Souza');
    await user.click(screen.getByRole('button', { name: /excluir bia souza/i }));
    await user.click(screen.getByRole('button', { name: /^cancelar$/i }));
    expect(deleteMock).not.toHaveBeenCalled();
    expect(screen.getByText('Bia Souza')).toBeInTheDocument();
  });

  it('sem RESIDENT_MANAGE esconde os botões de ação mas mostra a lista', async () => {
    setAuth([]);
    render(<MyUnitMembersPage />, { wrapper: MemoryRouter });
    await screen.findByText('Bia Souza');
    expect(screen.queryByRole('button', { name: /adicionar morador/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^dados$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /excluir bia souza/i })).not.toBeInTheDocument();
  });
});

describe('MyUnitMembersPage — multi-unidade', () => {
  it('com mais de uma unidade, o cadastro exige seleção e envia unitId', async () => {
    const user = userEvent.setup();
    unitsMock.mockResolvedValue([
      { unitId: 'uA', code: '702A' },
      { unitId: 'uB', code: '702B' },
    ]);
    render(<MyUnitMembersPage />, { wrapper: MemoryRouter });
    await screen.findByText('Bia Souza');
    await user.click(screen.getByRole('button', { name: /adicionar morador/i }));

    // Botão começa desabilitado até escolher a unidade.
    const submit = screen.getByRole('button', { name: /^cadastrar$/i });
    expect(submit).toBeDisabled();

    await user.selectOptions(screen.getByLabelText('Unidade'), 'uB');
    await user.type(screen.getByLabelText('Nome'), 'Novo Morador');
    await user.type(screen.getByLabelText('Como chamar'), 'Novo');
    await user.type(screen.getByLabelText('E-mail'), 'novo@x.com');
    await user.type(screen.getByLabelText('Telefone'), '11977776666');
    await user.click(submit);

    await waitFor(() => expect(createMock).toHaveBeenCalled());
    expect(createMock.mock.calls[0][0].unitId).toBe('uB');
  });

  it('com uma única unidade, não mostra o seletor de unidade', async () => {
    unitsMock.mockResolvedValue([{ unitId: 'uA', code: '702A' }]);
    const user = userEvent.setup();
    render(<MyUnitMembersPage />, { wrapper: MemoryRouter });
    await screen.findByText('Bia Souza');
    await user.click(screen.getByRole('button', { name: /adicionar morador/i }));
    expect(screen.queryByLabelText('Unidade')).not.toBeInTheDocument();
  });
});

describe('MyUnitMembersPage no computador', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('nome é link que abre os dados; busca filtra a tabela', async () => {
    stubScreen(true);
    listMock.mockResolvedValue([MEMBER, { ...MEMBER, id: 'm2', fullName: 'Caio Reis' }]);
    render(<MyUnitMembersPage />, { wrapper: MemoryRouter });
    await screen.findByRole('table', { name: 'Moradores da unidade' });
    await userEvent.type(screen.getByRole('searchbox'), 'caio');
    expect(screen.queryByText('Bia Souza')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('link', { name: 'Caio Reis' }));
    expect(await screen.findByText('Editar dados')).toBeInTheDocument();
    expect(detailMock).toHaveBeenCalledWith('m2');
  });
});
