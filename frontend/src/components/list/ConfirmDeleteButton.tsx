import { useEffect, useRef, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';

/** Excluir em dois toques, no próprio lugar: um toque errado não apaga nada. */
export function ConfirmDeleteButton({
  name,
  onConfirm,
}: {
  /** O que será excluído, para o leitor de tela. */
  name: string;
  onConfirm: () => void | Promise<void>;
}) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);

  const confirm = useRef<HTMLButtonElement>(null);

  // O botão clicado sumiu: sem isto o foco do teclado voltaria ao começo da página.
  useEffect(() => {
    if (asking) confirm.current?.focus();
  }, [asking]);

  if (!asking) {
    return (
      <Button
        type="button"
        variant="outline"
        className="text-destructive"
        aria-label={`Excluir ${name}`}
        onClick={() => setAsking(true)}
      >
        <Trash2 aria-hidden="true" /> Excluir
      </Button>
    );
  }
  return (
    <div role="group" aria-label={`Excluir ${name}?`} className="contents">
      <Button
        type="button"
        variant="destructive"
        ref={confirm}
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          try {
            await onConfirm();
          } finally {
            setBusy(false);
            setAsking(false);
          }
        }}
      >
        Confirmar
      </Button>
      <Button type="button" variant="outline" disabled={busy} onClick={() => setAsking(false)}>
        Cancelar
      </Button>
    </div>
  );
}
