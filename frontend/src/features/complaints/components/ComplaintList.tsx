import type { ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { DataList, type Column } from '@/components/list/DataList';
import { formatInstantBR } from '@/lib/date';
import { useListLocation } from '@/lib/useBackTo';
import type { Complaint } from '../api/complaintsApi';
import { latestStepOf } from '../timeline';
import { ComplaintCard } from './ComplaintCard';
import { ComplaintThumbnail } from './ComplaintThumbnail';
import { DeadlineText } from './DeadlineText';
import { OutcomeReason } from './OutcomeReason';
import { StatusBadge } from './StatusBadge';

interface Props<T> {
  rows: T[];
  caption: string;
  complaintOf: (row: T) => Complaint;
  /** Base do endereço do detalhe, sem a barra final. */
  basePath: string;
  /** Informação só da tela (ex.: autor e unidade na gestão). */
  meta?: (row: T) => ReactNode;
  photoPath?: (complaintId: string, photoId: string) => string;
}

/** Reclamações em linhas com situação, datas e prazo (computador) ou em cards (celular). */
export function ComplaintList<T>({
  rows,
  caption,
  complaintOf,
  basePath,
  meta,
  photoPath,
}: Props<T>) {
  const from = useListLocation();
  const navigate = useNavigate();
  const to = (row: T) => `${basePath}/${complaintOf(row).id}`;

  const columns: Column<T>[] = [
    {
      header: 'Reclamação',
      cell: (row) => {
        const c = complaintOf(row);
        return (
          <div className="flex items-start gap-3">
            <ComplaintThumbnail c={c} photoPath={photoPath} size="sm" />
            <div className="min-w-0 space-y-0.5">
              <Link
                to={to(row)}
                state={{ from }}
                className="rounded font-medium hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className="tabular-nums text-muted-foreground">#{c.code}</span> {c.typeName} ›{' '}
                {c.subtypeName}
              </Link>
              <p className="text-muted-foreground">
                {c.locationName}
                {c.locationDetail ? ` — ${c.locationDetail}` : ''}
              </p>
              {meta?.(row)}
              <OutcomeReason c={c} />
            </div>
          </div>
        );
      },
    },
    {
      header: 'Situação',
      className: 'w-40',
      cell: (row) => <StatusBadge status={complaintOf(row).status} />,
    },
    {
      header: 'Enviada',
      className: 'w-28 tabular-nums',
      cell: (row) => formatInstantBR(complaintOf(row).createdAt),
    },
    {
      header: 'Última etapa',
      className: 'w-48',
      wideOnly: true,
      cell: (row) => {
        const { label, date, reopened } = latestStepOf(complaintOf(row));
        return (
          <>
            <span className="block">{label}</span>
            <span className="block tabular-nums text-muted-foreground">{date}</span>
            {reopened && (
              <span className="block text-muted-foreground">Reaberta em {reopened}</span>
            )}
          </>
        );
      },
    },
    {
      header: 'Prazo de conclusão',
      className: 'w-44',
      cell: (row) => <DeadlineText c={complaintOf(row)} />,
    },
  ];

  return (
    <DataList
      rows={rows}
      getKey={(row) => complaintOf(row).id}
      caption={caption}
      columns={columns}
      onOpen={(row) => navigate(to(row), { state: { from } })}
      card={(row) => (
        <ComplaintCard c={complaintOf(row)} to={to(row)} meta={meta?.(row)} photoPath={photoPath} />
      )}
    />
  );
}
