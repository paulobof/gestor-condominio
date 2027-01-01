import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { CalendarClock, CheckCircle2, X } from 'lucide-react';
import { toast } from 'sonner';
import { DataList, type Column } from '@/components/list/DataList';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { formatDateBR } from '@/lib/date';
import { COMMENT_MAX, rateAreas, type AreaStatus, type MyNps, type NpsArea } from '../api/npsApi';
import { AREA_LABEL, AREA_QUESTION } from '../labels';
import { ScorePicker } from './ScorePicker';

type ApiFailure = { response?: { data?: { code?: string; message?: string } } };
type Draft = { score: number | null; comment: string };
type Drafts = Partial<Record<NpsArea, Draft>>;
/** Pedaço da área: as colunas da tabela ou o card inteiro do celular. */
type Part = 'score' | 'comment' | 'status' | 'card';

const EMPTY: Draft = { score: null, comment: '' };
const areas = (n: number) => `${n} ${n === 1 ? 'área' : 'áreas'}`;

/**
 * Todas as áreas num formulário só, com um único envio (o servidor grava todas ou nenhuma). Áreas
 * ainda travadas pela unidade aparecem só para leitura. No computador vira tabela, uma linha por
 * área; no celular, cards empilhados.
 */
export function RatingForm({
  mine,
  onSent,
  onStale,
}: {
  mine: MyNps;
  onSent: (mine: MyNps) => void;
  /** Outro morador da unidade avaliou antes: a tela precisa ser recarregada. */
  onStale: () => void;
}) {
  const id = useId();
  const [drafts, setDrafts] = useState<Drafts>({});
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const confirm = useRef<HTMLButtonElement>(null);
  const submit = useRef<HTMLButtonElement>(null);
  const counter = useRef<HTMLParagraphElement>(null);
  const [sent, setSent] = useState(0);

  const open = mine.areas.filter((a) => a.canRate);
  const filled = open.filter((a) => drafts[a.area]?.score != null);

  // O botão clicado sumiu: sem isto o foco do teclado voltaria ao começo da página.
  useEffect(() => {
    if (asking) confirm.current?.focus();
  }, [asking]);
  // Depois do envio o botão de confirmar some e o de enviar fica desabilitado: o foco vai à contagem.
  useEffect(() => {
    if (sent) counter.current?.focus();
  }, [sent]);

  const draftOf = (area: NpsArea) => drafts[area] ?? EMPTY;
  const edit = (area: NpsArea, change: Partial<Draft>) =>
    setDrafts((d) => ({ ...d, [area]: { ...(d[area] ?? EMPTY), ...change } }));

  const send = async () => {
    setBusy(true);
    try {
      const saved = await rateAreas(
        filled.map(({ area }) => ({
          area,
          score: drafts[area]!.score!,
          comment: drafts[area]!.comment.trim() || null,
        }))
      );
      setDrafts({});
      onSent(saved);
      setSent((n) => n + 1);
      toast.success('Avaliação enviada. Obrigado!');
    } catch (err) {
      const failure = (err as ApiFailure).response?.data;
      toast.error(failure?.message ?? 'Não foi possível enviar a avaliação. Tente de novo.');
      if (failure?.code === 'LOCKED') onStale();
    } finally {
      setBusy(false);
      setAsking(false);
    }
  };

  function renderArea(s: AreaStatus, part: Part) {
    const label = AREA_LABEL[s.area];
    const draft = draftOf(s.area);
    const field = `${id}-${s.area}`;
    const scorePicker = (compact: boolean) => (
      <div className={compact ? 'flex items-center gap-1' : 'space-y-2'}>
        <ScorePicker
          name={`${field}-score`}
          legend={compact ? `Nota para ${label}` : AREA_QUESTION[s.area]}
          value={draft.score}
          onChange={(score) => edit(s.area, { score })}
          disabled={asking || busy}
          compact={compact}
        />
        {draft.score !== null && (
          <Button
            type="button"
            variant="ghost"
            size={compact ? 'icon' : 'sm'}
            className={compact ? 'h-11 w-8 shrink-0 pointer-coarse:w-11' : 'min-h-[44px]'}
            aria-label={`Limpar nota de ${label}`}
            disabled={asking || busy}
            onClick={() => edit(s.area, { score: null, comment: '' })}
          >
            <X aria-hidden="true" />
            {!compact && 'Limpar nota'}
          </Button>
        )}
      </div>
    );
    const comment = (compact: boolean) => (
      <div className="space-y-1">
        {!compact && <Label htmlFor={`${field}-comment`}>Comentário (opcional)</Label>}
        <Textarea
          id={`${field}-comment`}
          aria-label={compact ? `Comentário sobre ${label} (opcional)` : undefined}
          aria-describedby={`${id}-anonymous`}
          placeholder={compact && draft.score === null ? 'Dê uma nota antes' : undefined}
          maxLength={COMMENT_MAX}
          rows={compact ? 2 : 3}
          className={compact ? 'min-h-11 resize-y py-1.5' : undefined}
          value={draft.comment}
          disabled={asking || busy || draft.score === null}
          onChange={(e) => edit(s.area, { comment: e.target.value })}
        />
        <p className="text-right text-xs tabular-nums text-muted-foreground">
          {draft.comment.length}/{COMMENT_MAX}
        </p>
      </div>
    );

    if (part === 'score') {
      return s.canRate ? scorePicker(true) : <Given status={s} />;
    }
    if (part === 'comment') {
      if (s.canRate) return comment(true);
      return s.mine?.comment ? (
        <p className="whitespace-pre-line break-words text-muted-foreground">{s.mine.comment}</p>
      ) : (
        <span className="text-muted-foreground">—</span>
      );
    }
    if (part === 'status') {
      return (
        <div className="space-y-1">
          {s.canRate && s.availableFrom && <Given status={s} />}
          <Situation status={s} />
        </div>
      );
    }
    return (
      <li>
        <section
          aria-labelledby={`${field}-title`}
          className="flex h-full flex-col gap-3 rounded-lg border bg-card p-4"
        >
          <h2 id={`${field}-title`} className="font-heading text-lg font-semibold">
            {label}
          </h2>
          {s.availableFrom && (
            <div className="space-y-2 text-sm">
              <Given status={s} />
              {s.mine?.comment && (
                <p className="whitespace-pre-line break-words border-l-2 pl-3 text-muted-foreground">
                  {s.mine.comment}
                </p>
              )}
              <Situation status={s} />
            </div>
          )}
          {s.canRate && (
            <>
              {scorePicker(false)}
              {draft.score !== null && comment(false)}
            </>
          )}
        </section>
      </li>
    );
  }

  const list = <AreaList rows={mine.areas} render={renderArea} />;
  if (open.length === 0) {
    return (
      <div className="space-y-3">
        <p className="rounded-lg border bg-card p-4 text-sm">
          Sua unidade já avaliou todas as áreas. Volte quando elas forem liberadas.
        </p>
        {list}
      </div>
    );
  }

  return (
    <form
      aria-label="Formulário de avaliação"
      onSubmit={(e) => {
        e.preventDefault();
        if (filled.length > 0) setAsking(true);
      }}
      className="space-y-3"
    >
      <p className="text-sm text-muted-foreground">
        Dê nota de 0 (não recomendaria) a 10 (recomendaria com certeza) às áreas que quiser e envie
        tudo de uma vez. <span id={`${id}-anonymous`}>Nos comentários, não se identifique.</span>
      </p>
      {list}

      <div
        role="group"
        aria-label="Enviar avaliação"
        className="sticky bottom-0 z-20 flex flex-wrap items-center gap-3 rounded-lg border bg-background/95 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-4px_12px_rgb(0_0_0/0.08)] backdrop-blur"
      >
        {asking ? (
          <>
            <p id={`${id}-confirm`} className="min-w-0 flex-1 text-sm">
              <strong className="block">Enviar a avaliação de {areas(filled.length)}?</strong>
              Sua unidade só poderá mudar essas notas e comentários daqui a 3 meses.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                ref={confirm}
                type="button"
                className="min-h-[44px]"
                aria-describedby={`${id}-confirm`}
                disabled={busy}
                onClick={send}
              >
                Confirmar envio
              </Button>
              <Button
                type="button"
                variant="outline"
                className="min-h-[44px]"
                disabled={busy}
                onClick={() => {
                  setAsking(false);
                  submit.current?.focus();
                }}
              >
                Voltar
              </Button>
            </div>
          </>
        ) : (
          <>
            <p
              ref={counter}
              role="status"
              tabIndex={-1}
              className="min-w-0 flex-1 text-sm tabular-nums outline-none"
            >
              {filled.length} de {areas(open.length)} preenchidas
            </p>
            <Button
              ref={submit}
              type="submit"
              className="min-h-[44px]"
              disabled={filled.length === 0}
            >
              Enviar avaliação
            </Button>
          </>
        )}
      </div>
    </form>
  );
}

