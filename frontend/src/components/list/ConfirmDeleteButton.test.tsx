import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ConfirmDeleteButton } from './ConfirmDeleteButton';

describe('ConfirmDeleteButton', () => {
  it('só exclui no segundo toque e leva o foco para a confirmação', async () => {
    const onConfirm = vi.fn();
    render(<ConfirmDeleteButton name="Ata de novembro" onConfirm={onConfirm} />);

    await userEvent.click(screen.getByRole('button', { name: 'Excluir Ata de novembro' }));
    expect(onConfirm).not.toHaveBeenCalled();
    expect(screen.getByRole('group', { name: 'Excluir Ata de novembro?' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Confirmar' })).toHaveFocus();

    await userEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('cancelar não exclui e volta ao botão inicial', async () => {
    const onConfirm = vi.fn();
    render(<ConfirmDeleteButton name="Ata" onConfirm={onConfirm} />);

    await userEvent.click(screen.getByRole('button', { name: 'Excluir Ata' }));
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }));

    expect(onConfirm).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Excluir Ata' })).toBeInTheDocument();
  });
});
