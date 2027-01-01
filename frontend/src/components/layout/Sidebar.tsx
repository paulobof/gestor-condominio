import { useEffect, useId, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ChevronDown, Lock } from 'lucide-react';
// nota: 'Privacidade' foi removida do menu a pedido; rota /privacidade segue por URL.
import { useAuth } from '@/features/auth/useAuth';
import { useLoginPrompt } from '@/features/auth/useLoginPrompt';
import { DeveloperCredit } from '@/components/branding/DeveloperCredit';
import { useFocusTrap } from '@/lib/useFocusTrap';
import {
  activeNavPath,
  brandColor as hsl,
  isLockedForVisitor,
  isNavGroup,
  visibleSections,
  type NavGroup,
  type NavItem,
} from './navigation';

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

interface ItemLinkProps {
  item: NavItem;
  active: boolean;
  /** Subitem: mais compacto, para o rótulo caber numa linha no menu do desktop. */
  nested?: boolean;
  onNavigate?: () => void;
}

function ItemLink({ item, active, nested, onNavigate }: ItemLinkProps) {
  const Icon = item.icon;

  return (
    <Link
      to={item.to}
      onClick={onNavigate}
      aria-current={active ? 'page' : undefined}
      className={[
        'flex min-h-[44px] items-center rounded-lg text-sm font-medium transition-colors',
        nested ? 'gap-2 px-2' : 'gap-3 px-3',
        active
          ? 'font-semibold text-foreground hover:bg-transparent'
          : 'text-foreground hover:bg-accent hover:text-accent-foreground',
      ].join(' ')}
      // A cor da área fica no fundo, na barra e no ícone; no texto ela não teria contraste.
      style={
        active
          ? {
              backgroundColor: hsl(item.brand, 0.12),
              boxShadow: `inset 3px 0 0 ${hsl(item.brand)}`,
            }
          : undefined
      }
    >
      <Icon
        className={`shrink-0 ${nested ? 'h-4 w-4' : 'h-5 w-5'}`}
        aria-hidden="true"
        style={{ color: hsl(item.brand) }}
      />
      <span className="flex-1">{item.label}</span>
    </Link>
  );
}

interface ItemGroupProps {
  group: NavGroup;
  activePath: string | null;
  onNavigate?: () => void;
}

/** Item pai: só expande/recolhe os subitens; abre sozinho quando a rota é de um deles. */
function ItemGroup({ group, activePath, onNavigate }: ItemGroupProps) {
  const Icon = group.icon;
  const submenuId = useId(); // desktop e drawer montam o mesmo menu: o id precisa ser único
  const activeChild = group.children.find((c) => c.to === activePath)?.to;
  const [open, setOpen] = useState(!!activeChild);

  useEffect(() => {
    if (activeChild) setOpen(true);
  }, [activeChild]);

  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={submenuId}
        onClick={() => setOpen((o) => !o)}
        className={[
          'flex min-h-[44px] w-full items-center gap-3 rounded-lg px-3 text-sm text-foreground transition-colors hover:bg-accent hover:text-accent-foreground',
          activeChild ? 'font-semibold' : 'font-medium',
        ].join(' ')}
      >
        <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
        <span className="flex-1 text-left">{group.label}</span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>
      <div
        id={submenuId}
        role="group"
        aria-label={group.label}
        hidden={!open}
        className="ml-5 mt-1 space-y-1 border-l border-border pl-1.5"
      >
        {group.children.map((item) => (
          <ItemLink
            key={item.to}
            item={item}
            active={item.to === activePath}
            nested
            onNavigate={onNavigate}
          />
        ))}
      </div>
    </div>
  );
}

function SidebarNav({ onNavigate }: { onNavigate?: () => void }) {
  const { user } = useAuth();
  const activePath = activeNavPath(useLocation().pathname);
  const sections = visibleSections(user, undefined, true);

  return (
    <div className="flex h-full flex-1 flex-col">
      <nav aria-label="Navegação principal" className="flex flex-col gap-1 p-3">
        {sections.map(({ section, title, entries }) => (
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
            {entries.map((entry) => {
              if (isNavGroup(entry)) {
                return (
                  <ItemGroup
                    key={entry.id}
                    group={entry}
                    activePath={activePath}
                    onNavigate={onNavigate}
                  />
                );
              }
              return isLockedForVisitor(entry, user) ? (
                <LockedItem key={entry.to} item={entry} onNavigate={onNavigate} />
              ) : (
                <ItemLink
                  key={entry.to}
                  item={entry}
                  active={entry.to === activePath}
                  onNavigate={onNavigate}
                />
              );
            })}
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
  /** id do drawer do celular — o botão que o abre aponta para ele (aria-controls). */
  id?: string;
  open: boolean;
  onClose: () => void;
}

/**
 * Menu lateral: fixo no desktop (lg+), drawer deslizante no mobile. O drawer prende o foco
 * enquanto aberto (começa no primeiro item) e, ao fechar, devolve o foco ao botão que o abriu.
 */
export function Sidebar({ id, open, onClose }: SidebarProps) {
  const drawerRef = useRef<HTMLElement>(null);
  useFocusTrap(drawerRef, open);

  return (
    <>
      {/* Desktop: sempre visível, com rolagem própria (independente do conteúdo) */}
      <aside className="hidden w-64 shrink-0 overflow-y-auto overscroll-contain border-r border-border bg-card lg:block">
        <SidebarNav />
      </aside>

      {/* Mobile: drawer lateral */}
      {open && (
        <div
          id={id}
          className="fixed inset-0 z-50 lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Menu"
        >
          <button
            type="button"
            aria-label="Fechar menu"
            tabIndex={-1}
            className="absolute inset-0 bg-black/50"
            onClick={onClose}
          />
          <aside
            ref={drawerRef}
            className="absolute left-0 top-0 flex h-full w-72 max-w-[82%] flex-col overflow-y-auto overscroll-contain border-r border-border bg-card shadow-xl"
          >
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
