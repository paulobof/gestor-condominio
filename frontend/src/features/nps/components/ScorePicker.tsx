import { cn } from '@/lib/utils';

const SCORES = Array.from({ length: 11 }, (_, n) => n);

/**
 * Nota de 0 a 10 em botões de rádio: setas do teclado e leitor de tela já funcionam. `compact` é a
 * versão em linha da tabela do computador: o enunciado fica só para o leitor de tela.
 */
export function ScorePicker({
  name,
  legend,
  value,
  onChange,
  disabled,
  compact,
}: {
  name: string;
  legend: string;
  value: number | null;
  onChange: (score: number) => void;
  disabled?: boolean;
  compact?: boolean;
}) {
  return (
    <fieldset disabled={disabled} className={compact ? 'min-w-0' : 'space-y-2'}>
      <legend className={compact ? 'sr-only' : 'text-sm'}>{legend}</legend>
      <div className={compact ? 'flex gap-1' : 'grid grid-cols-6 gap-1.5'}>
        {SCORES.map((n) => (
          <label key={n} className={cn('relative', compact && 'w-8 shrink-0 pointer-coarse:w-11')}>
            <input
              type="radio"
              name={name}
              value={n}
              checked={value === n}
              onChange={() => onChange(n)}
              className="peer absolute inset-0 h-full w-full cursor-pointer opacity-0"
            />
            <span
              className={cn(
                'pointer-events-none flex min-h-[44px] items-center justify-center rounded-md border font-semibold tabular-nums transition-colors',
                compact ? 'text-sm' : 'text-base',
                'peer-hover:border-primary peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-background',
                value === n
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-input bg-background'
              )}
            >
              {n}
            </span>
          </label>
        ))}
      </div>
      {!compact && (
        <p className="text-xs text-muted-foreground">
          0 = não recomendaria · 10 = recomendaria com certeza
        </p>
      )}
    </fieldset>
  );
}
