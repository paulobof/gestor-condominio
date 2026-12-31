import { STATUS_LABEL, type ComplaintStatus } from '../api/complaintsApi';

const TONE: Record<ComplaintStatus, string> = {
  OPEN: 'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-100',
  IN_REVIEW: 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200',
  READY: 'bg-blue-100 text-blue-900 dark:bg-blue-950 dark:text-blue-200',
  FORWARDED: 'bg-indigo-100 text-indigo-900 dark:bg-indigo-950 dark:text-indigo-200',
  RESOLVED: 'bg-green-100 text-green-900 dark:bg-green-950 dark:text-green-200',
  REJECTED: 'bg-red-100 text-red-900 dark:bg-red-950 dark:text-red-200',
  DISAPPROVED: 'bg-rose-100 text-rose-900 dark:bg-rose-950 dark:text-rose-200',
};

export function StatusBadge({ status }: { status: ComplaintStatus }) {
  return (
    <span
      className={`inline-flex w-fit rounded-xl px-2 py-0.5 text-xs font-medium ${TONE[status]}`}
    >
      {STATUS_LABEL[status]}
    </span>
  );
}
