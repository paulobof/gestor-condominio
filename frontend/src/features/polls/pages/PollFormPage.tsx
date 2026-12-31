import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Plus, X } from 'lucide-react';
import { Page, PageHeader } from '@/components/layout/Page';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { instantToLocalInput, localInputToInstant } from '@/lib/date';
import { createPoll, getAdminPoll, pollError, updatePoll, type PollAdmin } from '../api/pollsApi';
import { BackLink, PollPlaceholder } from '../components/PollShell';
import { usePoll } from '../usePoll';

const LIST = '/admin/enquetes';
const MIN_OPTIONS = 2;
const MAX_OPTIONS = 10;

type Errors = Partial<Record<'title' | 'options' | 'closesAt', string>>;

export function PollFormPage() {
  const { id } = useParams<{ id: string }>();
  return id ? <EditPoll id={id} /> : <PollForm />;
}

function EditPoll({ id }: { id: string }) {
  const navigate = useNavigate();
  const { poll, error, reload } = usePoll<PollAdmin>(id, getAdminPoll);
  const locked = !!poll && poll.status !== 'DRAFT';

  // Aberta ou encerrada não se edita: volta para a tela dela.
  useEffect(() => {
    if (locked) navigate(`${LIST}/${id}`, { replace: true });
  }, [locked, id, navigate]);

  if (!poll || locked)
    return <PollPlaceholder back={`${LIST}/${id}`} error={error} onRetry={reload} />;
  return <PollForm poll={poll} />;
}

function validate(title: string, options: string[], closesAt: string): Errors {
  const errors: Errors = {};
  if (!title.trim()) errors.title = 'Escreva a pergunta.';
  const labels = options.map((o) => o.trim().toLowerCase());
  if (labels.some((l) => !l)) errors.options = 'Preencha todas as opções ou remova as vazias.';
  else if (new Set(labels).size < labels.length) errors.options = 'Há opções repetidas.';
  if (!closesAt) errors.closesAt = 'Informe a data e a hora do encerramento.';
  else if (new Date(localInputToInstant(closesAt)) <= new Date())
    errors.closesAt = 'O encerramento precisa ser no futuro.';
  return errors;
}

function PollForm({ poll }: { poll?: PollAdmin }) {
  const navigate = useNavigate();
  const [title, setTitle] = useState(poll?.title ?? '');
  const [description, setDescription] = useState(poll?.description ?? '');
  const [options, setOptions] = useState(poll?.options.map((o) => o.label) ?? ['', '']);
  const [closesAt, setClosesAt] = useState(poll ? instantToLocalInput(poll.closesAt) : '');
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);
  const list = useRef<HTMLOListElement>(null);
  const focusLast = useRef(false);

  // Opção nova já recebe o foco, para digitar direto.
  useEffect(() => {
    if (!focusLast.current) return;
    focusLast.current = false;
    list.current?.querySelector<HTMLInputElement>('li:last-child input')?.focus();
  }, [options.length]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const found = validate(title, options, closesAt);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setSaving(true);
    try {
      const body = {
        title: title.trim(),
        description: description.trim() || null,
        options: options.map((o) => o.trim()),
        closesAt: localInputToInstant(closesAt),
      };
      const saved = poll ? await updatePoll(poll.id, body) : await createPoll(body);
      toast.success('Rascunho salvo. Confira e abra a votação.');
      navigate(`${LIST}/${saved.id}`, { replace: true });
    } catch (err) {
      toast.error(pollError(err, 'Não foi possível salvar a enquete.'));
      setSaving(false);
    }
  };

  return (
    <Page variant="form">
      <BackLink to={poll ? `${LIST}/${poll.id}` : LIST} />
      <PageHeader
        title={poll ? 'Editar enquete' : 'Nova enquete'}
        accent="ink"
        description="Fica como rascunho até você abrir a votação."
      />
      <form onSubmit={submit} className="space-y-6" noValidate>
        <div className="space-y-2">
          <Label htmlFor="title">Pergunta</Label>
          <Input
            id="title"
            value={title}
            maxLength={140}
            onChange={(e) => setTitle(e.target.value)}
            aria-invalid={!!errors.title}
            aria-describedby={errors.title && 'title-error'}
          />
          <FieldError id="title-error">{errors.title}</FieldError>
        </div>
        <div className="space-y-2">
          <Label htmlFor="description">Descrição (opcional)</Label>
          <Textarea
            id="description"
            value={description}
            rows={4}
            maxLength={2000}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>
        <fieldset className="space-y-3" aria-describedby={errors.options && 'options-error'}>
          <legend className="text-sm font-medium">Opções (de 2 a 10, escolha única)</legend>
          <ol ref={list} className="space-y-2">
            {options.map((o, i) => (
              <li key={i} className="flex gap-2">
                <Input
                  aria-label={`Opção ${i + 1}`}
                  placeholder={`Opção ${i + 1}`}
                  value={o}
                  maxLength={120}
                  onChange={(e) =>
                    setOptions((all) => all.map((x, j) => (j === i ? e.target.value : x)))
                  }
                />
                {options.length > MIN_OPTIONS && (
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="shrink-0"
                    aria-label={`Remover opção ${i + 1}`}
                    onClick={() => setOptions((all) => all.filter((_, j) => j !== i))}
                  >
                    <X aria-hidden="true" />
                  </Button>
                )}
              </li>
            ))}
          </ol>
          <FieldError id="options-error">{errors.options}</FieldError>
          {options.length < MAX_OPTIONS && (
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                focusLast.current = true;
                setOptions((all) => [...all, '']);
              }}
            >
              <Plus aria-hidden="true" /> Adicionar opção
            </Button>
          )}
        </fieldset>
        <div className="space-y-2">
          <Label htmlFor="closesAt">Encerramento (horário de Brasília)</Label>
          <Input
            id="closesAt"
            type="datetime-local"
            value={closesAt}
            onChange={(e) => setClosesAt(e.target.value)}
            className="sm:max-w-64"
            aria-invalid={!!errors.closesAt}
            aria-describedby={errors.closesAt && 'closesAt-error'}
          />
          <FieldError id="closesAt-error">{errors.closesAt}</FieldError>
        </div>
        <Button type="submit" disabled={saving} className="w-full sm:w-auto">
          {saving ? 'Salvando…' : 'Salvar rascunho'}
        </Button>
      </form>
    </Page>
  );
}

function FieldError({ id, children }: { id: string; children?: string }) {
  if (!children) return null;
  return (
    <p id={id} role="alert" className="text-sm text-destructive">
      {children}
    </p>
  );
}
