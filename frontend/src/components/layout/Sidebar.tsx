import { NavLink } from 'react-router-dom';
import { Lock } from 'lucide-react';
// nota: 'Privacidade' foi removida do menu a pedido; rota /privacidade segue por URL.
import { useAuth } from '@/features/auth/useAuth';
import { useLoginPrompt } from '@/features/auth/useLoginPrompt';
import { DeveloperCredit } from '@/components/branding/DeveloperCredit';
import { brandColor as hsl, isLockedForVisitor, visibleSections, type NavItem } from './navigation';

/** Item de morador visto por visitante: cadeado, e o clique abre o popup de login. */
function LockedItem({ item, onNavigate }: { item: NavItem; onNavigate?: () => void }) {
  const Icon = item.icon;
  const { promptLogin } = useLoginPrompt();

  return (
    <button
      type="button"
      onClick={() => {
        onNavigate?.();
        promptLogin({ reason: `${item.label} é para quem tem conta.`, destination: item.to });
      }}
      className="flex min-h-[44px] w-full items-center gap-3 rounded-lg px-3 text-sm font-medium text-foreground transition-colors hover:bg-accent"
    >
      <Icon className="h-5 w-5 shrink-0" aria-hidden="true" style={{ color: hsl(item.brand) }} />
      <span className="flex-1 text-left">{item.label}</span>
      <Lock className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-label="Requer login" />
    </button>
  );
}

function ItemLink({ item, onNavigate }: { item: NavItem; onNavigate?: () => void }) {
  const Icon = item.icon;

  return (
    <NavLink
      to={item.to}
      end={item.end}
      onClick={onNavigate}
      className={({ isActive }) =>
        [
          'flex min-h-[44px] items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors',
          isActive ? 'font-semibold hover:bg-transparent' : 'text-foreground hover:bg-accent',
        ].join(' ')
      }
      style={({ isActive }) =>
        isActive ? { backgroundColor: hsl(item.brand, 0.12), color: hsl(item.brand) } : undefined
      }
    >
      {() => (
        <>
          <Icon
            className="h-5 w-5 shrink-0"
            aria-hidden="true"
            style={{ color: hsl(item.brand) }}
          />
          <span className="flex-1">{item.label}</span>
        </>
      )}
    </NavLink>
  );
}

function SidebarNav({ onNavigate }: { onNavigate?: () => void }) {
  const { user } = useAuth();
  const sections = visibleSections(user, undefined, true);

  return (
    <div className="flex h-full flex-1 flex-col">
      <nav aria-label="Navegação principal" className="flex flex-col gap-1 p-3">
        {sections.map(({ section, title, items }) => (
          <div
            key={section}
            role={title ? 'group' : undefined}
            aria-label={title ?? undefined}
            className={title ? 'mt-3 flex flex-col gap-1 border-t border-border pt-3' : 'contents'}
          >
            {title && (
              <p className="px-3 pb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {title}
              </p>
            )}
            {items.map((item) =>
              isLockedForVisitor(item, user) ? (
                <LockedItem key={item.to} item={item} onNavigate={onNavigate} />
              ) : (
                <ItemLink key={item.to} item={item} onNavigate={onNavigate} />
              )
            )}
          </div>
        ))}
      </nav>
      <div className="mt-auto border-t border-border p-3">
        <DeveloperCredit />
      </div>
    </div>
  );
}

interface SidebarProps {
  open: boolean;
  onClose: () => void;
}

/** Menu lateral: fixo no desktop (lg+), drawer deslizante no mobile. */
export function Sidebar({ open, onClose }: SidebarProps) {
  return (
    <>
      {/* Desktop: sempre visível, com rolagem própria (independente do conteúdo) */}
      <aside className="hidden w-64 shrink-0 overflow-y-auto overscroll-contain border-r border-border bg-card lg:block">
        <SidebarNav />
      </aside>

      {/* Mobile: drawer lateral */}
      {open && (
        <div
          className="fixed inset-0 z-50 lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Menu"
        >
          <button
            type="button"
            aria-label="Fechar menu"
            className="absolute inset-0 bg-black/50"
            onClick={onClose}
          />
          <aside className="absolute left-0 top-0 flex h-full w-72 max-w-[82%] flex-col overflow-y-auto overscroll-contain border-r border-border bg-card shadow-xl">
            <div className="px-4 py-3 font-heading text-sm font-semibold text-muted-foreground">
              Menu
            </div>
            <SidebarNav onNavigate={onClose} />
          </aside>
        </div>
      )}
    </>
  );
}
