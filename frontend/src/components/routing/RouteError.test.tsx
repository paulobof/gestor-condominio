import { render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RouteError } from './RouteError';

const reload = vi.fn();

function renderFailing(error: Error) {
  const Boom = () => {
    throw error;
  };
  const router = createMemoryRouter([
    { path: '/', element: <Boom />, errorElement: <RouteError /> },
  ]);
  render(<RouterProvider router={router} />);
}

beforeEach(() => {
  sessionStorage.clear();
  reload.mockClear();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  Object.defineProperty(window, 'location', {
    configurable: true,
    value: { ...window.location, reload },
  });
});

describe('RouteError', () => {
  it('erro na tela: mensagem em português e botão Recarregar', () => {
    renderFailing(new Error('x is undefined'));
    expect(screen.getByRole('heading', { name: 'Algo deu errado' })).toBeInTheDocument();
    screen.getByRole('button', { name: 'Recarregar' }).click();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('chunk sumiu após deploy: recarrega sozinha uma vez', () => {
    renderFailing(new TypeError('Failed to fetch dynamically imported module: /assets/a.js'));
    expect(reload).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('status')).toHaveTextContent('Atualizando o aplicativo');
  });

  it('chunk falhou de novo logo após recarregar: mostra o erro, sem loop', () => {
    sessionStorage.setItem('chunk-reload-at', String(Date.now()));
    renderFailing(new TypeError('Failed to fetch dynamically imported module: /assets/a.js'));
    expect(reload).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Recarregar' })).toBeInTheDocument();
  });
});
