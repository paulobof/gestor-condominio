import { StrictMode, useEffect } from 'react';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/features/auth/useAuth', () => ({ useAuth: vi.fn() }));
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() } }));

import { ProtectedRoute } from '@/components/ProtectedRoute';
import { LoginPromptProvider } from './LoginPromptProvider';
import { useAuth } from './useAuth';
import { useLoginPrompt } from './useLoginPrompt';

const useAuthMock = vi.mocked(useAuth);
const login = vi.fn();

function as(status: 'loading' | 'authenticated' | 'unauthenticated') {
  useAuthMock.mockReturnValue({ status, login } as never);
}

/** Pede o popup sem navegar: deixa o teste escolher quando a troca de rota acontece. */
function AskOnly() {
  const { promptLogin } = useLoginPrompt();
  return (
    <button onClick={() => promptLogin({ destination: '/avisos?p=2', onPath: '/' })}>pedir</button>
  );
}

let go: (to: string) => void;
let address: string;

/** Expõe a navegação e o endereço atual para o teste. */
function Navigation() {
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  useEffect(() => {
    go = (to) => act(() => navigate(to));
    address = pathname + search;
  });
  return null;
}

function renderAt(path: string) {
  const tree = () => (
    <StrictMode>
      <MemoryRouter initialEntries={[path]}>
        <LoginPromptProvider>
          <Navigation />
          <Routes>
            <Route path="/" element={<div>home</div>} />
            <Route path="/pedir" element={<AskOnly />} />
            <Route path="/informacoes" element={<div>informações</div>} />
            <Route
              path="/avisos"
              element={
                <ProtectedRoute>
                  <div>mural</div>
                </ProtectedRoute>
              }
            />
          </Routes>
        </LoginPromptProvider>
      </MemoryRouter>
    </StrictMode>
  );
  const view = render(tree());
  return { rerender: () => view.rerender(tree()) };
}

beforeEach(() => {
  vi.clearAllMocks();
  as('unauthenticated');
});

describe('pedido de login com volta para a home', () => {
  it('o popup abre mesmo quando a troca de rota só chega depois do pedido', async () => {
    renderAt('/pedir');
    await userEvent.click(screen.getByRole('button', { name: 'pedir' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    go('/');

    expect(screen.getByText('home')).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('navegar de verdade fecha o popup, e voltar para a home não o reabre', async () => {
    renderAt('/avisos');
    expect(await screen.findByRole('dialog')).toBeInTheDocument();

    go('/informacoes');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    go('/');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('se a pessoa for para outro lugar antes de chegar na home, o pedido é descartado', async () => {
    renderAt('/pedir');
    await userEvent.click(screen.getByRole('button', { name: 'pedir' }));

    go('/informacoes');
    go('/');

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('ao entrar, vai para o link original, com a busca', async () => {
    renderAt('/avisos?p=2');
    login.mockImplementation(async () => as('authenticated'));
    await userEvent.type(await screen.findByLabelText('E-mail'), 'maria@example.com');
    await userEvent.type(screen.getByLabelText('Senha'), 'Senha@1234');
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }));

    expect(await screen.findByText('mural')).toBeInTheDocument();
    expect(address).toBe('/avisos?p=2');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('quem estava com conta e saiu volta para a home sem popup', async () => {
    as('authenticated');
    const { rerender } = renderAt('/avisos');
    expect(screen.getByText('mural')).toBeInTheDocument();

    as('unauthenticated');
    rerender();

    expect(await screen.findByText('home')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
