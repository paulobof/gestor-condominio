import { type CSSProperties, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Lock } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth } from '@/features/auth/useAuth';
import { useLoginPrompt } from '@/features/auth/useLoginPrompt';
import {
  brandColor as hsl,
  isLockedForVisitor,
  isNavGroup,
  visibleSections,
  type NavGroup,
  type NavItem,
} from '@/components/layout/navigation';
import { Page, PageHeader } from '@/components/layout/Page';

const CARD_FOCUS =
  'block h-full w-full rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2';

/** Card de área de morador visto por visitante: o clique abre o popup de login em vez de navegar. */
function CardAction({
  item,
  locked,
  children,
}: {
  item: NavItem;
  locked: boolean;
  children: ReactNode;
}) {
  const { promptLogin } = useLoginPrompt();
  if (!locked) {
    return (
      <Link to={item.to} className={CARD_FOCUS}>
        {children}
      </Link>
    );
  }
  return (
    <button
      type="button"
      onClick={() =>
        promptLogin({ reason: `${item.label} é para quem tem conta.`, destination: item.to })
      }
      className={CARD_FOCUS}
    >
      {children}
    </button>
  );
}

/** Item pai do menu (ex.: Catálogo): um card de largura inteira com um link por subitem. */
function GroupCard({ group }: { group: NavGroup }) {
  const Icon = group.icon;
  return (
    <Card className="border-l-4" style={{ borderLeftColor: hsl(group.brand) }}>
      <CardHeader className="flex flex-row items-center gap-3 space-y-0 p-3 sm:p-4">
        <span
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
          style={{ backgroundColor: hsl(group.brand, 0.12), color: hsl(group.brand) }}
        >
          <Icon className="h-5 w-5" aria-hidden="true" />
        </span>
        <div className="space-y-1">
          <CardTitle className="text-base">{group.label}</CardTitle>
          <p className="text-sm text-muted-foreground">{group.desc}</p>
        </div>
      </CardHeader>
      <CardContent className="p-3 pt-0 sm:p-4 sm:pt-0">
        <ul
          aria-label={group.label}
          className="grid grid-cols-1 gap-2 sm:grid-cols-2 2xl:grid-cols-4"
        >
          {group.children.map((item) => {
            const ItemIcon = item.icon;
            return (
              <li key={item.to}>
                <Link
                  to={item.to}
                  className="flex h-full min-h-[44px] items-center gap-3 rounded-lg border border-border px-3 py-2 transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                >
                  <ItemIcon className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <span>
                    <span className="block text-sm font-medium">{item.label}</span>
                    <span className="block text-sm text-muted-foreground">{item.desc}</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
}

export default function App() {
  const { user } = useAuth();
  // Mesma lista e mesma regra do menu lateral (inclusive os cadeados do visitante).
  const sections = visibleSections(user, (item) => !item.sidebarOnly, true);

  return (
    <Page variant="list">
      <PageHeader
        documentTitle="Início"
        title={user ? `Olá, ${user.greetingName || user.fullName} 👋` : 'HELBOR TRILOGY HOME'}
        description={
          user ? 'Escolha uma área do portal.' : 'Veja o que está acontecendo no condomínio.'
        }
      />

      {sections.map(({ section, title, entries }) => (
        <nav key={section} aria-label={title ?? 'Áreas do portal'} className="space-y-3">
          {title && <h2 className="font-heading text-lg font-semibold">{title}</h2>}
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 sm:gap-3 lg:grid-cols-3 2xl:grid-cols-4">
            {entries.map((item) => {
              if (isNavGroup(item)) {
                return (
                  <li key={item.id} className="col-span-full">
                    <GroupCard group={item} />
                  </li>
                );
              }
              const Icon = item.icon;
              const locked = isLockedForVisitor(item, user);
              return (
                <li key={item.to}>
                  <CardAction item={item} locked={locked}>
                    <Card
                      className="h-full border-l-4 transition-colors hover:bg-[var(--card-hover)] active:bg-[var(--card-hover)]"
                      style={
                        {
                          borderLeftColor: hsl(item.brand),
                          '--card-hover': hsl(item.brand, 0.1),
                        } as CSSProperties
                      }
                    >
                      <div className="flex h-full items-center gap-3 p-3 sm:items-start sm:p-4">
                        <span
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                          style={{ backgroundColor: hsl(item.brand, 0.12), color: hsl(item.brand) }}
                        >
                          <Icon className="h-5 w-5" aria-hidden="true" />
                        </span>
                        <div className="min-w-0 flex-1 sm:space-y-1">
                          <CardTitle className="flex items-center gap-2 text-base">
                            <span className="flex-1">{item.homeTitle ?? item.label}</span>
                            {locked && (
                              <Lock
                                className="h-3.5 w-3.5 shrink-0 text-muted-foreground"
                                aria-label="Requer login"
                              />
                            )}
                          </CardTitle>
                          <p className="text-sm text-muted-foreground">
                            {locked ? 'Entre na sua conta para ver.' : item.desc}
                          </p>
                        </div>
                      </div>
                    </Card>
                  </CardAction>
                </li>
              );
            })}
          </ul>
        </nav>
      ))}
    </Page>
  );
}
