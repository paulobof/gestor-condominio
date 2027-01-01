import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useRef, useState } from 'react';
import { describe, expect, it } from 'vitest';
import { useFocusTrap } from './useFocusTrap';

function Harness() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useFocusTrap(ref, open);
  return (
    <>
      <button onClick={() => setOpen(true)}>abrir</button>
      <button>fora</button>
      {open && (
        <div ref={ref}>
          <button>primeiro</button>
          <button>último</button>
          <button onClick={() => setOpen(false)}>fechar</button>
        </div>
      )}
    </>
  );
}

describe('useFocusTrap', () => {
  it('foca o primeiro, gira com Tab/Shift+Tab e devolve o foco a quem abriu', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole('button', { name: 'abrir' }));
    expect(screen.getByRole('button', { name: 'primeiro' })).toHaveFocus();

    await user.tab();
    await user.tab();
    expect(screen.getByRole('button', { name: 'fechar' })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole('button', { name: 'primeiro' })).toHaveFocus();
    await user.tab({ shift: true });
    expect(screen.getByRole('button', { name: 'fechar' })).toHaveFocus();

    await user.keyboard('{Enter}');
    expect(screen.getByRole('button', { name: 'abrir' })).toHaveFocus();
  });
});
