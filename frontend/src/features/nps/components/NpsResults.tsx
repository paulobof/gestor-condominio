import { Minus, TrendingDown, TrendingUp } from 'lucide-react';
import { DataList, type Column } from '@/components/list/DataList';
import { ListCard } from '@/components/list/ListCard';
import type { AreaResult, NpsGroup } from '../api/npsApi';
import { AREAS, AREA_LABEL, GROUPS, GROUP_LABEL, signed } from '../labels';

type Result = NonNullable<AreaResult['result']>;

const FEW = 'Poucas avaliações para mostrar o resultado';

// O texto ao lado repete os números: a cor só reforça.
const BAR: Record<NpsGroup, string> = {
  PROMOTER: 'bg-[hsl(var(--brand-green))]',
  PASSIVE: 'bg-muted-foreground/50',
  DETRACTOR: 'bg-[hsl(var(--brand-red))]',
};

const countOf = (r: Result, g: NpsGroup) =>
  ({ PROMOTER: r.promoters, PASSIVE: r.passives, DETRACTOR: r.detractors })[g];

const ratings = (n: number) => `${n} ${n === 1 ? 'avaliação' : 'avaliações'}`;

function Distribution({ result }: { result: Result }) {
  return (
    <div className="space-y-1.5">
      <div aria-hidden="true" className="flex h-3 gap-0.5 overflow-hidden rounded-full">
        {GROUPS.filter((g) => countOf(result, g) > 0).map((g) => (
          <span key={g} className={BAR[g]} style={{ flexGrow: countOf(result, g), flexBasis: 0 }} />
        ))}
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-0.5 text-xs">
        {GROUPS.map((g) => {
          const n = countOf(result, g);
          return (
            <li key={g} className="flex items-center gap-1.5 tabular-nums">
              <span aria-hidden="true" className={`h-2 w-2 rounded-full ${BAR[g]}`} />
              {GROUP_LABEL[g].many}: {n} ({Math.round((100 * n) / result.total)}%)
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Últimos trimestres com resultado novo. Com um só não há evolução para mostrar. */
function Trend({ quarters }: { quarters: AreaResult['quarters'] }) {
  if (quarters.length < 2)
    return <span className="text-muted-foreground">Ainda sem trimestres para comparar</span>;
  const recent = quarters.slice(-4);
  const change = recent[recent.length - 1].nps - recent[recent.length - 2].nps;
  const Icon = change > 0 ? TrendingUp : change < 0 ? TrendingDown : Minus;
  return (
    <div className="space-y-1 text-xs tabular-nums">
      <ol className="flex flex-wrap gap-1.5">
        {recent.map((q) => (
          <li key={`${q.year}-${q.quarter}`} className="rounded border bg-background px-1.5 py-0.5">
            <span className="text-muted-foreground">
              {q.quarter}º tri/{q.year}:
            </span>{' '}
            <strong>{signed(q.nps)}</strong>
          </li>
        ))}
      </ol>
      <p className="flex items-center gap-1">
        <Icon aria-hidden="true" className="h-3.5 w-3.5" />
        {change === 0
          ? 'Igual ao anterior'
          : `${change > 0 ? 'Subiu' : 'Caiu'} ${Math.abs(change)} em relação ao anterior`}
      </p>
    </div>
  );
}

const columns: Column<AreaResult>[] = [
  {
    header: 'Área',
    className: 'w-36',
    sort: (r) => AREAS.indexOf(r.area),
    cell: (r) => <span className="text-sm font-medium">{AREA_LABEL[r.area]}</span>,
  },
  {
    header: 'NPS',
    className: 'w-20 tabular-nums',
    sort: (r) => r.result?.nps,
    cell: (r) =>
      r.result ? (
        <span className="text-xl font-semibold">{signed(r.result.nps)}</span>
      ) : (
        <span className="text-muted-foreground">—</span>
      ),
  },
  {
    header: 'Avaliações',
    className: 'w-28 tabular-nums',
    sort: (r) => r.result?.total,
    cell: (r) => r.result?.total ?? <span className="text-muted-foreground">—</span>,
  },
  {
    header: 'Distribuição das notas',
    cell: (r) =>
      r.result ? (
        <Distribution result={r.result} />
      ) : (
        <span className="text-muted-foreground">{FEW}</span>
      ),
  },
  {
    header: 'Evolução por trimestre',
    className: 'w-72 min-[1400px]:w-96',
    cell: (r) =>
      r.result ? <Trend quarters={r.quarters} /> : <span className="text-muted-foreground">—</span>,
  },
];

export function NpsResults({
  rows,
  loading,
  failed,
  onRetry,
}: {
  rows: AreaResult[];
  loading: boolean;
  failed: boolean;
  onRetry: () => void;
}) {
  return (
    <div className="space-y-4">
      <div className="max-w-prose space-y-1 text-sm text-muted-foreground">
        <p>
          O NPS vai de −100 a +100: é a porcentagem de quem deu nota 9 ou 10 (promotores) menos a de
          quem deu nota de 0 a 6 (detratores).
        </p>
        <p>
          Para ninguém descobrir a nota de uma unidade, o resultado aparece com pelo menos 3
          unidades e muda de 3 em 3 avaliações. A sua pode demorar um pouco para entrar na conta.
        </p>
      </div>
      <DataList
        rows={rows}
        getKey={(r) => r.area}
        caption="NPS por área"
        columns={columns}
        loading={loading}
        error={failed && 'Não foi possível carregar os resultados.'}
        onRetry={onRetry}
        card={(r) => (
          <ListCard title={AREA_LABEL[r.area]}>
            {r.result ? (
              <div className="space-y-3">
                <p className="flex items-baseline gap-2">
                  <span className="text-xs text-muted-foreground">NPS</span>
                  <span className="font-heading text-3xl font-semibold tabular-nums">
                    {signed(r.result.nps)}
                  </span>
                  <span className="text-muted-foreground">{ratings(r.result.total)}</span>
                </p>
                <Distribution result={r.result} />
                <Trend quarters={r.quarters} />
              </div>
            ) : (
              <p className="text-muted-foreground">{FEW}.</p>
            )}
          </ListCard>
        )}
      />
    </div>
  );
}
