import { Fragment, type MouseEvent, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { useIsDesktop } from '@/lib/useIsDesktop';

export interface Column<T> {
  header: string;
  cell: (row: T) => ReactNode;
  className?: string;
  /** Só a partir de 1280px: some primeiro quando falta largura. */
  wideOnly?: boolean;
  /** Cabeçalho só para leitor de tela (coluna de ações). */
  headerHidden?: boolean;
}

interface DataListProps<T> {
  rows: T[];
  getKey: (row: T) => string;
  /** Nome da tabela para leitor de tela. */
  caption: string;
  /** Colunas da tabela (computador). A primeira identifica a linha. */
  columns: Column<T>[];
  /** Card (`<li>`) de cada item no celular e no tablet. */
  card: (row: T) => ReactNode;
  /** Clique em qualquer ponto livre da linha. O link de verdade fica na primeira coluna. */
  onOpen?: (row: T) => void;
  /** Conteúdo extra logo abaixo da linha (ex.: formulário de recusa). O card traz o seu. */
  below?: (row: T) => ReactNode;
}

/** Lista em dois formatos: tabela no computador, cards no celular. */
export function DataList<T>({
  rows,
  getKey,
  caption,
  columns,
  card,
  onOpen,
  below,
}: DataListProps<T>) {
  const desktop = useIsDesktop();
  if (rows.length === 0) return null;

  if (!desktop) {
    return (
      <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {rows.map((r) => (
          <Fragment key={getKey(r)}>{card(r)}</Fragment>
        ))}
      </ul>
    );
  }

  const openRow = (e: MouseEvent, row: T) => {
    // Link, botão e seleção de texto dentro da linha seguem funcionando normalmente.
    if (!onOpen || (e.target as HTMLElement).closest('a,button,input')) return;
    if (window.getSelection()?.toString()) return;
    onOpen(row);
  };
  const width = (c: Column<T>) => cn(c.wideOnly && 'hidden xl:table-cell', c.className);

  return (
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full text-left text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="border-b bg-muted/60">
          <tr>
            {columns.map((c) => (
              <th
                key={c.header}
                scope="col"
                className={cn(
                  'px-3 py-2.5 text-xs font-semibold text-muted-foreground first:pl-4 last:pr-4',
                  width(c)
                )}
              >
                {c.headerHidden ? <span className="sr-only">{c.header}</span> : c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.map((r) => {
            const extra = below?.(r);
            return (
              <Fragment key={getKey(r)}>
                <tr
                  onClick={(e) => openRow(e, r)}
                  className={cn('transition-colors hover:bg-muted/50', onOpen && 'cursor-pointer')}
                >
                  {columns.map((c, i) =>
                    i === 0 ? (
                      <th
                        key={c.header}
                        scope="row"
                        className={cn('px-3 py-3 align-middle font-normal first:pl-4', width(c))}
                      >
                        {c.cell(r)}
                      </th>
                    ) : (
                      <td
                        key={c.header}
                        className={cn('px-3 py-3 align-middle last:pr-4', width(c))}
                      >
                        {c.cell(r)}
                      </td>
                    )
                  )}
                </tr>
                {extra && (
                  <tr>
                    <td colSpan={columns.length} className="px-4 pb-4">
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
  );
}
