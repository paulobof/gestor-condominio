import { render, screen } from '@testing-library/react';
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { describe, expect, it } from 'vitest';
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from './form';

function Harness({ withDescription, error }: { withDescription: boolean; error?: string }) {
  const form = useForm<{ name: string }>({ defaultValues: { name: '' } });
  const { setError } = form;
  useEffect(() => {
    if (error) setError('name', { type: 'manual', message: error });
  }, [error, setError]);
  return (
    <Form {...form}>
      <FormField
        control={form.control}
        name="name"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Nome</FormLabel>
            <FormControl>
              <input {...field} />
            </FormControl>
            {withDescription && <FormDescription>Como aparece para os vizinhos.</FormDescription>}
            <FormMessage />
          </FormItem>
        )}
      />
    </Form>
  );
}

describe('form', () => {
  it('sem descrição nem erro, não aponta aria-describedby para id inexistente', () => {
    render(<Harness withDescription={false} />);
    expect(screen.getByLabelText('Nome')).not.toHaveAttribute('aria-describedby');
  });

  it('com descrição, aponta para ela', () => {
    render(<Harness withDescription />);
    const describedBy = screen.getByLabelText('Nome').getAttribute('aria-describedby') ?? '';
    expect(document.getElementById(describedBy)).toHaveTextContent('Como aparece');
  });

  it('erro é anunciado (role=alert) e ligado ao campo', async () => {
    render(<Harness withDescription={false} error="Informe o nome" />);
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Informe o nome');
    expect(screen.getByLabelText('Nome')).toHaveAttribute('aria-describedby', alert.id);
  });
});
