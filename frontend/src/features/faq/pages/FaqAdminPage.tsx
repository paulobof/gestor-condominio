import { useEffect, useState } from 'react';
import { DetailLayout, Page, PageHeader } from '@/components/layout/Page';
import { scrollToSection } from '@/components/layout/PageActions';
import { DataList, type Column } from '@/components/list/DataList';
import { formatInstantBR } from '@/lib/date';
import { useIsTableScreen } from '@/lib/useIsDesktop';
import { ConfirmDeleteButton } from '@/components/list/ConfirmDeleteButton';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { ArrowDown, ArrowLeft, ArrowUp, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  listAllFaq,
  createFaq,
  updateFaq,
  setFaqPublished,
  reorderFaq,
  deleteFaq,
  type Faq,
} from '../api/faqApi';

interface FormState {
  id?: string;
  question: string;
  answer: string;
  category: string;
  published: boolean;
}

const EMPTY_FORM: FormState = {
  question: '',
  answer: '',
  category: '',
  published: false,
};

/** Groups FAQs by category preserving order. */
function groupByCategory(faqs: Faq[]): { category: string; items: Faq[] }[] {
  const order: string[] = [];
  const map: Record<string, Faq[]> = {};
  for (const faq of faqs) {
    if (!map[faq.category]) {
      order.push(faq.category);
      map[faq.category] = [];
    }
    map[faq.category].push(faq);
  }
  return order.map((cat) => ({ category: cat, items: map[cat] }));
}

function PublishedBadge({ published }: { published: boolean }) {
  return published ? (
    <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-900 dark:bg-green-950 dark:text-green-200">
      Publicado
    </span>
  ) : (
    <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
      Rascunho
    </span>
  );
}

