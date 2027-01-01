import type { ReactNode } from 'react';
import { Camera } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import {
  DataList,
  type Column,
  type DataListProps,
  type ListFilter,
} from '@/components/list/DataList';
import { formatInstantBR } from '@/lib/date';
import { useListLocation } from '@/lib/useBackTo';
import { useColumnFits } from '@/lib/useIsDesktop';
import { STATUS_LABEL, type AdminComplaintRow, type Complaint } from '../api/complaintsApi';
import { deadlineOf, progressOf, type DeadlineTone } from '../timeline';
import { ComplaintCard } from './ComplaintCard';
import { ComplaintThumbnail } from './ComplaintThumbnail';
import { DeadlineText } from './DeadlineText';
import { OutcomeReason } from './OutcomeReason';
import { StatusBadge } from './StatusBadge';

const STATUS_ORDER = Object.keys(STATUS_LABEL);

const DEADLINE_FILTER: Record<DeadlineTone, string | null> = {
  overdue: 'Vencido',
  soon: 'Vencendo',
  ok: 'No prazo',
  none: 'Sem prazo',
  closed: null,
};

const typeOf = (c: Complaint) => `${c.typeName} › ${c.subtypeName}`;
const placeOf = (c: Complaint) => [c.locationName, c.locationDetail].filter(Boolean).join(' — ');
const reasonOf = (c: Complaint) =>
  c.status === 'REJECTED' ? c.rejectionReason : (c.disapprovalReason ?? null);

const none = <span className="text-muted-foreground">—</span>;

/** Texto longo em até três linhas; inteiro ao passar o mouse e no detalhe. */
const clamp = (text: string) => (
  <span className="line-clamp-3" title={text}>
    {text}
  </span>
);

function dateColumn(
  header: string,
  at: (c: Complaint) => string | null | undefined
): Column<Complaint> {
  return {
    header,
    className: 'w-24 tabular-nums',
    sort: at,
    cell: (c) => {
      const value = at(c);
      return value ? formatInstantBR(value) : none;
    },
  };
}

/** Todas as colunas possíveis de uma reclamação; cada tela escolhe as suas. */
const COLUMNS = {
  status: {
    header: 'Situação',
    className: 'w-28',
    sort: (c) => STATUS_ORDER.indexOf(c.status),
    cell: (c) => <StatusBadge status={c.status} short />,
  },
  type: {
    header: 'Tipo',
    className: 'w-32',
    sort: typeOf,
    cell: (c) => (
      <>
        <span className="block font-medium">{c.typeName}</span>
        <span className="block text-muted-foreground">{c.subtypeName}</span>
      </>
    ),
  },
  location: {
    header: 'Local',
    className: 'w-32',
    sort: placeOf,
    cell: (c) => (
      <>
        <span className="block">{c.locationName}</span>
        {c.locationDetail && (
          <span className="block truncate text-muted-foreground" title={c.locationDetail}>
            {c.locationDetail}
          </span>
        )}
      </>
    ),
  },
  summary: { header: 'Resumo', cell: (c) => clamp(c.description) },
  reason: {
    header: 'Motivo',
    cell: (c) => {
      const reason = reasonOf(c);
      return reason ? clamp(reason) : none;
    },
  },
  response: {
    header: 'Resposta da síndica',
    sort: (c) => c.syndicResponseAt,
    cell: (c) =>
      c.syndicResponse ? (
        clamp(c.syndicResponse)
      ) : (
        <span className="text-muted-foreground">Sem resposta</span>
      ),
  },
  sent: dateColumn('Enviada em', (c) => c.createdAt),
  received: dateColumn('Recebida em', (c) => progressOf(c).receivedAt),
  accepted: dateColumn('Aceita em', (c) => progressOf(c).acceptedAt),
  forwarded: dateColumn('Enviada à síndica', (c) => progressOf(c).forwardedAt),
  closed: dateColumn('Encerrada em', (c) => progressOf(c).closedAt),
  charged: dateColumn('Última cobrança', (c) => c.lastChargedAt),
  due: {
    header: 'Prazo',
    className: 'w-[8.5rem] min-[1400px]:w-[9.75rem]',
    sort: (c) => (deadlineOf(c) ? c.dueDate : null),
    cell: (c) => <DeadlineText c={c} compact />,
  },
  rating: {
    header: 'Avaliação',
    className: 'w-24 tabular-nums',
    sort: (c) => c.ratingScore,
    cell: (c) => (c.ratingScore ? `${c.ratingScore} de 5` : none),
  },
} satisfies Record<string, Column<Complaint>>;

