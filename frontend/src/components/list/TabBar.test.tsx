import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { TabBar, TabPanel } from './TabBar';

function Example() {
  const [value, setValue] = useState<'a' | 'b'>('a');
  return (
    <>
      <TabBar
        id="x"
        label="Listas"
        value={value}
        onChange={setValue}
        tabs={[
          { key: 'a', label: 'Primeira' },
          { key: 'b', label: 'Segunda' },
        ]}
      />
      <TabPanel id="x" value={value}>
        conteúdo {value}
      </TabPanel>
    </>
  );
}

it('setas do teclado trocam de aba, dando a volta, e o painel leva o nome dela', async () => {
  render(<Example />);
  await userEvent.tab();
  await userEvent.keyboard('{ArrowRight}');
  expect(screen.getByRole('tab', { name: 'Segunda' })).toHaveFocus();
  expect(screen.getByRole('tabpanel', { name: 'Segunda' })).toHaveTextContent('conteúdo b');
  await userEvent.keyboard('{ArrowRight}');
  expect(screen.getByRole('tab', { name: 'Primeira' })).toHaveAttribute('aria-selected', 'true');
});
