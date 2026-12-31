import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { ArrowLeft, Pencil, Trash2 } from 'lucide-react';
import { RemotePhoto } from '@/components/photos/RemotePhoto';
import { Button } from '@/components/ui/button';
import { DetailLayout, Page } from '@/components/layout/Page';
import { useAuth } from '@/features/auth/useAuth';
import {
  classifiedPhotoPath,
  deleteClassified,
  getClassified,
  type Classified,
  type ClassifiedStatus,
} from '../api/classifiedsApi';

const STATUS_LABEL: Record<ClassifiedStatus, string> = {
  ACTIVE: 'Ativo',
  SOLD: 'Vendido',
  ARCHIVED: 'Arquivado',
};

export function ClassifiedDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [c, setC] = useState<Classified | null>(null);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const data = await getClassified(id);
      setC(data);
    } catch {
      toast.error('Erro ao carregar o anúncio.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const isOwnerOrMod =
    !!user &&
    !!c &&
    (user.id === c.authorUserId || user.authorities.includes('CLASSIFIED_MODERATE'));

  const handleDelete = async () => {
    if (!id) return;
    if (!window.confirm('Tem certeza que deseja excluir este anúncio?')) return;
    setDeleting(true);
    try {
      await deleteClassified(id);
      toast.success('Anúncio excluído.');
      navigate('/classificados', { replace: true });
    } catch {
      toast.error('Erro ao excluir o anúncio.');
      setDeleting(false);
    }
  };

  if (loading) return <Page variant="detail">Carregando…</Page>;
  if (!c)
    return (
      <Page variant="detail">
        <p className="text-muted-foreground">Anúncio não encontrado.</p>
        <Button asChild variant="link" className="mt-2 px-0">
          <Link to="/classificados">Voltar aos classificados</Link>
        </Button>
      </Page>
    );

  return (
    <Page variant="detail">
      <Button asChild variant="ghost" className="-ml-2 min-h-[44px] px-2">
        <Link to="/classificados">
          <ArrowLeft aria-hidden="true" /> Voltar
        </Link>
      </Button>

      <h1 className="text-2xl font-heading font-semibold">{c.title}</h1>

      <DetailLayout
        main={
          <>
            {c.photos.length > 0 && (
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {c.photos.map((photo) => (
                  <li
                    key={photo.id}
                    className="aspect-square overflow-hidden rounded-lg border bg-muted"
                  >
                    <RemotePhoto
                      path={classifiedPhotoPath(c.id, photo.id)}
                      alt={`Foto do anúncio ${c.title}`}
                    />
                  </li>
                ))}
              </ul>
            )}

            {c.description && (
              <p className="whitespace-pre-line text-sm leading-relaxed">{c.description}</p>
            )}
          </>
        }
        aside={
          <>
            <div className="space-y-2 rounded-lg border p-4">
              <span className="inline-block rounded-full bg-muted px-3 py-1 text-xs font-medium">
                {STATUS_LABEL[c.status]}
              </span>
              {c.price != null && (
                <p className="text-xl font-semibold">
                  {c.price.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                </p>
              )}
            </div>

            {c.contactName && (
              <div className="rounded-lg border bg-muted/40 p-4 space-y-1">
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Contato
                </p>
                <p className="text-sm font-medium">{c.contactName}</p>
                {c.contactPhone && (
                  <a
                    href={`tel:${c.contactPhone}`}
                    className="text-sm text-primary underline-offset-4 hover:underline min-h-[44px] inline-flex items-center"
                  >
                    {c.contactPhone}
                  </a>
                )}
              </div>
            )}

            {isOwnerOrMod && (
              <div className="flex flex-wrap gap-2">
                <Button asChild className="min-h-[44px]">
                  <Link to={`/classificados/${c.id}/editar`}>
                    <Pencil aria-hidden="true" /> Editar
                  </Link>
                </Button>
                <Button
                  variant="destructive"
                  className="min-h-[44px]"
                  onClick={handleDelete}
                  disabled={deleting}
                >
                  <Trash2 aria-hidden="true" /> {deleting ? 'Excluindo…' : 'Excluir'}
                </Button>
              </div>
            )}
          </>
        }
      />
    </Page>
  );
}
