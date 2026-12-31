import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Page } from '@/components/layout/Page';
import { Button } from '@/components/ui/button';
import { formatInstantTimeBR } from '@/lib/date';
import { getPoll, pollError, votePoll, type Poll } from '../api/pollsApi';
import { PollResults } from '../components/PollResults';
import { BackLink, Notice, PollPlaceholder } from '../components/PollShell';
import { PollStatusBadge } from '../components/PollStatusBadge';
import { VoteForm } from '../components/VoteForm';
import { usePoll } from '../usePoll';

export function PollDetailPage() {
  const { id = '' } = useParams<{ id: string }>();
  const { poll, setPoll, error, reload } = usePoll<Poll>(id, getPoll);

  if (!poll) return <PollPlaceholder back="/enquetes" error={error} onRetry={reload} />;

  return (
    <Page variant="reading">
      <BackLink to="/enquetes" />
      <header className="space-y-2">
        <PollStatusBadge status={poll.status} />
        <h1 className="break-words font-heading text-2xl font-semibold">{poll.title}</h1>
        <p className="text-muted-foreground">
          {poll.status === 'OPEN'
            ? `Encerra em ${formatInstantTimeBR(poll.closesAt)}`
            : `Encerrada em ${formatInstantTimeBR(poll.closedAt ?? poll.closesAt)}`}
        </p>
        {poll.description && <p className="whitespace-pre-line break-words">{poll.description}</p>}
      </header>
      {poll.status === 'CLOSED' ? (
        <PollResults
          options={poll.options}
          participatingUnits={poll.participatingUnits ?? 0}
          myOptionId={poll.myOptionId}
        />
      ) : (
        <Voting poll={poll} onVoted={setPoll} onStale={reload} />
      )}
    </Page>
  );
}

function Voting({
  poll,
  onVoted,
  onStale,
}: {
  poll: Poll;
  onVoted: (poll: Poll) => void;
  /** A situação mudou no servidor (outro morador votou, a enquete encerrou). */
  onStale: () => void;
}) {
  const [changing, setChanging] = useState(false);
  const [busy, setBusy] = useState(false);
  const { canVote, unitVoted, votedByMe } = poll.participation;

  const vote = async (optionId: string) => {
    setBusy(true);
    try {
      onVoted(await votePoll(poll.id, optionId, changing));
      toast.success(changing ? 'Voto trocado.' : 'Voto registrado.');
      setChanging(false);
    } catch (err) {
      toast.error(pollError(err, 'Não foi possível registrar o voto. Tente de novo.'));
      setChanging(false);
      onStale();
    } finally {
      setBusy(false);
    }
  };

  if (!canVote) {
    return (
      <>
        <Notice title="Você não pode votar nesta enquete">
          O voto é por unidade, e o seu cadastro não está ligado a nenhuma. Quando a enquete
          encerrar, você também verá o resultado aqui.
        </Notice>
        <OptionList poll={poll} />
      </>
    );
  }
  if (unitVoted && !changing) {
    const mine = poll.options.find((o) => o.id === poll.myOptionId);
    return (
      <>
        <Notice title={votedByMe ? 'Seu voto está registrado' : 'Sua unidade já votou'}>
          {mine ? (
            <p>
              Você votou em <strong className="text-foreground">{mine.label}</strong>. Só você vê
              esta informação.
            </p>
          ) : (
            <p>
              Outro morador votou pela unidade. A escolha é secreta, mas você pode trocar o voto.
            </p>
          )}
          <p>
            O resultado aparece aqui depois do encerramento. Até lá, a unidade pode trocar o voto.
          </p>
        </Notice>
        <Button
          variant="outline"
          className="h-12 w-full text-base sm:w-auto lg:h-12"
          onClick={() => setChanging(true)}
        >
          Trocar voto
        </Button>
      </>
    );
  }
  return (
    <VoteForm
      options={poll.options}
      current={poll.myOptionId}
      changing={changing}
      busy={busy}
      onVote={vote}
      onCancel={() => setChanging(false)}
    />
  );
}

function OptionList({ poll }: { poll: Poll }) {
  return (
    <section aria-labelledby="poll-options" className="space-y-2">
      <h2 id="poll-options" className="font-heading text-lg font-semibold">
        Opções
      </h2>
      <ul className="list-disc space-y-1 pl-5">
        {poll.options.map((o) => (
          <li key={o.id} className="break-words">
            {o.label}
          </li>
        ))}
      </ul>
    </section>
  );
}
