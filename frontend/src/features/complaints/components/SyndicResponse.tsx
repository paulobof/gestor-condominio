import { formatInstantBR } from '@/lib/date';
import type { Complaint } from '../api/complaintsApi';

export function SyndicResponse({ c }: { c: Complaint }) {
  if (!c.syndicResponse) return null;
  return (
    <section className="space-y-1 rounded-md border-l-4 border-indigo-500 bg-indigo-50 p-3 dark:bg-indigo-950/50">
      <h2 className="text-sm font-semibold">Resposta da síndica</h2>
      <p className="whitespace-pre-wrap">{c.syndicResponse}</p>
      {c.syndicResponseAt && (
        <p className="text-xs text-muted-foreground">
          Atualizada em {formatInstantBR(c.syndicResponseAt)}
        </p>
      )}
    </section>
  );
}
