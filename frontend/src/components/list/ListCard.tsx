import type { ReactNode } from 'react';

/** Item de lista no celular: dados em cima, ações numa linha própria embaixo. */
export function ListCard({
  title,
  children,
  actions,
}: {
  title: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <li className="flex flex-col gap-3 rounded-lg border bg-card p-3">
      <div className="min-w-0 flex-1 space-y-1 break-words text-sm">
        <div className="text-base font-medium">{title}</div>
        {children}
      </div>
      {actions && <div className="flex flex-wrap gap-2 border-t pt-3">{actions}</div>}
    </li>
  );
}