export function FaqAdminPage() {
  const desktop = useIsTableScreen();
  const [items, setItems] = useState<Faq[]>([]);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);

  const reload = () => {
    setLoading(true);
    setFailed(false);
    return listAllFaq()
      .then((data) => setItems(data))
      .catch(() => {
        setFailed(true);
        toast.error('Erro ao carregar FAQ.');
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    reload();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.question.trim()) {
      toast.error('Informe a pergunta.');
      return;
    }
    if (!form.answer.trim()) {
      toast.error('Informe a resposta.');
      return;
    }
    if (!form.category.trim()) {
      toast.error('Informe a categoria.');
      return;
    }
    setSaving(true);
    const body = {
      question: form.question.trim(),
      answer: form.answer.trim(),
      category: form.category.trim(),
      published: form.published,
    };
    try {
      if (form.id) {
        await updateFaq(form.id, body);
        toast.success('FAQ atualizada.');
      } else {
        await createFaq(body);
        toast.success('FAQ criada.');
      }
      setForm(EMPTY_FORM);
      await reload();
    } catch {
      toast.error('Erro ao salvar FAQ.');
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (item: Faq) => {
    setForm({
      id: item.id,
      question: item.question,
      answer: item.answer,
      category: item.category,
      published: item.published,
    });
    scrollToSection('formulario');
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteFaq(id);
      toast.success('FAQ excluída.');
      await reload();
    } catch {
      toast.error('Erro ao excluir FAQ.');
    }
  };

  const handleTogglePublish = async (item: Faq) => {
    try {
      await setFaqPublished(item.id, !item.published);
      toast.success(item.published ? 'FAQ despublicada.' : 'FAQ publicada.');
      await reload();
    } catch {
      toast.error('Erro ao alterar publicação.');
    }
  };

  const handleMove = async (item: Faq, direction: 'up' | 'down') => {
    const sameCategory = items.filter((i) => i.category === item.category);
    const idx = sameCategory.findIndex((i) => i.id === item.id);
    const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= sameCategory.length) return;

    const a = sameCategory[idx];
    const b = sameCategory[targetIdx];
    try {
      await reorderFaq([
        { id: a.id, ordering: b.ordering },
        { id: b.id, ordering: a.ordering },
      ]);
      await reload();
    } catch {
      toast.error('Erro ao reordenar FAQ.');
    }
  };

  const groups = groupByCategory(items);

  const columns: Column<Faq>[] = [
    {
      header: 'Pergunta',
      sort: (f) => f.question,
      cell: (f) => (
        <>
          <span className="block font-medium">{f.question}</span>
          <span className="line-clamp-1 text-muted-foreground">{f.answer}</span>
        </>
      ),
    },
    {
      header: 'Categoria',
      from: 'wide',
      className: 'w-32',
      sort: (f) => f.category,
      cell: (f) => f.category,
    },
    {
      header: 'Situação',
      className: 'w-24',
      sort: (f) => (f.published ? 0 : 1),
      cell: (f) => <PublishedBadge published={f.published} />,
    },
    {
      header: 'Atualizada em',
      from: 'full',
      className: 'w-28 tabular-nums',
      sort: (f) => f.updatedAt,
      cell: (f) => formatInstantBR(f.updatedAt),
    },
    {
      header: 'Ações',
      className: 'w-[13.5rem] min-[1800px]:w-[23rem]',
      actions: true,
      cell: (f) => {
        const siblings = items.filter((i) => i.category === f.category);
        const at = siblings.indexOf(f);
        return (
          <>
            <Button
              variant="ghost"
              aria-label={`Mover para cima: ${f.question}`}
              disabled={at === 0}
              onClick={() => handleMove(f, 'up')}
            >
              <ArrowUp aria-hidden="true" />
            </Button>
            <Button
              variant="ghost"
              aria-label={`Mover para baixo: ${f.question}`}
              disabled={at === siblings.length - 1}
              onClick={() => handleMove(f, 'down')}
            >
              <ArrowDown aria-hidden="true" />
            </Button>
            <Button
              variant="outline"
              aria-label={`Editar ${f.question}`}
              onClick={() => handleEdit(f)}
            >
              Editar
            </Button>
            <Button variant="outline" onClick={() => handleTogglePublish(f)}>
              {f.published ? 'Despublicar' : 'Publicar'}
            </Button>
            <ConfirmDeleteButton name={f.question} onConfirm={() => handleDelete(f.id)} />
          </>
        );
      },
    },
  ];

  return (
    <Page variant="table">
      <Button asChild variant="ghost" className="-ml-2 min-h-[44px] px-2">
        <Link to="/faq">
          <ArrowLeft aria-hidden="true" /> Voltar
        </Link>
      </Button>

      <PageHeader
        title="Gerenciar FAQ"
        accent="blue"
        actions={
          <Button
            type="button"
            variant="outline"
            className="lg:hidden"
            onClick={() => scrollToSection('formulario')}
          >
            <Plus aria-hidden="true" /> Nova pergunta
          </Button>
        }
      />

      <DetailLayout
        aside={
          <Card id="formulario" tabIndex={-1} className="scroll-mt-4 outline-none">
            <CardHeader>
              <CardTitle>{form.id ? 'Editar FAQ' : 'Nova FAQ'}</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                <div className="space-y-2">
                  <Label htmlFor="question">Pergunta</Label>
                  <Input
                    id="question"
                    value={form.question}
                    onChange={(e) => setForm((f) => ({ ...f, question: e.target.value }))}
                    maxLength={200}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="answer">Resposta</Label>
                  <Textarea
                    id="answer"
                    value={form.answer}
                    onChange={(e) => setForm((f) => ({ ...f, answer: e.target.value }))}
                    rows={4}
                    maxLength={5000}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="category">Categoria</Label>
                  <Input
                    id="category"
                    value={form.category}
                    onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                    maxLength={80}
                  />
                </div>
                <label className="flex min-h-[44px] cursor-pointer items-center gap-2">
                  <input
                    id="published"
                    type="checkbox"
                    className="h-5 w-5"
                    checked={form.published}
                    onChange={(e) => setForm((f) => ({ ...f, published: e.target.checked }))}
                    aria-label="Publicado"
                  />
                  <span className="text-sm font-medium">Publicado</span>
                </label>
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
          <>
            {desktop || items.length === 0 ? (
              <DataList
                rows={items}
                getKey={(f) => f.id}
                caption="Perguntas frequentes"
                noun={['pergunta', 'perguntas']}
                loading={loading}
                error={failed && 'Não foi possível carregar as perguntas.'}
                onRetry={() => void reload()}
                empty="Nenhuma FAQ cadastrada."
                columns={columns}
                search={(f) => `${f.question} ${f.answer} ${f.category}`}
                searchPlaceholder="Buscar pergunta"
                filters={[
                  { label: 'Categoria', value: (f) => f.category },
                  { label: 'Situação', value: (f) => (f.published ? 'Publicado' : 'Rascunho') },
                ]}
                onOpen={handleEdit}
                card={() => null}
              />
            ) : (
              <div className="space-y-6">
                {groups.map(({ category, items: faqs }) => (
                  <section key={category}>
                    <h2 className="mb-2 text-lg font-heading font-semibold">{category}</h2>
                    <ul className="space-y-2">
                      {faqs.map((item, idx) => {
                        const isFirst = idx === 0;
                        const isLast = idx === faqs.length - 1;
                        return (
                          <li key={item.id}>
                            <Card>
                              <CardContent className="p-3 sm:p-4">
                                <div className="flex flex-wrap items-start justify-between gap-3">
                                  <div className="min-w-[min(16rem,100%)] flex-1">
                                    <p className="font-medium text-sm">{item.question}</p>
                                    <p className="mt-1 text-xs text-muted-foreground line-clamp-2">
                                      {item.answer}
                                    </p>
                                    <div className="mt-2">
                                      <PublishedBadge published={item.published} />
                                    </div>
                                  </div>
                                  <div className="flex flex-wrap gap-2">
                                    <Button
                                      variant="outline"
                                      size="icon"
                                      aria-label={`Mover para cima: ${item.question}`}
                                      disabled={isFirst}
                                      onClick={() => handleMove(item, 'up')}
                                    >
                                      <ArrowUp aria-hidden="true" />
                                    </Button>
                                    <Button
                                      variant="outline"
                                      size="icon"
                                      aria-label={`Mover para baixo: ${item.question}`}
                                      disabled={isLast}
                                      onClick={() => handleMove(item, 'down')}
                                    >
                                      <ArrowDown aria-hidden="true" />
                                    </Button>
                                    <Button variant="outline" onClick={() => handleEdit(item)}>
                                      Editar
                                    </Button>
                                    <Button
                                      variant="outline"
                                      onClick={() => handleTogglePublish(item)}
                                    >
                                      {item.published ? 'Despublicar' : 'Publicar'}
                                    </Button>
                                    <ConfirmDeleteButton
                                      name={item.question}
                                      onConfirm={() => handleDelete(item.id)}
                                    />
                                  </div>
                                </div>
                              </CardContent>
                            </Card>
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                ))}
              </div>
            )}
          </>
        }
      />
    </Page>
  );
}