function AreaList({
  rows,
  render,
}: {
  rows: AreaStatus[];
  render: (s: AreaStatus, part: Part) => ReactNode;
}) {
  const columns: Column<AreaStatus>[] = [
    {
      header: 'Área',
      className: 'w-32',
      cell: (s) => <span className="text-sm font-medium">{AREA_LABEL[s.area]}</span>,
    },
    { header: 'Nota', className: 'w-[27.5rem]', cell: (s) => render(s, 'score') },
    { header: 'Comentário', cell: (s) => render(s, 'comment') },
    { header: 'Situação', className: 'w-48', cell: (s) => render(s, 'status') },
  ];
  return (
    <DataList
      rows={rows}
      getKey={(s) => s.area}
      caption="Avaliação das áreas"
      columns={columns}
      card={(s) => render(s, 'card')}
    />
  );
}

/** A nota em vigor: a própria pessoa vê a sua; outro morador da unidade, só que já avaliaram. */
function Given({ status: { canRate, availableFrom, mine } }: { status: AreaStatus }) {
  if (!availableFrom) return <span className="text-muted-foreground">—</span>;
  return (
    <p className="flex items-start gap-2 text-sm font-medium">
      <CheckCircle2 aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
      {!mine
        ? 'Sua unidade já avaliou esta área.'
        : canRate
          ? `Sua avaliação anterior: nota ${mine.score}`
          : `Sua nota: ${mine.score}`}
    </p>
  );
}

function Situation({ status: { canRate, availableFrom } }: { status: AreaStatus }) {
  if (!availableFrom) return <span>Liberada</span>;
  return (
    <p className="flex items-start gap-2 text-sm text-muted-foreground">
      <CalendarClock aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
      {canRate
        ? 'Já se passaram 3 meses: você pode avaliar de novo.'
        : `Você poderá alterar a partir de ${formatDateBR(availableFrom)}.`}
    </p>
  );
}
