import { useEffect, useState } from 'react';
import { DetailLayout, Page, PageHeader } from '@/components/layout/Page';
import { scrollToSection } from '@/components/layout/PageActions';
import { DataList, type Column } from '@/components/list/DataList';
import { formatInstantBR } from '@/lib/date';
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

  const edit = (x: InfoSection) => {
    setForm({ id: x.id, title: x.title, body: x.body });
    scrollToSection('formulario');
  };
  const moveButtons = (x: InfoSection, variant: 'outline' | 'ghost', className?: string) => {
    const at = items.indexOf(x);
    return (
      <>
        <Button
          type="button"
          variant={variant}
          size="icon"
          className={className}
          aria-label={`Mover para cima: ${x.title}`}
          disabled={at === 0}
          onClick={() => swap(at, at - 1)}
        >
          <ArrowUp aria-hidden="true" />
        </Button>
        <Button
          type="button"
          variant={variant}
          size="icon"
          className={className}
          aria-label={`Mover para baixo: ${x.title}`}
          disabled={at === items.length - 1}
          onClick={() => swap(at, at + 1)}
        >
          <ArrowDown aria-hidden="true" />
        </Button>
      </>
    );
  };
  const actions = (x: InfoSection) => (
    <>
      <Button
        type="button"
        variant="outline"
        aria-label={`Editar ${x.title}`}
        onClick={() => edit(x)}
      >
        Editar
      </Button>
      <ConfirmDeleteButton name={x.title} onConfirm={() => remove(x.id)} />
    </>
  );
  const columns: Column<InfoSection>[] = [
    {
      header: 'Seção',
      sort: (x) => x.title,
      cell: (x) => <span className="font-medium">{x.title}</span>,
    },
    {
      header: 'Atualizada em',
      from: 'wide',
      className: 'w-32 tabular-nums',
      sort: (x) => x.updatedAt,
      cell: (x) => formatInstantBR(x.updatedAt),
    },
    {
      header: 'Ordem',
      className: 'w-32',
      sort: (x) => items.indexOf(x),
      cell: (x) => (
        <span className="flex items-center gap-1">
          <span className="w-6 tabular-nums text-muted-foreground">{items.indexOf(x) + 1}</span>
          {moveButtons(x, 'ghost', 'lg:h-8 lg:w-8')}
        </span>
      ),
    },
    { header: 'Ações', className: 'w-44', actions: true, cell: actions },
  ];

  return (
    <Page variant="table">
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
          <DataList
            rows={items}
            getKey={(x) => x.id}
            caption="Seções de informações"
            noun={['seção', 'seções']}
            loading={loading}
            error={failed && 'Não foi possível carregar as informações.'}
            onRetry={() => void reload()}
            empty="Nenhuma seção cadastrada."
            columns={columns}
            search={(x) => x.title}
            searchPlaceholder="Buscar seção"
            onOpen={edit}
            cardsClassName="gap-2 md:grid-cols-1"
            card={(x) => (
              <li className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-3">
                <span className="min-w-[min(12rem,100%)] flex-1 font-medium">{x.title}</span>
                <div className="flex flex-wrap gap-2">
                  {moveButtons(x, 'outline')}
                  {actions(x)}
                </div>
              </li>
            )}
          />
        }
      />
    </Page>
  );
}
