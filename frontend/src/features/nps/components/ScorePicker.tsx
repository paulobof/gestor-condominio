import { cn } from '@/lib/utils';

const SCORES = Array.from({ length: 11 }, (_, n) => n);

/** Nota de 0 a 10 em botões de rádio: setas do teclado e leitor de tela já funcionam. */
export function ScorePicker({
  name,
  legend,
  value,
  onChange,
  disabled,
}: {
  name: string;
  legend: string;
  value: number | null;
  onChange: (score: number) => void;
  disabled?: boolean;
}) {
  return (
    <fieldset disabled={disabled} className="space-y-2">
      <legend className="text-sm">{legend}</legend>
      <div className="grid grid-cols-6 gap-1.5">
        {SCORES.map((n) => (
          <label key={n} className="relative">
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
                'pointer-events-none flex min-h-[44px] items-center justify-center rounded-md border text-base font-semibold tabular-nums transition-colors',
                'peer-hover:border-primary peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-background',
                value === n
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-muted-foreground/50 bg-background'
              )}
            >
              {n}
            </span>
          </label>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        0 = não recomendaria · 10 = recomendaria com certeza
      </p>
    </fieldset>
  );
}
