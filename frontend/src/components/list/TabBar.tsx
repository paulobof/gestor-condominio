import { useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

export interface TabOption<K extends string> {
  key: K;
  label: string;
}

const STEP: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1 };

/**
 * Abas. No celular ficam numa linha só, que desliza para o lado (a aba escolhida vem para a tela);
 * a partir do tablet cabem todas. Setas do teclado trocam de aba.
 */
export function TabBar<K extends string>({
  id,
  label,
  tabs,
  value,
  onChange,
}: {
  /** Liga as abas ao {@link TabPanel} de mesmo id. */
  id: string;
  label: string;
  tabs: TabOption<K>[];
  value: K;
  onChange: (key: K) => void;
}) {
  const list = useRef<HTMLDivElement>(null);

  useEffect(() => {
    list.current
      ?.querySelector('[aria-selected="true"]')
      ?.scrollIntoView?.({ block: 'nearest', inline: 'center' });
  }, [value]);

  const onKeyDown = (e: KeyboardEvent) => {
    const step = STEP[e.key];
    if (!step) return;
    e.preventDefault();
    const at = tabs.findIndex((t) => t.key === value);
    const next = tabs[(at + step + tabs.length) % tabs.length];
    onChange(next.key);
    document.getElementById(`${id}-tab-${next.key}`)?.focus();
  };

  return (
    <div
      ref={list}
      role="tablist"
      aria-label={label}
      className="-mx-4 flex gap-2 overflow-x-auto px-4 py-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 [&::-webkit-scrollbar]:hidden"
    >
      {tabs.map((t) => {
        const selected = t.key === value;
        return (
          <button
            key={t.key}
            id={`${id}-tab-${t.key}`}
            type="button"
            role="tab"
            aria-selected={selected}
            aria-controls={`${id}-panel`}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(t.key)}
            onKeyDown={onKeyDown}
            className={cn(
              'min-h-[44px] shrink-0 whitespace-nowrap rounded-md px-4 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
              selected ? 'bg-primary text-primary-foreground' : 'bg-muted hover:bg-muted/70'
            )}
          >
            {t.label}
          </button>
        );
      })}
    </div>
  );
}

export function TabPanel({
  id,
  value,
  children,
}: {
  id: string;
  value: string;
  children: ReactNode;
}) {
  return (
    <div
      role="tabpanel"
      id={`${id}-panel`}
      aria-labelledby={`${id}-tab-${value}`}
      className="space-y-4"
    >
      {children}
    </div>
  );
}
