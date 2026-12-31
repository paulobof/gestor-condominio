import { daysBetween, formatDateBR, formatInstantBR, todayIsoSP } from '@/lib/date';
import {
  CANCELLABLE,
  type Complaint,
  type ComplaintProgress,
  type ComplaintStatus,
} from './api/complaintsApi';

/** Prazo a até tantos dias já aparece como "vencendo". */
const SOON_DAYS = 3;
export const NO_DUE_DATE = 'A síndica ainda não definiu';

export type DeadlineTone = 'none' | 'ok' | 'soon' | 'overdue' | 'closed';

export interface Deadline {
  tone: DeadlineTone;
  text: string;
  /** Situação do prazo por extenso ("Vencido há 9 dias"): nunca só a cor. */
  note?: string;
}

export interface TimelineStep {
  key: 'sent' | 'reopened' | 'received' | 'accepted' | 'forwarded' | 'due' | 'end';
  label: string;
  state: 'done' | 'current' | 'pending' | 'soon' | 'overdue';
  /** Instante da etapa cumprida; as pendentes não têm. */
  at?: string;
  text?: string;
  note?: string;
}

/** Quantas das etapas da gestão (recebida, aceita, enviada) a situação atual já cumpriu. */
const REACHED: Record<ComplaintStatus, number> = {
  OPEN: 0,
  IN_REVIEW: 1,
  READY: 2,
  FORWARDED: 3,
  RESOLVED: 3,
  DISAPPROVED: 3,
  REJECTED: 0,
};

const END_LABEL: Partial<Record<ComplaintStatus, string>> = {
  RESOLVED: 'Resolvida',
  DISAPPROVED: 'Reprovada pela síndica',
  REJECTED: 'Recusada pela gestão',
};

export function progressOf(c: Complaint): ComplaintProgress {
  return (
    c.progress ?? {
      reopenedAt: null,
      receivedAt: null,
      acceptedAt: null,
      // Reaberta guarda a data do envio anterior: só vale depois de enviada de novo.
      forwardedAt: CANCELLABLE.includes(c.status) ? null : c.forwardedAt,
      closedAt: c.resolvedAt,
    }
  );
}

const days = (n: number) => `${n} ${n === 1 ? 'dia' : 'dias'}`;

/** Prazo de conclusão, ou nulo quando ele não se aplica (recusada na triagem). */
export function deadlineOf(c: Complaint, today = todayIsoSP()): Deadline | null {
  if (c.status === 'REJECTED') return null;
  if (END_LABEL[c.status]) {
    return { tone: 'closed', text: c.dueDate ? formatDateBR(c.dueDate) : 'Não foi definido' };
  }
  if (!c.dueDate) return { tone: 'none', text: NO_DUE_DATE };
  const left = daysBetween(today, c.dueDate);
  const text = formatDateBR(c.dueDate);
  if (left < 0) return { tone: 'overdue', text, note: `Vencido há ${days(-left)}` };
  if (left === 0) return { tone: 'soon', text, note: 'Vence hoje' };
  if (left <= SOON_DAYS) return { tone: 'soon', text, note: `Vence em ${days(left)}` };
  return { tone: 'ok', text, note: `Faltam ${days(left)}` };
}

/** Etapas do ciclo atual, da abertura ao desfecho, com as que ainda faltam. */
export function timelineOf(c: Complaint, today = todayIsoSP()): TimelineStep[] {
  const p = progressOf(c);
  const endLabel = END_LABEL[c.status];
  const steps: TimelineStep[] = [{ key: 'sent', label: 'Enviada', state: 'done', at: c.createdAt }];
  if (p.reopenedAt) {
    steps.push({
      key: 'reopened',
      label: 'Reaberta pelo morador',
      state: 'done',
      at: p.reopenedAt,
      note: 'As próximas datas são deste novo ciclo.',
    });
  }
  const managed = [
    ['received', 'Recebida pela gestão', p.receivedAt],
    ['accepted', 'Aceita pela gestão', p.acceptedAt],
    ['forwarded', 'Enviada para a síndica', p.forwardedAt],
  ] as const;
  managed.forEach(([key, label, at], i) => {
    if (at) steps.push({ key, label, state: 'done', at });
    else if (REACHED[c.status] > i) {
      steps.push({ key, label, state: 'done', text: 'Data não registrada' });
    } else if (!endLabel) steps.push({ key, label, state: 'pending' });
  });

  // O passo atual é a última etapa cumprida.
  const reached = steps.filter((s) => s.state === 'done');
  if (!endLabel) reached[reached.length - 1].state = 'current';

  const due = deadlineOf(c, today);
  if (due) {
    const state = due.tone === 'overdue' || due.tone === 'soon' ? due.tone : 'pending';
    steps.push({
      key: 'due',
      label: 'Prazo de conclusão',
      state: due.tone === 'closed' ? 'done' : state,
      text: due.text,
      note: due.note,
    });
  }
  steps.push(
    endLabel
      ? {
          key: 'end',
          label: endLabel,
          state: 'current',
          ...(p.closedAt ? { at: p.closedAt } : { text: 'Data não registrada' }),
        }
      : { key: 'end', label: 'Conclusão', state: 'pending' }
  );
  return steps;
}

/** Resumo para listas: a última etapa cumprida com a data ("Aceita pela gestão em 22/12/2026"). */
export function latestStepOf(c: Complaint): {
  label: string;
  date: string | null;
  /** Data da reabertura, quando a etapa é de um novo ciclo. */
  reopened: string | null;
} {
  const step = timelineOf(c).find((s) => s.state === 'current')!;
  return {
    label: step.label,
    date: step.at ? formatInstantBR(step.at) : null,
    reopened: c.progress?.reopenedAt ? formatInstantBR(c.progress.reopenedAt) : null,
  };
}
