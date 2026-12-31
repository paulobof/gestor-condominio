import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { ArrowUp, ArrowDown } from 'lucide-react';
import { Page, PageHeader } from '@/components/layout/Page';
import { EmptyState, ListSkeleton } from '@/components/list/ListStates';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth } from '@/features/auth/useAuth';
import {
  listAnnouncements,
  reorderAnnouncements,
  type Announcement,
} from '../api/announcementsApi';
import { ImportanceBadge } from '../components/ImportanceBadge';
import { IMPORTANCE_COLOR } from '../components/importance';

export function AnnouncementsListPage() {
  const { user } = useAuth();
  const canManage = !!user && user.authorities.includes('ANNOUNCEMENT_MANAGE');
  const [items, setItems] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);

  const load = () => {
    setLoading(true);
    return listAnnouncements()
      .then((p) => setItems(p.content))
      .catch(() => toast.error('Erro ao carregar avisos.'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const move = async (i: number, j: number) => {
    if (j < 0 || j >= items.length) return;
    const a = items[i];
    const b = items[j];
    try {
      await reorderAnnouncements([
        { id: a.id, position: b.position },
        { id: b.id, position: a.position },
      ]);
      await load();
    } catch {
      toast.error('Erro ao reordenar.');
    }
  };

  return (
    <Page variant="reading">
      <PageHeader
        title="Mural de avisos"
        accent="red"
        actions={
          canManage && (
            <Button asChild className="min-h-[44px]">
              <Link to="/avisos/novo">Novo aviso</Link>
            </Button>
          )
        }
      />

      {loading ? (
        <ListSkeleton />
      ) : items.length === 0 ? (
        <EmptyState>Nenhum aviso.</EmptyState>
      ) : (
        <ul className="space-y-3">
          {items.map((a, idx) => (
            <li key={a.id} className="flex items-stretch gap-2">
              <Link
                to={`/avisos/${a.id}`}
                className="block flex-1 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              >
                <Card
                  className="h-full border-l-4 transition-colors hover:bg-muted/50"
                  style={{ borderLeftColor: IMPORTANCE_COLOR[a.importance] }}
                >
                  <CardHeader className="p-4 pb-2">
                    <div className="flex flex-col-reverse items-start gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <CardTitle className="text-base">{a.title}</CardTitle>
                      <ImportanceBadge importance={a.importance} />
                    </div>
                  </CardHeader>
                  <CardContent className="p-4 pt-0">
                    <p className="line-clamp-2 text-sm text-muted-foreground">{a.body}</p>
                  </CardContent>
                </Card>
              </Link>
              {canManage && (
                <div className="flex flex-col justify-center gap-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label="Mover para cima"
                    className="min-h-[44px] min-w-[44px]"
                    disabled={idx === 0}
                    onClick={() => move(idx, idx - 1)}
                  >
                    <ArrowUp className="h-4 w-4" aria-hidden="true" />
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label="Mover para baixo"
                    className="min-h-[44px] min-w-[44px]"
                    disabled={idx === items.length - 1}
                    onClick={() => move(idx, idx + 1)}
                  >
                    <ArrowDown className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </Page>
  );
}