type AuthorColumn<T> = Column<T> & { search: (row: T) => string };

type Key = keyof typeof COLUMNS | 'photo';
/** Coluna, ou a coluna só a partir de certa largura de tela. */
export type ComplaintColumn = Key | [Key, Column<Complaint>['from']];

/** Quem reclamou: só entra na tela quando a API devolve (COMPLAINT_AUTHOR_VIEW). */
export const AUTHOR_COLUMN: AuthorColumn<AdminComplaintRow> = {
  header: 'Quem reclamou',
  className: 'w-32',
  sort: (r) => r.authorName,
  search: (r) => `${r.authorName ?? ''} ${r.unitCode ?? ''}`,
  cell: (r) => (
    <>
      <span className="block">{r.authorName ?? '—'}</span>
      <span className="block text-muted-foreground">{r.unitCode ?? '—'}</span>
    </>
  ),
};

interface Props<T> extends Pick<
  DataListProps<T>,
  | 'rows'
  | 'caption'
  | 'below'
  | 'loading'
  | 'error'
  | 'onRetry'
  | 'empty'
  | 'emptyAction'
  | 'total'
  | 'toolbar'
  | 'cardsClassName'
> {
  complaintOf: (row: T) => Complaint;
  /** Base do endereço do detalhe, sem a barra final. */
  basePath: string;
  /** Colunas da tabela, na ordem, depois do número. */
  show: ComplaintColumn[];
  author?: AuthorColumn<T>;
  actions?: (row: T) => ReactNode;
  /** Largura (`w-…`) da coluna de ações. */
  actionsClassName?: string;
  selection?: Omit<NonNullable<DataListProps<T>['selection']>, 'labelOf'>;
  /** Informação só da tela, no card do celular. */
  meta?: (row: T) => ReactNode;
  card?: DataListProps<T>['card'];
  photoPath?: (complaintId: string, photoId: string) => string;
}

