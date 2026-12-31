import type { Complaint } from '../api/complaintsApi';

/** Por que a reclamação foi recusada pela gestão ou reprovada pela síndica. */
export function OutcomeReason({ c }: { c: Complaint }) {
  if (c.status === 'REJECTED' && c.rejectionReason) {
    return <p className="text-sm text-red-800 dark:text-red-300">Motivo: {c.rejectionReason}</p>;
  }
  if (c.status === 'DISAPPROVED' && c.disapprovalReason) {
    return (
      <p className="text-sm text-rose-800 dark:text-rose-300">
        Motivo da reprovação: {c.disapprovalReason}
      </p>
    );
  }
  return null;
}
