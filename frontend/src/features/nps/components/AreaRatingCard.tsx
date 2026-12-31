import { useEffect, useId, useRef, useState } from 'react';
import { CalendarClock, CheckCircle2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { formatDateBR } from '@/lib/date';
import { COMMENT_MAX, rateArea, type AreaStatus } from '../api/npsApi';
import { AREA_LABEL, AREA_QUESTION } from '../labels';
import { ScorePicker } from './ScorePicker';

type ApiFailure = { response?: { data?: { code?: string; message?: string } } };

/** Uma área: avaliar (com confirmação) ou ver que já foi avaliada e quando dá para mudar. */
export function AreaRatingCard({
  status,
  onSaved,
  onLocked,
}: {
  status: AreaStatus;
  onSaved: (status: AreaStatus) => void;
  /** Outro morador da unidade avaliou antes: a tela precisa ser atualizada. */
  onLocked: () => void;
}) {
  const id = useId();
  const [score, setScore] = useState<number | null>(null);
  const [comment, setComment] = useState('');
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const title = useRef<HTMLHeadingElement>(null);
  const confirm = useRef<HTMLButtonElement>(null);
  const label = AREA_LABEL[status.area];

  // O botão clicado sumiu: sem isto o foco do teclado voltaria ao começo da página.
  useEffect(() => {
    if (asking) confirm.current?.focus();
  }, [asking]);

  const send = async () => {
    if (score === null) return;
    setBusy(true);
    try {
      const saved = await rateArea(status.area, score, comment.trim());
      setScore(null);
      setComment('');
      onSaved(saved);
      toast.success(`Avaliação de ${label} enviada. Obrigado!`);
      title.current?.focus();
    } catch (err) {
      const failure = (err as ApiFailure).response?.data;
      toast.error(failure?.message ?? 'Não foi possível enviar a avaliação. Tente de novo.');
      if (failure?.code === 'LOCKED') onLocked();
    } finally {
      setBusy(false);
      setAsking(false);
    }
  };

  return (
    <section
      aria-labelledby={`${id}-title`}
      className="flex flex-col gap-3 rounded-lg border bg-card p-4"
    >
      <h2
        ref={title}
        id={`${id}-title`}
        tabIndex={-1}
        className="font-heading text-lg font-semibold outline-none"
      >
        {label}
      </h2>

      {status.availableFrom && <Rated status={status} />}

      {status.canRate && (
        <>
          <ScorePicker
            name={`${id}-score`}
            legend={AREA_QUESTION[status.area]}
            value={score}
            onChange={setScore}
            disabled={asking}
          />
          {score !== null && (
            <div className="space-y-1">
              <Label htmlFor={`${id}-comment`}>Comentário (opcional)</Label>
              <Textarea
                id={`${id}-comment`}
                aria-describedby={`${id}-hint`}
                maxLength={COMMENT_MAX}
                rows={3}
                value={comment}
                disabled={asking}
                onChange={(e) => setComment(e.target.value)}
              />
              <p
                id={`${id}-hint`}
                className="flex justify-between gap-3 text-xs text-muted-foreground"
              >
                <span>A gestão lê, sem saber quem escreveu. Não se identifique.</span>
                <span className="shrink-0 tabular-nums">
                  {comment.length}/{COMMENT_MAX}
                </span>
              </p>
            </div>
          )}
          {asking ? (
            <div
              role="group"
              aria-label={`Confirmar avaliação de ${label}`}
              className="space-y-3 rounded-md border border-primary/60 bg-background p-3"
            >
              <p id={`${id}-confirm`} className="text-sm">
                <strong className="block">
                  Enviar nota {score} para {label}?
                </strong>
                Sua unidade só poderá mudar a nota e o comentário daqui a 3 meses.
              </p>
              <div className="flex flex-wrap gap-2">
                <Button
                  ref={confirm}
                  type="button"
                  aria-describedby={`${id}-confirm`}
                  disabled={busy}
                  onClick={send}
                >
                  Confirmar envio
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={() => setAsking(false)}
                >
                  Voltar
                </Button>
              </div>
            </div>
          ) : (
            <Button
              type="button"
              className="mt-auto self-start"
              disabled={score === null}
              aria-label={`Enviar avaliação de ${label}`}
              onClick={() => setAsking(true)}
            >
              Enviar avaliação
            </Button>
          )}
        </>
      )}
    </section>
  );
}

function Rated({ status: { canRate, availableFrom, mine } }: { status: AreaStatus }) {
  return (
    <div className="space-y-2 text-sm">
      <p className="flex items-start gap-2 font-medium">
        <CheckCircle2 aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
        {!mine
          ? 'Sua unidade já avaliou esta área.'
          : canRate
            ? `Sua avaliação anterior: nota ${mine.score}`
            : `Sua nota: ${mine.score}`}
      </p>
      {mine?.comment && (
        <p className="whitespace-pre-line break-words border-l-2 pl-3 text-muted-foreground">
          {mine.comment}
        </p>
      )}
      <p className="flex items-start gap-2 text-muted-foreground">
        <CalendarClock aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
        {canRate
          ? 'Já se passaram 3 meses: você pode avaliar de novo.'
          : `Você poderá alterar a partir de ${formatDateBR(availableFrom)}.`}
      </p>
    </div>
  );
}
