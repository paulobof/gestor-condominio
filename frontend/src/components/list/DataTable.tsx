import { Fragment, useId, useMemo, useState, type MouseEvent, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, ChevronsUpDown, Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { matchesSearch } from '@/lib/searchText';
import { useColumnFits } from '@/lib/useIsDesktop';
import { cn } from '@/lib/utils';
import { ListPlaceholder, type Column, type DataListProps, type ListFilter } from './DataList';

interface Sort {
  header: string;
  dir: 1 | -1;
}

const FIELD =
  'h-9 pointer-coarse:h-11 rounded-md border border-input bg-background text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

const count = (n: number) => n.toLocaleString('pt-BR');
const valuesOf = <T,>(f: ListFilter<T>, row: T): string[] => [f.value(row) ?? []].flat();

function sortRows<T>(rows: T[], columns: Column<T>[], sort: Sort | null): T[] {
  const value = sort && columns.find((c) => c.header === sort.header)?.sort;
  if (!sort || !value) return rows;
  return [...rows].sort((x, y) => {
    const a = value(x) ?? '';
    const b = value(y) ?? '';
    if (a === '' || b === '') return Number(a === '') - Number(b === '');
    const order =
      typeof a === 'number' && typeof b === 'number'
        ? a - b
        : String(a).localeCompare(String(b), 'pt-BR', { numeric: true, sensitivity: 'base' });
    return order * sort.dir;
  });
}

/** Tabela de gestão (computador): barra com busca e filtros, ordenação, seleção e linha que abre. */
export function DataTable<T>({
  rows,
  getKey,
  caption,
  columns: allColumns,
  onOpen,
  below,
  loading,
  error,
  onRetry,
  empty,
  emptyAction,
  noun,
  total,
  search,
  searchPlaceholder = 'Buscar',
  filters = [],
  selection,
  toolbar,
}: DataListProps<T>) {
  const fits = useColumnFits();
  // Coluna que não cabe nem é montada: escondida por CSS, ela ainda contaria no `colSpan`.
  const columns = allColumns.filter((c) => fits(c.from));
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<Record<string, string>>({});
  const [sort, setSort] = useState<Sort | null>(null);

  const filtering = query.trim() !== '' || Object.values(picked).some(Boolean);
  const found = rows.filter(
    (r) =>
      (!search || !query.trim() || matchesSearch(search(r), query.trim())) &&
      filters.every((f) => !picked[f.label] || valuesOf(f, r).includes(picked[f.label]))
  );
  const visible = sortRows(found, allColumns, sort);
  const clear = () => {
    setQuery('');
    setPicked({});
  };

  // Crescente, decrescente e de volta à ordem original (a da fila, do servidor).
  const toggleSort = (header: string) =>
    setSort((s) =>
      s?.header !== header ? { header, dir: 1 } : s.dir === 1 ? { header, dir: -1 } : null
    );

  const openRow = (e: MouseEvent, row: T) => {
    // Link, botão e seleção de texto dentro da linha seguem funcionando normalmente.
    if (!onOpen || (e.target as HTMLElement).closest('a,button,input,label,select')) return;
    if (window.getSelection()?.toString()) return;
    onOpen(row);
  };

  const placeholder = rows.length === 0;
  const hasBar = !!(noun || search || filters.length || toolbar);

  return (
    <div className="space-y-3">
      {hasBar && (
        <div className="flex flex-wrap items-center gap-2">
          {toolbar}
          {search && (
            <SearchField value={query} onChange={setQuery} placeholder={searchPlaceholder} />
          )}
          {filters.map((f) => (
            <FilterField
              key={f.label}
              filter={f}
              rows={rows}
              value={picked[f.label] ?? ''}
              onChange={(v) => setPicked((p) => ({ ...p, [f.label]: v }))}
            />
          ))}
          {filtering && (
            <Button type="button" variant="ghost" size="sm" className="min-h-11" onClick={clear}>
              <X aria-hidden="true" /> Limpar
            </Button>
          )}
          {noun && !loading && !error && (
            <p role="status" className="ml-auto text-sm tabular-nums text-muted-foreground">
              {filtering && `${count(visible.length)} de `}
              {count(rows.length)} {noun[rows.length === 1 ? 0 : 1]}
              {total !== undefined &&
                total > rows.length &&
                ` (lista parcial: há ${count(total)} no total)`}
            </p>
          )}
        </div>
      )}

      {placeholder ? (
        <ListPlaceholder
          dense
          loading={loading}
          error={error}
          onRetry={onRetry}
          empty={empty}
          emptyAction={emptyAction}
        />
      ) : visible.length === 0 ? (
        <p className="rounded-lg border border-dashed px-4 py-10 text-center text-muted-foreground">
          Nada encontrado com esta busca ou filtro.
        </p>
      ) : (
        // `clip`, e não `auto`/`hidden`: não cria área de rolagem, então o cabeçalho gruda no topo.
        <div
          aria-busy={loading || undefined}
          className={cn('overflow-clip rounded-lg border', loading && 'opacity-60')}
        >
          <table className="w-full table-fixed border-separate border-spacing-0 text-left text-[0.8125rem] leading-snug">
            <caption className="sr-only">{caption}</caption>
            <thead>
              <tr>
                {selection && (
                  <HeaderCell className="w-10">
                    <SelectAll rows={visible} getKey={getKey} selection={selection} />
                  </HeaderCell>
                )}
                {columns.map((c) => {
                  const dir = sort?.header === c.header ? sort.dir : 0;
                  return (
                    <HeaderCell
                      key={c.header}
                      className={cn(c.className, c.actions && 'text-right')}
                      ariaSort={
                        !c.sort
                          ? undefined
                          : dir
                            ? dir === 1
                              ? 'ascending'
                              : 'descending'
                            : 'none'
                      }
                    >
                      {c.sort ? (
                        <SortButton header={c.header} dir={dir} onClick={toggleSort} />
                      ) : (
                        c.header
                      )}
                    </HeaderCell>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {visible.map((r) => {
                const key = getKey(r);
                const extra = below?.(r);
                const isSelected = !!selection?.selected.has(key);
                return (
                  <Fragment key={key}>
                    <tr
                      onClick={(e) => openRow(e, r)}
                      className={cn(
                        'transition-colors hover:bg-muted/60 [&:not(:first-child)>*]:border-t',
                        isSelected && 'bg-primary/5',
                        onOpen && 'cursor-pointer'
                      )}
                    >
                      {selection && (
                        <td className="p-0 align-middle">
                          {(selection.canSelect?.(r) ?? true) && (
                            <label className="flex h-10 cursor-pointer items-center justify-center pointer-coarse:h-11">
                              <input
                                type="checkbox"
                                className="h-4 w-4 accent-primary"
                                aria-label={`Selecionar ${selection.labelOf(r)}`}
                                checked={isSelected}
                                onChange={() => {
                                  const next = new Set(selection.selected);
                                  if (!next.delete(key)) next.add(key);
                                  selection.onChange(next);
                                }}
                              />
                            </label>
                          )}
                        </td>
                      )}
                      {columns.map((c, i) => {
                        const Cell = i === 0 ? 'th' : 'td';
                        return (
                          <Cell
                            key={c.header}
                            scope={i === 0 ? 'row' : undefined}
                            className={cn(
                              'break-words px-2 py-1.5 align-middle font-normal first:pl-3 last:pr-3',
                              c.className
                            )}
                          >
                            {c.actions ? <RowActions>{c.cell(r)}</RowActions> : c.cell(r)}
                          </Cell>
                        );
                      })}
                    </tr>
                    {extra && (
                      <tr>
                        <td
                          colSpan={columns.length + (selection ? 1 : 0)}
                          className="border-t bg-muted/30 px-4 py-4 text-sm"
                        >
                          {extra}
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function HeaderCell({
  className,
  ariaSort,
  children,
}: {
  className?: string;
  ariaSort?: 'ascending' | 'descending' | 'none';
  children: ReactNode;
}) {
  return (
    <th
      scope="col"
      aria-sort={ariaSort}
      className={cn(
        'sticky top-0 z-10 border-b bg-muted px-2 py-2 align-bottom text-xs font-semibold text-foreground first:pl-3 last:pr-3',
        className
      )}
    >
      {children}
    </th>
  );
}

function SortButton({
  header,
  dir,
  onClick,
}: {
  header: string;
  dir: 0 | 1 | -1;
  onClick: (header: string) => void;
}) {
  const Icon = dir === 0 ? ChevronsUpDown : dir === 1 ? ArrowUp : ArrowDown;
  return (
    <button
      type="button"
      onClick={() => onClick(header)}
      className="-mx-1 inline-flex min-h-6 items-end pointer-coarse:min-h-11 pointer-coarse:items-center gap-0.5 rounded px-1 text-left font-semibold hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {header}
      <Icon
        aria-hidden="true"
        className={cn('h-3.5 w-3.5 shrink-0', dir === 0 ? 'text-muted-foreground' : 'text-primary')}
      />
    </button>
  );
}

/**
 * Botões da linha mais baixos que os da página, para não ditarem a altura da linha — com mouse. Em
 * tela de toque voltam aos 44px.
 */
function RowActions({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-wrap justify-end gap-1 [&_a]:h-8 [&_a]:min-w-8 [&_a]:px-2.5 [&_a]:text-xs [&_button]:h-8 [&_button]:min-w-8 [&_button]:px-2.5 [&_button]:text-xs pointer-coarse:[&_a]:h-11 pointer-coarse:[&_a]:min-w-11 pointer-coarse:[&_button]:h-11 pointer-coarse:[&_button]:min-w-11">
      {children}
    </div>
  );
}

function SelectAll<T>({
  rows,
  getKey,
  selection,
}: Required<Pick<DataListProps<T>, 'rows' | 'getKey'>> & {
  selection: NonNullable<DataListProps<T>['selection']>;
}) {
  const keys = rows.filter((r) => selection.canSelect?.(r) ?? true).map(getKey);
  const chosen = keys.filter((k) => selection.selected.has(k)).length;
  const all = keys.length > 0 && chosen === keys.length;
  return (
    <label className="-m-2 flex h-8 cursor-pointer items-center justify-center pointer-coarse:h-11">
      <input
        type="checkbox"
        className="h-4 w-4 accent-primary"
        aria-label="Selecionar todos"
        disabled={keys.length === 0}
        checked={all}
        ref={(el) => {
          if (el) el.indeterminate = chosen > 0 && !all;
        }}
        onChange={() => {
          const next = new Set(selection.selected);
          keys.forEach((k) => (all ? next.delete(k) : next.add(k)));
          selection.onChange(next);
        }}
      />
    </label>
  );
}

/** Busca compacta da barra. Exportada para as telas que buscam no servidor. */
export function SearchField({
  value,
  onChange,
  placeholder = 'Buscar',
}: {
  value: string;
  onChange: (value: string) => void;
  /** Também é o nome do campo para o leitor de tela. */
  placeholder?: string;
}) {
  return (
    <div className="relative w-64 min-[1400px]:w-72">
      <Search
        aria-hidden="true"
        className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
      />
      <input
        type="search"
        aria-label={placeholder}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={cn(FIELD, 'w-full pl-8 pr-2 placeholder:text-muted-foreground')}
      />
    </div>
  );
}

function FilterField<T>({
  filter,
  rows,
  value,
  onChange,
}: {
  filter: ListFilter<T>;
  rows: T[];
  value: string;
  onChange: (value: string) => void;
}) {
  const id = useId();
  const options = useMemo(
    () =>
      // O valor escolhido fica na lista mesmo quando o último registro dele sai (ex.: já tratado).
      [...new Set([...rows.flatMap((r) => valuesOf(filter, r)), ...(value ? [value] : [])])].sort(
        (a, b) => a.localeCompare(b, 'pt-BR', { numeric: true })
      ),
    [rows, filter, value]
  );
  // Uma opção só não filtra nada.
  if (options.length < 2 && !value) return null;
  return (
    <div className="flex items-center gap-1.5">
      <label htmlFor={id} className="text-sm text-muted-foreground">
        {filter.label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={cn(FIELD, 'max-w-44 px-2')}
      >
        <option value="">Todos</option>
        {options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    </div>
  );
}
