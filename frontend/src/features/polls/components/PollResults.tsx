import type { PollOption } from '../api/pollsApi';

export const unitsText = (n: number) =>
  `${n.toLocaleString('pt-BR')} ${n === 1 ? 'unidade' : 'unidades'}`;

const votesText = (n: number) => `${n.toLocaleString('pt-BR')} ${n === 1 ? 'voto' : 'votos'}`;
const percentText = (n: number) =>
  `${n.toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 1 })}%`;

/** Resultado da enquete encerrada. O texto diz tudo; a barra é só reforço visual. */
export function PollResults({
  options,
  participatingUnits,
  myOptionId,
}: {
  options: PollOption[];
  participatingUnits: number;
  myOptionId?: string;
}) {
  const top = Math.max(...options.map((o) => o.votes ?? 0));
  const tied = options.filter((o) => o.votes === top).length > 1;
  return (
    <section aria-labelledby="poll-results" className="space-y-4">
      <div>
        <h2 id="poll-results" className="font-heading text-lg font-semibold">
          Resultado
        </h2>
        <p className="text-muted-foreground">
          {participatingUnits === 0
            ? 'Nenhuma unidade votou.'
            : `${unitsText(participatingUnits)} ${participatingUnits === 1 ? 'participou' : 'participaram'}.`}
        </p>
      </div>
      <ul className="space-y-4">
        {options.map((o) => {
          const votes = o.votes ?? 0;
          const leads = top > 0 && votes === top;
          return (
            <li key={o.id} className="space-y-1.5">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                <span
                  className={leads ? 'min-w-0 break-words font-semibold' : 'min-w-0 break-words'}
                >
                  {o.label}
                </span>
                <span className="tabular-nums">
                  <strong className="font-semibold">{percentText(o.percent ?? 0)}</strong>
                  <span className="text-muted-foreground"> · {votesText(votes)}</span>
                </span>
              </div>
              <div aria-hidden="true" className="h-3 overflow-hidden rounded-full bg-muted">
                <div
                  className={`h-full rounded-full ${leads ? 'bg-primary' : 'bg-primary/50'}`}
                  style={{ width: `${o.percent ?? 0}%` }}
                />
              </div>
              {(leads || o.id === myOptionId) && (
                <p className="text-sm text-muted-foreground">
                  {[
                    leads && (tied ? 'Empatada em primeiro' : 'Mais votada'),
                    o.id === myOptionId && 'Seu voto',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
