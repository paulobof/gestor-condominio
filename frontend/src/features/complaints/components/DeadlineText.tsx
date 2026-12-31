import { AlertTriangle, CalendarClock, Clock } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { Complaint } from '../api/complaintsApi';
import { deadlineOf, type DeadlineTone } from '../timeline';

const TONE: Record<DeadlineTone, string> = {
  none: 'text-muted-foreground',
  ok: '',
  closed: 'text-muted-foreground',
  soon: 'font-semibold text-amber-800 dark:text-amber-300',
  overdue: 'font-semibold text-destructive',
};

/** Prazo nas listas: data e, por extenso, se venceu ou está vencendo (com ícone, não só cor). */
export function DeadlineText({ c, label = false }: { c: Complaint; label?: boolean }) {
  const d = deadlineOf(c);
  if (!d) return label ? null : <span className="text-muted-foreground">Não se aplica</span>;
  const alert = d.tone === 'soon' || d.tone === 'overdue';
  const Icon = d.tone === 'overdue' ? AlertTriangle : d.tone === 'soon' ? Clock : CalendarClock;
  return (
    <span className={cn('flex items-start gap-1.5 text-sm', TONE[d.tone])}>
      {(alert || label) && <Icon aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />}
      <span className="flex flex-wrap gap-x-1.5 tabular-nums">
        <span>{label ? `Prazo: ${d.text}` : d.text}</span>
        {alert && <span>{d.note}</span>}
      </span>
    </span>
  );
}
