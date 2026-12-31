import { Fragment, type ReactNode } from 'react';
import { useIsTableScreen } from '@/lib/useIsDesktop';
import { cn } from '@/lib/utils';
import { DataTable } from './DataTable';
import { EmptyState, ErrorState, ListSkeleton } from './ListStates';

/** Largura de tela a partir da qual a coluna aparece: as secundárias somem primeiro. */
export type ColumnFrom = 'wide' | 'full';

export interface Column<T> {
  header: string;
  cell: (row: T) => ReactNode;
  /** Largura (`w-…`) e alinhamento. A tabela tem layout fixo: sem largura, divide o que sobra. */
  className?: string;
  from?: ColumnFrom;
  /** Valor para ordenar; sem ele a coluna não ordena. Vazio vai para o fim. */
  sort?: (row: T) => string | number | null | undefined;
  /** Coluna de botões: compactos e alinhados à direita. */
  actions?: boolean;
}

/** Filtro por valor de coluna; as opções saem dos próprios registros. */
export interface ListFilter<T> {
  label: string;
  value: (row: T) => string | string[] | null | undefined;
}

export interface ListSelection<T> {
  selected: Set<string>;
  onChange: (next: Set<string>) => void;
  labelOf: (row: T) => string;
  canSelect?: (row: T) => boolean;
}

export interface DataListProps<T> {
  rows: T[];
  getKey: (row: T) => string;
  /** Nome da tabela para leitor de tela. */
  caption: string;
  /** Colunas da tabela (computador). A primeira identifica a linha e leva o link do detalhe. */
  columns: Column<T>[];
  /** Card (`<li>`) de cada item no celular e no tablet. */
  card: (row: T) => ReactNode;
  cardsClassName?: string;
  /** Clique em qualquer ponto livre da linha. O link de verdade fica na primeira coluna. */
  onOpen?: (row: T) => void;
  /** Conteúdo extra logo abaixo da linha (ex.: formulário de recusa). O card traz o seu. */
  below?: (row: T) => ReactNode;

  loading?: boolean;
  /** Mensagem de falha ao carregar. */
  error?: string | false;
  onRetry?: () => void;
  empty?: ReactNode;
  emptyAction?: ReactNode;

  // Barra acima da tabela, só no computador.
  /** Singular e plural do registro, para a contagem. */
  noun?: [string, string];
  /** Total no servidor, quando a lista pode estar parcial. */
  total?: number;
  /** Texto da linha em que a busca procura. */
  search?: (row: T) => string;
  searchPlaceholder?: string;
  filters?: ListFilter<T>[];
  selection?: ListSelection<T>;
  /** Controles da própria tela (ex.: busca no servidor, ação em lote). */
  toolbar?: ReactNode;
}

/**
 * Lista em dois formatos: tabela de gestão no computador, cards no celular. Só um deles é montado,
 * e os estados (carregando, erro, vazio) são os mesmos nos dois.
 */
export function DataList<T>(props: DataListProps<T>) {
  const desktop = useIsTableScreen();
  if (desktop) return <DataTable {...props} />;
  const { rows, getKey, card, cardsClassName, loading, error, onRetry, empty, emptyAction } = props;
  if (rows.length === 0) {
    return (
      <ListPlaceholder
        loading={loading}
        error={error}
        onRetry={onRetry}
        empty={empty}
        emptyAction={emptyAction}
      />
    );
  }
  return (
    <ul className={cn('grid grid-cols-1 gap-3 md:grid-cols-2', cardsClassName)}>
      {rows.map((r) => (
        <Fragment key={getKey(r)}>{card(r)}</Fragment>
      ))}
    </ul>
  );
}

/** O que ocupa o lugar da lista sem registros. */
export function ListPlaceholder({
  loading,
  error,
  onRetry,
  empty,
  emptyAction,
  dense,
}: Pick<DataListProps<unknown>, 'loading' | 'error' | 'onRetry' | 'empty' | 'emptyAction'> & {
  dense?: boolean;
}) {
  if (loading) return <ListSkeleton dense={dense} rows={dense ? 8 : 4} />;
  if (error) return <ErrorState onRetry={onRetry}>{error}</ErrorState>;
  if (empty) return <EmptyState action={emptyAction}>{empty}</EmptyState>;
  return null;
}
