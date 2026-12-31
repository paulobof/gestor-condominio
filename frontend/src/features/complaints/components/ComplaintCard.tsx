import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import { useListLocation } from '@/lib/useBackTo';
import type { Complaint } from '../api/complaintsApi';
import { latestStepOf } from '../timeline';
import { ComplaintThumbnail } from './ComplaintThumbnail';
import { DeadlineText } from './DeadlineText';
import { OutcomeReason } from './OutcomeReason';
import { StatusBadge } from './StatusBadge';

/** Reclamação no celular: situação, o que é, última etapa com data e prazo. */
export function ComplaintCard({
  c,
  to,
  meta,
  photoPath,
}: {
  c: Complaint;
  to: string;
  /** Linha extra da tela (ex.: autor e última cobrança, só na gestão). */
  meta?: ReactNode;
  photoPath?: (complaintId: string, photoId: string) => string;
}) {
  const from = useListLocation();
  const latest = latestStepOf(c);
  return (
    <li>
      <Link
        to={to}
        state={{ from }}
        className="flex h-full min-h-[44px] flex-col gap-2 rounded-lg border bg-card p-3 transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <div className="flex gap-3">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium tabular-nums text-muted-foreground">
                {c.code != null ? `#${c.code}` : ''}
              </span>
              <StatusBadge status={c.status} />
            </div>
            <p className="font-medium">
              {c.typeName} › {c.subtypeName}
            </p>
            <p className="text-sm text-muted-foreground">
              {c.locationName}
              {c.locationDetail ? ` — ${c.locationDetail}` : ''}
            </p>
            {meta}
          </div>
          <ComplaintThumbnail c={c} photoPath={photoPath} />
        </div>
        <p className="line-clamp-2 break-words text-sm">{c.description}</p>
        {c.syndicResponse && (
          <p className="line-clamp-2 border-l-2 border-indigo-500 pl-2 text-sm">
            Síndica: {c.syndicResponse}
          </p>
        )}
        <OutcomeReason c={c} />
        <div className="mt-auto space-y-1 border-t pt-2">
          <p className="flex items-start gap-1.5 text-sm">
            <CheckCircle2 aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            <span className="tabular-nums">
              {latest.label}
              {latest.date && ` em ${latest.date}`}
              {latest.reopened && (
                <span className="block text-muted-foreground">Reaberta em {latest.reopened}</span>
              )}
            </span>
          </p>
          <DeadlineText c={c} label />
        </div>
      </Link>
    </li>
  );
}
