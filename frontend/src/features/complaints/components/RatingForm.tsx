import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { backendMessage, rateComplaint, type Complaint } from '../api/complaintsApi';

/** Avaliação da solução pelo autor (nota 1-5 + comentário), editável. */
export function RatingForm({ c, onSaved }: { c: Complaint; onSaved: (c: Complaint) => void }) {
  const [score, setScore] = useState<number>(c.ratingScore ?? 0);
  const [comment, setComment] = useState(c.ratingComment ?? '');
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    try {
      onSaved(await rateComplaint(c.id, score, comment.trim()));
      toast.success('Avaliação salva. Obrigado!');
    } catch (err) {
      toast.error(backendMessage(err, 'Erro ao salvar a avaliação.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="space-y-2 rounded-md border p-3">
      <h2 className="text-sm font-semibold">
        {c.ratingScore ? 'Sua avaliação' : 'Avalie a solução'}
      </h2>
      <div role="group" aria-label="Nota de 1 a 5" className="flex gap-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            aria-label={`${n} de 5`}
            aria-pressed={score === n}
            onClick={() => setScore(n)}
            className={`min-h-[44px] min-w-[44px] rounded-md text-xl ${
              n <= score ? 'text-amber-500' : 'text-muted-foreground'
            }`}
          >
            ★
          </button>
        ))}
      </div>
      <Label htmlFor="rating-comment">Comentário (opcional)</Label>
      <textarea
        id="rating-comment"
        maxLength={500}
        rows={2}
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        className="w-full rounded-md border p-2 text-sm"
      />
      <Button className="min-h-[44px]" disabled={busy || score < 1} onClick={save}>
        Salvar avaliação
      </Button>
    </section>
  );
}
