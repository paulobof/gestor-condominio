import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';

/** Ação sem volta: o primeiro toque explica o efeito, o segundo confirma. */
export function ConfirmAction({
  label,
  confirmLabel,
  variant = 'default',
  children,
  onConfirm,
}: {
  label: string;
  confirmLabel: string;
  variant?: 'default' | 'outline';
  /** O que acontece ao confirmar. */
  children: ReactNode;
  onConfirm: () => Promise<void>;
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
      <Button type="button" variant={variant} className="w-full" onClick={() => setAsking(true)}>
        {label}
      </Button>
    );
  }
  return (
    <div role="group" aria-label={label} className="space-y-3 rounded-lg border p-3">
      <p className="text-sm">{children}</p>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          ref={confirm}
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            await onConfirm();
            setBusy(false);
            setAsking(false);
          }}
        >
          {confirmLabel}
        </Button>
        <Button type="button" variant="outline" disabled={busy} onClick={() => setAsking(false)}>
          Cancelar
        </Button>
      </div>
    </div>
  );
}
