import { AlertTriangle, CalendarClock, Check, Circle, Clock } from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatInstantTimeBR } from '@/lib/date';
import type { Complaint } from '../api/complaintsApi';
import { timelineOf, type TimelineStep } from '../timeline';

const MARKER: Record<TimelineStep['state'], string> = {
  done: 'border-primary bg-primary/10 text-primary',
  current: 'border-primary bg-primary text-primary-foreground',
  pending: 'border-dashed border-muted-foreground/60 text-muted-foreground',
  soon: 'border-amber-600 bg-amber-100 text-amber-900 dark:border-amber-400 dark:bg-amber-950 dark:text-amber-200',
  overdue: 'border-destructive bg-destructive text-destructive-foreground',
};

function Icon({ step }: { step: TimelineStep }) {
  const cls = 'h-3.5 w-3.5';
  if (step.state === 'overdue') return <AlertTriangle className={cls} />;
  if (step.state === 'soon') return <Clock className={cls} />;
  if (step.key === 'due') return <CalendarClock className={cls} />;
  if (step.state === 'pending') return <Circle className="h-2 w-2" />;
  return <Check className={cls} strokeWidth={3} />;
}

/** Andamento da reclamação, etapa por etapa, com a data de cada uma (America/Sao_Paulo). */
export function ComplaintTimeline({ c }: { c: Complaint }) {
  const steps = timelineOf(c);
  return (
    <ol aria-label="Andamento">
      {steps.map((s, i) => {
        const reached = s.state === 'done' || s.state === 'current';
        const alert = s.state === 'overdue' || s.state === 'soon';
        return (
          <li
            key={s.key}
            aria-current={s.state === 'current' ? 'step' : undefined}
            className="relative flex gap-3 pb-4 last:pb-0"
          >
            {i < steps.length - 1 && (
              <span
                aria-hidden="true"
                className={cn(
                  'absolute bottom-0 left-[13px] top-7 w-0.5',
                  s.state === 'done' ? 'bg-primary/40' : 'bg-border'
                )}
              />
            )}
            <span
              aria-hidden="true"
              className={cn(
                'flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2',
                MARKER[s.state]
              )}
            >
              <Icon step={s} />
            </span>
            <div className="min-w-0 pt-0.5 text-sm">
              <p className={cn('font-medium', !reached && !alert && 'text-muted-foreground')}>
                {s.label}
              </p>
              <p className={cn('tabular-nums', !alert && 'text-muted-foreground')}>
                {s.at ? (
                  <time dateTime={s.at}>{formatInstantTimeBR(s.at)}</time>
                ) : (
                  (s.text ?? 'Pendente')
                )}
              </p>
              {s.note && (
                <p
                  className={cn(
                    s.state === 'overdue' && 'font-semibold text-destructive',
                    s.state === 'soon' && 'font-semibold text-amber-800 dark:text-amber-300',
                    !alert && 'text-muted-foreground'
                  )}
                >
                  {s.note}
                </p>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
