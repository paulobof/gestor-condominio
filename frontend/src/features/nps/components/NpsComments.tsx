import { useCallback, useEffect, useMemo, useState } from 'react';
import { Frown, Meh, Smile } from 'lucide-react';
import { DataList, type Column } from '@/components/list/DataList';
import { ListCard } from '@/components/list/ListCard';
import { useIsTableScreen } from '@/lib/useIsDesktop';
import { getNpsComments, type NpsArea, type NpsComment, type NpsGroup } from '../api/npsApi';
import { AREAS, AREA_LABEL, GROUP_LABEL, monthLabel } from '../labels';

type Row = NpsComment & { key: string };

const GROUP_ICON = { PROMOTER: Smile, PASSIVE: Meh, DETRACTOR: Frown };

function GroupTag({ group }: { group: NpsGroup }) {
  const Icon = GROUP_ICON[group];
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <Icon aria-hidden="true" className="h-4 w-4 text-muted-foreground" />
      {GROUP_LABEL[group].one}
      <span className="text-muted-foreground">({GROUP_LABEL[group].range})</span>
    </span>
  );
}

const columns: Column<Row>[] = [
  {
    header: 'Área',
    className: 'w-36',
    sort: (c) => AREAS.indexOf(c.area),
    cell: (c) => <span className="font-medium">{AREA_LABEL[c.area]}</span>,
  },
  {
    header: 'Período',
    className: 'w-40',
    sort: (c) => c.month,
    cell: (c) => monthLabel(c.month),
  },
  {
    header: 'Grupo da nota',
    className: 'w-44',
    sort: (c) => GROUP_LABEL[c.group].one,
    cell: (c) => <GroupTag group={c.group} />,
  },
  { header: 'Comentário', cell: (c) => <span className="whitespace-pre-line">{c.comment}</span> },
];

function Filter({
  id,
  label,
  all,
  value,
  options,
  onChange,
}: {
  id: string;
  label: string;
  all: string;
  value: string;
  options: [value: string, label: string][];
  onChange: (value: string) => void;
}) {
  return (
    <div className="space-y-1 xl:flex xl:items-center xl:gap-1.5 xl:space-y-0">
      <label htmlFor={id} className="text-sm text-muted-foreground">
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-11 w-full rounded-md border border-input bg-background px-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring xl:h-9 xl:w-auto"
      >
        <option value="">{all}</option>
        {options.map(([v, text]) => (
          <option key={v} value={v}>
            {text}
          </option>
        ))}
      </select>
    </div>
  );
}

/** Comentários para a gestão: sem autor, unidade, dia nem ordem de envio (a API nem os devolve). */
export function NpsComments() {
  const desktop = useIsTableScreen();
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [area, setArea] = useState('');
  const [month, setMonth] = useState('');

  const load = useCallback(() => {
    setLoading(true);
    setFailed(false);
    getNpsComments()
      .then((all) => setRows(all.map((c, i) => ({ ...c, key: String(i) }))))
      .catch(() => setFailed(true))
      .finally(() => setLoading(false));
  }, []);
  useEffect(load, [load]);

  const months = useMemo(() => [...new Set(rows.map((c) => c.month))].sort().reverse(), [rows]);
  const shown = rows.filter((c) => (!area || c.area === area) && (!month || c.month === month));

  const filters = rows.length > 0 && (
    <>
      <Filter
        id="nps-area"
        label="Área"
        all="Todas"
        value={area}
        options={AREAS.map((a: NpsArea) => [a, AREA_LABEL[a]])}
        onChange={setArea}
      />
      <Filter
        id="nps-month"
        label="Período"
        all="Todos"
        value={month}
        options={months.map((m) => [m, monthLabel(m)])}
        onChange={setMonth}
      />
    </>
  );

  return (
    <div className="space-y-4">
      <p className="max-w-prose text-sm text-muted-foreground">
        O app não informa quem escreveu nem a unidade. Os comentários aparecem em grupos de pelo
        menos 3 avaliações da mesma área, fora da ordem de envio.
      </p>
      {!desktop && filters && <div className="grid grid-cols-2 gap-3">{filters}</div>}
      <DataList
        rows={shown}
        getKey={(c) => c.key}
        caption="Comentários das avaliações"
        noun={['comentário', 'comentários']}
        columns={columns}
        loading={loading}
        error={failed && 'Não foi possível carregar os comentários.'}
        onRetry={load}
        empty={
          rows.length > 0
            ? 'Nenhum comentário com este filtro.'
            : 'Ainda não há comentários para mostrar.'
        }
        search={(c) => c.comment}
        searchPlaceholder="Buscar nos comentários"
        toolbar={filters}
        card={(c) => (
          <ListCard title={AREA_LABEL[c.area]}>
            <p className="flex flex-wrap gap-x-3 text-muted-foreground">
              <span>{monthLabel(c.month)}</span>
              <GroupTag group={c.group} />
            </p>
            <p className="whitespace-pre-line">{c.comment}</p>
          </ListCard>
        )}
      />
    </div>
  );
}
