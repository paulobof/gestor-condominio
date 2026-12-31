import { STATUS_LABEL, type PollStatus } from '../api/pollsApi';

const TONE: Record<PollStatus, string> = {
  DRAFT: 'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-100',
  OPEN: 'bg-green-100 text-green-900 dark:bg-green-950 dark:text-green-200',
  CLOSED: 'bg-blue-100 text-blue-900 dark:bg-blue-950 dark:text-blue-200',
};

export function PollStatusBadge({ status }: { status: PollStatus }) {
  return (
    <span
      className={`inline-flex w-fit rounded-xl px-2 py-0.5 text-xs font-medium ${TONE[status]}`}
    >
      {STATUS_LABEL[status]}
    </span>
  );
}
