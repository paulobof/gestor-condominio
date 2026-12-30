import { useCallback, useEffect, useId, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { ArrowDown, ArrowLeft, ArrowUp, Pencil } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Page, PageHeader } from '@/components/layout/Page';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  adminCatalog,
  backendMessage,
  createLocation,
  createSubtype,
  createType,
  moveCatalogItem,
  setTypeShowOnBoard,
  updateLocation,
  updateSubtype,
  updateType,
  type Catalog,
  type CatalogItem,
  type CatalogItemBody,
  type CatalogKind,
} from '../api/complaintsApi';

const nextOrder = (items: CatalogItem[]) =>
  items.reduce((max, i) => Math.max(max, i.sortOrder), 0) + 1;

/** Linha de um item: renomear inline, ativar/desativar e mover para cima/baixo. */
function ItemRow({
  item,
  onSave,
  onMove,
  first,
  last,
}: {
  item: CatalogItem;
  onSave: (body: CatalogItemBody) => Promise<void>;
  onMove: (direction: 'UP' | 'DOWN') => void;
  first: boolean;
  last: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(item.name);

  return (
    <li className="flex min-h-[44px] flex-wrap items-center gap-2">
      {editing ? (
        <>
          <Input
            aria-label={`Novo nome de ${item.name}`}
            value={name}
            maxLength={80}
            onChange={(e) => setName(e.target.value)}
            className="max-w-xs"
          />
          <Button
            className="min-h-[44px]"
            onClick={async () => {
              await onSave({ name: name.trim(), sortOrder: item.sortOrder, active: item.active });
              setEditing(false);
            }}
            disabled={!name.trim()}
          >
            Salvar
          </Button>
        </>
      ) : (
        <>
          <span className={item.active ? '' : 'text-muted-foreground line-through'}>
            {item.name}
          </span>
          <Button
            variant="ghost"
            className="min-h-[44px]"
            aria-label={`Renomear ${item.name}`}
            onClick={() => setEditing(true)}
          >
            <Pencil aria-hidden="true" />
          </Button>
        </>
      )}
      <Button
        variant="outline"
        className="min-h-[44px]"
        aria-label={`${item.active ? 'Desativar' : 'Ativar'} ${item.name}`}
        onClick={() => onSave({ name: item.name, sortOrder: item.sortOrder, active: !item.active })}
      >
        {item.active ? 'Desativar' : 'Ativar'}
      </Button>
      <Button
        variant="ghost"
        className="min-h-[44px] min-w-[44px]"
        aria-label={`Mover ${item.name} para cima`}
        disabled={first}
        onClick={() => onMove('UP')}
      >
        <ArrowUp aria-hidden="true" />
      </Button>
      <Button
        variant="ghost"
        className="min-h-[44px] min-w-[44px]"
        aria-label={`Mover ${item.name} para baixo`}
        disabled={last}
        onClick={() => onMove('DOWN')}
      >
        <ArrowDown aria-hidden="true" />
      </Button>
    </li>
  );
}

/** Campo + botão para adicionar um item. */
function AddItem({
  label,
  button,
  onAdd,
}: {
  label: string;
  button: string;
  onAdd: (name: string) => Promise<boolean>;
}) {
  const [name, setName] = useState('');
  const id = useId(); // "Novo subtipo" se repete por tipo: id precisa ser único
  return (
    <div className="flex flex-wrap items-end gap-2">
      <div className="space-y-1">
        <Label htmlFor={id}>{label}</Label>
        <Input id={id} value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
      </div>
      <Button
        className="min-h-[44px]"
        disabled={!name.trim()}
        onClick={async () => {
          if (await onAdd(name.trim())) setName('');
        }}
      >
        {button}
      </Button>
    </div>
  );
}

type CatalogSection = 'types' | 'locations';

/** Cada parte tem endereço próprio, que é o que os subitens do menu abrem. */
const SECTIONS: { section: CatalogSection; to: string; label: string }[] = [
  { section: 'types', to: '/admin/reclamacoes/catalogo', label: 'Tipos e subtipos' },
  { section: 'locations', to: '/admin/reclamacoes/catalogo/locais', label: 'Locais' },
];

export function ComplaintCatalogPage({ section }: { section: CatalogSection }) {
  const [catalog, setCatalog] = useState<Catalog | null>(null);

  const load = useCallback(() => {
    adminCatalog()
      .then(setCatalog)
      .catch(() => toast.error('Erro ao carregar o catálogo.'));
  }, []);

  useEffect(load, [load]);

  /** Executa, recarrega e devolve se deu certo. */
  const run = async (fn: () => Promise<unknown>) => {
    try {
      await fn();
      toast.success('Catálogo atualizado.');
      load();
      return true;
    } catch (err) {
      toast.error(backendMessage(err, 'Não foi possível salvar.'));
      return false;
    }
  };

  const move = (kind: CatalogKind, id: string) => (direction: 'UP' | 'DOWN') => {
    void run(() => moveCatalogItem(kind, id, direction));
  };

  if (!catalog) return <Page variant="list">Carregando…</Page>;

  return (
    <Page variant="list">
      <Button asChild variant="ghost" className="-ml-2 min-h-[44px] px-2">
        <Link to="/admin/reclamacoes">
          <ArrowLeft aria-hidden="true" /> Voltar
        </Link>
      </Button>
      <PageHeader
        title="Catálogo de reclamações"
        description="Itens desativados somem do formulário, mas reclamações antigas continuam com eles."
      />

      <nav aria-label="Partes do catálogo" className="flex flex-wrap gap-2">
        {SECTIONS.map((s) => (
          <Button
            key={s.section}
            asChild
            variant={s.section === section ? 'default' : 'outline'}
            className="min-h-[44px]"
          >
            <Link to={s.to} aria-current={s.section === section ? 'page' : undefined}>
              {s.label}
            </Link>
          </Button>
        ))}
      </nav>

      {section === 'types' && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Tipos e subtipos</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            {catalog.types.map((t, ti) => (
              <fieldset key={t.id} aria-label={t.name} className="space-y-2 rounded-md border p-3">
                <ul>
                  <ItemRow
                    item={t}
                    onSave={(body) => run(() => updateType(t.id, body)).then(() => {})}
                    onMove={move('types', t.id)}
                    first={ti === 0}
                    last={ti === catalog.types.length - 1}
                  />
                </ul>
                <label className="flex min-h-[44px] items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    className="h-5 w-5"
                    checked={t.showOnBoard}
                    aria-label={`${t.name}: aparece no mural`}
                    onChange={(e) => void run(() => setTypeShowOnBoard(t.id, e.target.checked))}
                  />
                  Aparece no mural
                  {!t.showOnBoard && (
                    <span className="text-muted-foreground">
                      (só o autor e a gestão veem estas reclamações)
                    </span>
                  )}
                </label>
                <ul className="ml-4 space-y-1 border-l pl-4">
                  {t.subtypes.map((s, si) => (
                    <ItemRow
                      key={s.id}
                      item={s}
                      onSave={(body) => run(() => updateSubtype(s.id, body)).then(() => {})}
                      onMove={move('subtypes', s.id)}
                      first={si === 0}
                      last={si === t.subtypes.length - 1}
                    />
                  ))}
                </ul>
                <AddItem
                  label="Novo subtipo"
                  button="Adicionar subtipo"
                  onAdd={(name) =>
                    run(() =>
                      createSubtype(t.id, { name, sortOrder: nextOrder(t.subtypes), active: true })
                    )
                  }
                />
              </fieldset>
            ))}
            <AddItem
              label="Novo tipo"
              button="Adicionar tipo"
              onAdd={(name) =>
                run(() => createType({ name, sortOrder: nextOrder(catalog.types), active: true }))
              }
            />
          </CardContent>
        </Card>
      )}

      {section === 'locations' && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Locais</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <ul className="space-y-1">
              {catalog.locations.map((l, li) => (
                <ItemRow
                  key={l.id}
                  item={l}
                  onSave={(body) => run(() => updateLocation(l.id, body)).then(() => {})}
                  onMove={move('locations', l.id)}
                  first={li === 0}
                  last={li === catalog.locations.length - 1}
                />
              ))}
            </ul>
            <AddItem
              label="Novo local"
              button="Adicionar local"
              onAdd={(name) =>
                run(() =>
                  createLocation({ name, sortOrder: nextOrder(catalog.locations), active: true })
                )
              }
            />
          </CardContent>
        </Card>
      )}
    </Page>
  );
}
