import { useState } from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DataTable } from '@/components/list/DataTable';
import type { Column } from '@/components/list/DataList';
import { Input } from '@/components/ui/input';
import type { CatalogItem, CatalogItemBody, CatalogKind, CatalogType } from '../api/complaintsApi';
import { AddItem } from './AddItem';

export interface CatalogRow {
  kind: CatalogKind;
  item: CatalogItem;
  /** Tipo a que o subtipo pertence. */
  parent?: CatalogType;
  /** Só nos tipos. */
  type?: CatalogType;
  position: number;
  last: boolean;
}

export const rowsOf = (kind: CatalogKind, items: CatalogItem[], parent?: CatalogType) =>
  items.map(
    (item, i): CatalogRow => ({
      kind,
      item,
      parent,
      position: i + 1,
      last: i === items.length - 1,
    })
  );

/** Tipos com os subtipos logo abaixo de cada um, na ordem do formulário. */
export const typeRowsOf = (types: CatalogType[]): CatalogRow[] =>
  rowsOf('types', types).flatMap((row, i) => [
    { ...row, type: types[i] },
    ...rowsOf('subtypes', types[i].subtypes, types[i]),
  ]);

/** Catálogo no computador: um item por linha, com renomear, ativar e ordenar na própria linha. */
export function CatalogTable({
  rows,
  caption,
  noun,
  onSave,
  onMove,
  onShowOnBoard,
  onAddSubtype,
}: {
  rows: CatalogRow[];
  caption: string;
  noun: [string, string];
  /** Devolve se deu certo. */
  onSave: (row: CatalogRow, body: CatalogItemBody) => Promise<boolean>;
  onMove: (row: CatalogRow, direction: 'UP' | 'DOWN') => void;
  onShowOnBoard?: (type: CatalogType, show: boolean) => void;
  onAddSubtype?: (type: CatalogType, name: string) => Promise<boolean>;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  const [addingTo, setAddingTo] = useState<string | null>(null);
  const nested = !!onAddSubtype;

  const columns: Column<CatalogRow>[] = [
    {
      header: 'Nome',
      // Com subtipos a ordem é a da árvore: ordenar por coluna separaria o subtipo do tipo.
      sort: nested ? undefined : (r) => r.item.name,
      cell: (r) =>
        editing === r.item.id ? (
          <RenameForm
            item={r.item}
            onCancel={() => setEditing(null)}
            onSave={async (name) => {
              const ok = await onSave(r, {
                name,
                sortOrder: r.item.sortOrder,
                active: r.item.active,
              });
              if (ok) setEditing(null);
            }}
          />
        ) : (
          <span
            className={
              r.parent ? 'ml-2 block border-l-2 pl-4' : nested ? 'font-semibold' : 'font-medium'
            }
          >
            {r.item.name}
          </span>
        ),
    },
    ...(nested
      ? [
          {
            header: 'Nível',
            from: 'wide' as const,
            className: 'w-44',
            cell: (r: CatalogRow) =>
              r.parent ? (
                <span className="text-muted-foreground">Subtipo de {r.parent.name}</span>
              ) : (
                `Tipo · ${r.type?.subtypes.length ?? 0} subtipo(s)`
              ),
          },
          {
            header: 'Aparece no mural',
            className: 'w-32',
            cell: ({ type }: CatalogRow) =>
              type ? (
                <label className="inline-flex min-h-8 cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-primary"
                    checked={type.showOnBoard}
                    aria-label={`${type.name}: aparece no mural`}
                    onChange={(e) => onShowOnBoard?.(type, e.target.checked)}
                  />
                  {type.showOnBoard ? 'Sim' : 'Não'}
                </label>
              ) : (
                <span className="text-muted-foreground">Segue o tipo</span>
              ),
          },
        ]
      : []),
    {
      header: 'Situação',
      className: 'w-28',
      sort: nested ? undefined : (r) => (r.item.active ? 0 : 1),
      cell: (r) =>
        r.item.active ? 'Ativo' : <span className="text-muted-foreground">Desativado</span>,
    },
    {
      header: 'Ordem',
      className: 'w-32',
      sort: nested ? undefined : (r) => r.position,
      cell: (r) => (
        <span className="flex items-center gap-1">
          <span className="w-6 tabular-nums text-muted-foreground">{r.position}</span>
          <Button
            variant="ghost"
            className="h-11 w-11 p-0"
            aria-label={`Mover ${r.item.name} para cima`}
            disabled={r.position === 1}
            onClick={() => onMove(r, 'UP')}
          >
            <ArrowUp aria-hidden="true" />
          </Button>
          <Button
            variant="ghost"
            className="h-11 w-11 p-0"
            aria-label={`Mover ${r.item.name} para baixo`}
            disabled={r.last}
            onClick={() => onMove(r, 'DOWN')}
          >
            <ArrowDown aria-hidden="true" />
          </Button>
        </span>
      ),
    },
    {
      header: 'Ações',
      className: nested ? 'w-[21rem]' : 'w-52',
      actions: true,
      cell: (r) => (
        <>
          {r.type && (
            <Button
              variant="outline"
              aria-label={`Adicionar subtipo em ${r.item.name}`}
              aria-expanded={addingTo === r.item.id}
              onClick={() => setAddingTo(addingTo === r.item.id ? null : r.item.id)}
            >
              Adicionar subtipo
            </Button>
          )}
          <Button
            variant="outline"
            aria-label={`Renomear ${r.item.name}`}
            onClick={() => setEditing(r.item.id)}
          >
            Renomear
          </Button>
          <Button
            variant="outline"
            aria-label={`${r.item.active ? 'Desativar' : 'Ativar'} ${r.item.name}`}
            onClick={() =>
              void onSave(r, {
                name: r.item.name,
                sortOrder: r.item.sortOrder,
                active: !r.item.active,
              })
            }
          >
            {r.item.active ? 'Desativar' : 'Ativar'}
          </Button>
        </>
      ),
    },
  ];

  return (
    <DataTable
      rows={rows}
      getKey={(r) => r.item.id}
      caption={caption}
      noun={noun}
      columns={columns}
      card={() => null}
      empty="Nenhum item cadastrado."
      search={(r) => `${r.item.name} ${r.parent?.name ?? ''}`}
      searchPlaceholder="Buscar no catálogo"
      filters={[{ label: 'Situação', value: (r) => (r.item.active ? 'Ativo' : 'Desativado') }]}
      below={(r) =>
        r.type &&
        addingTo === r.item.id && (
          <AddItem
            label={`Novo subtipo de ${r.item.name}`}
            button="Adicionar"
            onAdd={(name) => onAddSubtype?.(r.type!, name) ?? Promise.resolve(false)}
          />
        )
      }
    />
  );
}

function RenameForm({
  item,
  onSave,
  onCancel,
}: {
  item: CatalogItem;
  onSave: (name: string) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(item.name);
  return (
    <form
      className="flex flex-wrap items-center gap-1"
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim()) onSave(name.trim());
      }}
    >
      <Input
        // A pessoa acabou de pedir para renomear: o foco segue o pedido.
        ref={(el) => {
          if (el && !el.dataset.focused) {
            el.dataset.focused = 'true';
            el.focus();
          }
        }}
        aria-label={`Novo nome de ${item.name}`}
        value={name}
        maxLength={80}
        onChange={(e) => setName(e.target.value)}
        className="min-w-0 flex-1 basis-40 lg:h-8"
      />
      <Button type="submit" size="sm" className="lg:h-8" disabled={!name.trim()}>
        Salvar
      </Button>
      <Button type="button" size="sm" variant="ghost" className="lg:h-8" onClick={onCancel}>
        Cancelar
      </Button>
    </form>
  );
}