/** Reclamações em tabela de gestão (computador) ou em cards (celular). */
export function ComplaintList<T>({
  complaintOf,
  basePath,
  show,
  author,
  actions,
  actionsClassName = 'w-28',
  selection,
  meta,
  card,
  photoPath,
  ...list
}: Props<T>) {
  const from = useListLocation();
  const navigate = useNavigate();
  const to = (row: T) => `${basePath}/${complaintOf(row).id}`;
  const fits = useColumnFits();
  // Sem espaço para a miniatura, a linha ao menos diz que há foto (ela aparece no detalhe).
  const photoHidden = show.some((s) => typeof s !== 'string' && s[0] === 'photo' && !fits(s[1]));
  const keys = show.map((s) => (typeof s === 'string' ? s : s[0]));

  const column = (item: ComplaintColumn): Column<T> => {
    const [key, minWidth] = typeof item === 'string' ? [item, undefined] : item;
    if (key === 'photo') {
      return {
        header: 'Foto',
        className: 'w-[4.75rem]',
        from: minWidth,
        cell: (row) => {
          const c = complaintOf(row);
          if (c.photos.length === 0)
            return (
              <span className="text-muted-foreground">
                <span aria-hidden="true">—</span>
                <span className="sr-only">Sem foto</span>
              </span>
            );
          return (
            <span className="flex items-center gap-1">
              <ComplaintThumbnail c={c} photoPath={photoPath} size="xs" />
              {c.photos.length > 1 && (
                <span className="text-xs tabular-nums text-muted-foreground">
                  +{c.photos.length - 1}
                </span>
              )}
            </span>
          );
        },
      };
    }
    const { sort, cell, ...rest }: Column<Complaint> = COLUMNS[key];
    return {
      ...rest,
      from: minWidth,
      sort: sort && ((row) => sort(complaintOf(row))),
      cell: (row) => {
        const c = complaintOf(row);
        // Sem coluna de motivo, a recusa aparece junto do resumo.
        if (key === 'summary' && !keys.includes('reason') && reasonOf(c)) {
          return (
            <>
              <span className="line-clamp-1" title={c.description}>
                {c.description}
              </span>
              <OutcomeReason c={c} />
            </>
          );
        }
        return cell(c);
      },
    };
  };

  const columns: Column<T>[] = [
    {
      header: 'Nº',
      className: 'w-16',
      sort: (row) => complaintOf(row).code,
      cell: (row) => {
        const c = complaintOf(row);
        return (
          <>
            <Link
              to={to(row)}
              state={{ from }}
              className="inline-flex min-h-7 items-center pointer-coarse:min-h-11 rounded font-medium tabular-nums text-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {c.code != null ? `#${c.code}` : 'Abrir'}
              <span className="sr-only"> {typeOf(c)}</span>
            </Link>
            {photoHidden && c.photos.length > 0 && (
              <span className="flex items-center gap-1 text-xs tabular-nums text-muted-foreground">
                <Camera aria-hidden="true" className="h-3.5 w-3.5" />
                {c.photos.length}
                <span className="sr-only">{c.photos.length === 1 ? ' foto' : ' fotos'}</span>
              </span>
            )}
          </>
        );
      },
    },
    ...show.map(column),
    ...(actions
      ? [{ header: 'Ações', className: actionsClassName, actions: true, cell: actions }]
      : []),
  ];
  if (author) {
    const at = columns.findIndex((c) => c.header === COLUMNS.summary.header);
    columns.splice(at + 1, 0, author);
  }

  const filters: ListFilter<T>[] = [
    ...(keys.includes('status')
      ? [{ label: 'Situação', value: (r: T) => STATUS_LABEL[complaintOf(r).status] }]
      : []),
    { label: 'Tipo', value: (r) => complaintOf(r).typeName },
    { label: 'Local', value: (r) => complaintOf(r).locationName },
    ...(keys.includes('due')
      ? [
          {
            label: 'Prazo',
            value: (r: T) => {
              const d = deadlineOf(complaintOf(r));
              return d && DEADLINE_FILTER[d.tone];
            },
          },
        ]
      : []),
  ];

  return (
    <DataList
      {...list}
      noun={['reclamação', 'reclamações']}
      getKey={(row) => complaintOf(row).id}
      columns={columns}
      filters={filters}
      search={(row) => {
        const c = complaintOf(row);
        return [
          c.code != null ? `#${c.code}` : '',
          typeOf(c),
          placeOf(c),
          c.description,
          reasonOf(c) ?? '',
          c.syndicResponse ?? '',
          author?.search(row) ?? '',
        ].join(' ');
      }}
      searchPlaceholder={author ? 'Buscar nº, texto, morador' : 'Buscar nº ou texto'}
      selection={
        selection && {
          ...selection,
          labelOf: (row) => {
            const c = complaintOf(row);
            return `#${c.code} ${typeOf(c)}`;
          },
        }
      }
      onOpen={(row) => navigate(to(row), { state: { from } })}
      card={
        card ??
        ((row) => (
          <ComplaintCard
            c={complaintOf(row)}
            to={to(row)}
            meta={meta?.(row)}
            photoPath={photoPath}
          />
        ))
      }
    />
  );
}
