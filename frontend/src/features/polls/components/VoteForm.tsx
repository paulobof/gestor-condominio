import { useState } from 'react';
import { Lock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { PollOption } from '../api/pollsApi';

/** Escolha única em botões grandes. `current`: voto atual, quando é de quem está logado. */
export function VoteForm({
  options,
  current,
  changing,
  busy,
  onVote,
  onCancel,
}: {
  options: PollOption[];
  current?: string;
  changing: boolean;
  busy: boolean;
  onVote: (optionId: string) => void;
  onCancel: () => void;
}) {
  const [picked, setPicked] = useState(current ?? '');
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (picked) onVote(picked);
      }}
    >
      <fieldset className="space-y-3">
        <legend className="mb-3 font-heading text-lg font-semibold">
          {changing ? 'Escolha o novo voto da sua unidade' : 'Escolha uma opção'}
        </legend>
        {options.map((o) => (
          <label
            key={o.id}
            className="flex min-h-14 cursor-pointer items-center gap-3 rounded-lg border-2 bg-card px-4 py-3 text-base transition-colors hover:bg-muted/60 has-[:checked]:border-primary has-[:checked]:bg-primary/10 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:focus-visible]:ring-offset-2 has-[:focus-visible]:ring-offset-background"
          >
            <input
              type="radio"
              name="option"
              value={o.id}
              checked={picked === o.id}
              onChange={() => setPicked(o.id)}
              className="h-5 w-5 shrink-0 accent-primary"
            />
            <span className="min-w-0 break-words">{o.label}</span>
          </label>
        ))}
      </fieldset>
      <p className="flex gap-2 text-sm text-muted-foreground">
        <Lock aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
        <span>
          O voto é secreto e vale por unidade. Ninguém vê a escolha, nem a administração; só os
          totais aparecem, depois do encerramento.
        </span>
      </p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button
          type="submit"
          disabled={!picked || busy || picked === current}
          className="h-12 text-base lg:h-12 sm:min-w-48"
        >
          {busy ? 'Enviando…' : changing ? 'Confirmar troca' : 'Confirmar voto'}
        </Button>
        {changing && (
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            className="h-12 text-base lg:h-12"
            onClick={onCancel}
          >
            Manter como está
          </Button>
        )}
      </div>
    </form>
  );
}
