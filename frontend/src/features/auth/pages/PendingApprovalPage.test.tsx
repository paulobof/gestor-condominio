import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { PendingApprovalPage } from './PendingApprovalPage';

describe('PendingApprovalPage', () => {
  it('diz quem aprova, como fica sabendo e o que fazer se demorar', () => {
    render(
      <MemoryRouter>
        <PendingApprovalPage />
      </MemoryRouter>
    );
    expect(screen.queryByText(/síndico/i)).not.toBeInTheDocument();
    expect(screen.getByText(/responsável pela sua unidade/i)).toBeInTheDocument();
    expect(screen.getByText(/WhatsApp/)).toBeInTheDocument();
    expect(screen.getByText(/se estiver demorando/i)).toBeInTheDocument();
    expect(screen.getByText(/aprovado ou recusado, você recebe um aviso/i)).toBeInTheDocument();
    expect(screen.queryByText(/não enviamos aviso/i)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /voltar para o login/i })).toHaveAttribute(
      'href',
      '/login'
    );
  });
});
