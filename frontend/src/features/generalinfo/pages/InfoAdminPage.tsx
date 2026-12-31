import { useEffect, useState } from 'react';
import { DetailLayout, Page, PageHeader } from '@/components/layout/Page';
import { scrollToSection } from '@/components/layout/PageActions';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/list/ListStates';
import { ConfirmDeleteButton } from '@/components/list/ConfirmDeleteButton';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { ArrowDown, ArrowLeft, ArrowUp, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RichTextEditor } from '@/components/richtext/RichTextEditor';
import {
  listSections,
  createSection,
  updateSection,
  reorderSections,
  deleteSection,
  type InfoSection,
} from '../api/generalInfoApi';

interface FormState {
  id?: string;
  title: string;
  body: string;
}

const EMPTY_FORM: FormState = { title: '', body: '' };

export function InfoAdminPage() {
  const [items, setItems] = useState<InfoSection[]>([]);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);

  const reload = () => {
    setLoading(true);
    setFailed(false);
    return listSections()
      .then((data) => setItems(data))
      .catch(() => {
        setFailed(true);
        toast.error('Erro ao carregar informações.');
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    reload();
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (form.id) {
        await updateSection(form.id, { title: form.title, body: form.body });
        toast.success('Seção atualizada.');
      } else {
        await createSection({ title: form.title, body: form.body });
        toast.success('Seção criada.');
      }
      setForm(EMPTY_FORM);
      await reload();
    } catch {
      toast.error('Erro ao salvar a seção.');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (id: string) => {
    try {
      await deleteSection(id);
      toast.success('Seção excluída.');
      await reload();
    } catch {
      toast.error('Erro ao excluir.');
    }
  };

  const swap = async (i: number, j: number) => {
    if (j < 0 || j >= items.length) return;
    const a = items[i];
    const b = items[j];
    try {
      await reorderSections([
        { id: a.id, position: b.position },
        { id: b.id, position: a.position },
      ]);
      await reload();
    } catch {
      toast.error('Erro ao reordenar.');
    }
  };

  return (
    <Page variant="list">
      <Button asChild variant="ghost" className="-ml-2 px-2">
        <Link to="/informacoes">
          <ArrowLeft aria-hidden="true" /> Voltar
        </Link>
      </Button>

      <PageHeader
        title="Gerenciar informações"
        accent="blue"
        actions={
          <Button
            type="button"
            variant="outline"
            className="lg:hidden"
            onClick={() => scrollToSection('formulario')}
          >
            <Plus aria-hidden="true" /> Nova seção
          </Button>
        }
      />

      <DetailLayout
        aside={
          <Card id="formulario" tabIndex={-1} className="scroll-mt-4 outline-none">
            <CardHeader>
              <CardTitle>{form.id ? 'Editar seção' : 'Nova seção'}</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={submit} className="space-y-4">
                <div className="space-y-1">
                  <Label htmlFor="title">Título</Label>
                  <Input
                    id="title"
                    value={form.title}
                    maxLength={120}
                    onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label>Conteúdo</Label>
                  <RichTextEditor
                    value={form.body}
                    onChange={(html) => setForm((f) => ({ ...f, body: html }))}
                  />
                </div>
                <div className="flex gap-2">
                  <Button type="submit" disabled={saving} className="min-h-[44px]">
                    {saving ? 'Salvando…' : 'Salvar'}
                  </Button>
                  {form.id && (
                    <Button
                      type="button"
                      variant="outline"
                      className="min-h-[44px]"
                      onClick={() => setForm(EMPTY_FORM)}
                    >
                      Cancelar
                    </Button>
                  )}
                </div>
              </form>
            </CardContent>
          </Card>
        }
        main={
          loading && items.length === 0 ? (
            <ListSkeleton />
          ) : failed ? (
            <ErrorState onRetry={() => void reload()}>
              Não foi possível carregar as informações.
            </ErrorState>
          ) : items.length === 0 ? (
            <EmptyState>Nenhuma seção cadastrada.</EmptyState>
          ) : (
            <ul className="space-y-2">
              {items.map((s, idx) => (
                <li
                  key={s.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-3"
                >
                  <span className="min-w-[min(12rem,100%)] flex-1 font-medium">{s.title}</span>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      aria-label={`Mover para cima: ${s.title}`}
                      disabled={idx === 0}
                      onClick={() => swap(idx, idx - 1)}
                    >
                      <ArrowUp aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      aria-label={`Mover para baixo: ${s.title}`}
                      disabled={idx === items.length - 1}
                      onClick={() => swap(idx, idx + 1)}
                    >
                      <ArrowDown aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        setForm({ id: s.id, title: s.title, body: s.body });
                        scrollToSection('formulario');
                      }}
                    >
                      Editar
                    </Button>
                    <ConfirmDeleteButton name={s.title} onConfirm={() => remove(s.id)} />
                  </div>
                </li>
              ))}
            </ul>
          )
        }
      />
    </Page>
  );
}
