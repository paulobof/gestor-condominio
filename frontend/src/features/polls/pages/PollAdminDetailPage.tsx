import { useId, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { DetailLayout, Page } from '@/components/layout/Page';
import { ConfirmDeleteButton } from '@/components/list/ConfirmDeleteButton';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { formatInstantTimeBR, instantToLocalInput, localInputToInstant } from '@/lib/date';
import {
  closePoll,
  deletePoll,
  extendPoll,
  getAdminPoll,
  openPoll,
  pollError,
  type PollAdmin,
} from '../api/pollsApi';
import { ConfirmAction } from '../components/ConfirmAction';
import { PollResults, unitsText } from '../components/PollResults';
import { BackLink, Notice, PollPlaceholder } from '../components/PollShell';
import { PollStatusBadge } from '../components/PollStatusBadge';
import { usePoll } from '../usePoll';

const LIST = '/admin/enquetes';

export function PollAdminDetailPage() {
  const { id = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { poll, setPoll, error, reload } = usePoll<PollAdmin>(id, getAdminPoll);

  if (!poll) return <PollPlaceholder back={LIST} error={error} onRetry={reload} />;

  /** Se a regra recusou, a situação mudou no servidor: recarrega para a tela acompanhar. */
  const run = async (action: () => Promise<PollAdmin>, done: string) => {
    try {
      setPoll(await action());
      toast.success(done);
    } catch (err) {
      toast.error(pollError(err, 'Não foi possível concluir. Tente de novo.'));
      await reload();
    }
  };

  const remove = async () => {
    try {
      await deletePoll(poll.id);
      toast.success('Enquete excluída.');
      navigate(LIST, { replace: true });
    } catch (err) {
      toast.error(pollError(err, 'Não foi possível excluir a enquete.'));
    }
  };

  return (
    <Page variant="detail">
      <BackLink to={LIST} />
      <DetailLayout
        main={
          <>
            <header className="space-y-2">
              <PollStatusBadge status={poll.status} />
              <h1 className="break-words font-heading text-2xl font-semibold">{poll.title}</h1>
              {poll.description && (
                <p className="whitespace-pre-line break-words">{poll.description}</p>
              )}
            </header>
            {poll.status === 'OPEN' && (
              <Notice
                title={`${unitsText(poll.participatingUnits)} ${poll.participatingUnits === 1 ? 'votou' : 'votaram'} até agora`}
              >
                Os votos por opção só aparecem quando a enquete encerra, para todos ao mesmo tempo.
              </Notice>
            )}
            {poll.status === 'CLOSED' ? (
              <PollResults options={poll.options} participatingUnits={poll.participatingUnits} />
            ) : (
              <section aria-labelledby="poll-options" className="space-y-2">
                <h2 id="poll-options" className="font-heading text-lg font-semibold">
                  Opções
                </h2>
                <ol className="list-decimal space-y-1 pl-6">
                  {poll.options.map((o) => (
                    <li key={o.id} className="break-words">
                      {o.label}
                    </li>
                  ))}
                </ol>
              </section>
            )}
          </>
        }
        aside={
          <div className="space-y-4 rounded-lg border bg-card p-4">
            <dl className="space-y-2 text-sm">
              <Fact term="Criada em" value={poll.createdAt} />
              {poll.openedAt && <Fact term="Aberta em" value={poll.openedAt} />}
              <Fact
                term={poll.status === 'CLOSED' ? 'Encerrada em' : 'Encerra em'}
                value={poll.closedAt ?? poll.closesAt}
              />
            </dl>
            <div className="space-y-2">
              {poll.status === 'DRAFT' && (
                <>
                  <ConfirmAction
                    label="Abrir votação"
                    confirmLabel="Abrir agora"
                    onConfirm={() => run(() => openPoll(poll.id), 'Votação aberta.')}
                  >
                    Os moradores já poderão votar. Depois de aberta, a pergunta e as opções não
                    podem mais mudar.
                  </ConfirmAction>
                  <Button asChild variant="outline" className="w-full">
                    <Link to={`${LIST}/${poll.id}/editar`}>Editar rascunho</Link>
                  </Button>
                </>
              )}
              {poll.status === 'OPEN' && (
                <>
                  <ExtendForm
                    key={poll.closesAt}
                    closesAt={poll.closesAt}
                    onExtend={(at) => run(() => extendPoll(poll.id, at), 'Prazo prorrogado.')}
                  />
                  <ConfirmAction
                    label="Encerrar agora"
                    confirmLabel="Encerrar e divulgar"
                    variant="outline"
                    onConfirm={() => run(() => closePoll(poll.id), 'Enquete encerrada.')}
                  >
                    A votação termina e o resultado aparece para todos os moradores. Não dá para
                    reabrir.
                  </ConfirmAction>
                </>
              )}
              <div className="flex flex-wrap gap-2 border-t pt-3">
                <ConfirmDeleteButton name={poll.title} onConfirm={remove} />
              </div>
            </div>
          </div>
        }
      />
    </Page>
  );
}

function Fact({ term, value }: { term: string; value: string }) {
  return (
    <div className="flex flex-wrap justify-between gap-x-3">
      <dt className="text-muted-foreground">{term}</dt>
      <dd className="tabular-nums">{formatInstantTimeBR(value)}</dd>
    </div>
  );
}

function ExtendForm({
  closesAt,
  onExtend,
}: {
  closesAt: string;
  onExtend: (closesAt: string) => Promise<void>;
}) {
  const id = useId();
  const current = instantToLocalInput(closesAt);
  const [value, setValue] = useState(current);
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    await onExtend(localInputToInstant(value));
    setBusy(false);
  };
  return (
    <form onSubmit={submit} className="space-y-2">
      <Label htmlFor={id}>Prorrogar até</Label>
      <Input
        id={id}
        type="datetime-local"
        value={value}
        min={current}
        onChange={(e) => setValue(e.target.value)}
        className="min-h-[44px]"
      />
      {/* Os dois são "yyyy-MM-ddTHH:mm": a ordem do texto é a ordem no tempo. */}
      <Button type="submit" className="w-full" disabled={busy || !value || value <= current}>
        Prorrogar prazo
      </Button>
    </form>
  );
}
