import { useEffect, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { Download, FileText, Plus, Upload } from 'lucide-react';
import { DetailLayout, Page, PageHeader } from '@/components/layout/Page';
import { scrollToSection } from '@/components/layout/PageActions';
import { DataList, type Column } from '@/components/list/DataList';
import { ListCard } from '@/components/list/ListCard';
import { ConfirmDeleteButton } from '@/components/list/ConfirmDeleteButton';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { formatInstantBR } from '@/lib/date';
import { useAuth } from '@/features/auth/useAuth';
import {
  deleteDocument,
  getDocumentBlob,
  listDocuments,
  uploadDocument,
  type DocumentItem,
  type DocumentType,
} from '../api/documentsApi';

const TYPE_LABELS: Record<DocumentType, string> = {
  RI: 'Regimento Interno',
  AGE: 'Assembleia Geral Extraordinária',
  AGO: 'Assembleia Geral Ordinária',
  ATA: 'Ata',
  CONVENCAO: 'Convenção',
  EDITAL: 'Edital',
  OUTRO: 'Outro',
};
const TYPES = Object.keys(TYPE_LABELS) as DocumentType[];

const fileSize = (bytes: number) =>
  bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / 1024 / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB`;

export function DocumentsPage() {
  const { user } = useAuth();
  const canManage = user?.authorities.includes('DOCUMENT_MANAGE') ?? false;

  const [items, setItems] = useState<DocumentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const [title, setTitle] = useState('');
  const [type, setType] = useState<DocumentType>('RI');
  const [file, setFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const load = () => {
    setLoading(true);
    setFailed(false);
    listDocuments()
      .then(setItems)
      .catch(() => {
        setFailed(true);
        toast.error('Erro ao carregar documentos.');
      })
      .finally(() => setLoading(false));
  };

  useEffect(load, []);

  const handleDownload = async (d: DocumentItem) => {
    try {
      const blob = await getDocumentBlob(d.id);
      const url = URL.createObjectURL(blob);
      window.open(url, '_blank', 'noopener,noreferrer');
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch {
      toast.error('Erro ao abrir o documento.');
    }
  };

  const handleUpload = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      toast.error('Informe um título.');
      return;
    }
    if (!file) {
      toast.error('Selecione um arquivo PDF.');
      return;
    }
    if (file.type !== 'application/pdf') {
      toast.error('Apenas PDF é aceito.');
      return;
    }
    setSubmitting(true);
    try {
      await uploadDocument(title.trim(), type, file);
      toast.success('Documento enviado.');
      setTitle('');
      setType('RI');
      setFile(null);
      load();
    } catch {
      toast.error('Erro ao enviar o documento.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteDocument(id);
      toast.success('Documento removido.');
      setItems((prev) => prev.filter((x) => x.id !== id));
    } catch {
      toast.error('Erro ao remover o documento.');
    }
  };

  const actions = (d: DocumentItem) => (
    <>
      <Button
        type="button"
        variant="outline"
        aria-label={`Baixar ${d.title}`}
        onClick={() => handleDownload(d)}
      >
        <Download aria-hidden="true" /> Baixar
      </Button>
      {canManage && <ConfirmDeleteButton name={d.title} onConfirm={() => handleDelete(d.id)} />}
    </>
  );
  const columns: Column<DocumentItem>[] = [
    {
      header: 'Documento',
      sort: (d) => d.title,
      cell: (d) => <span className="font-medium">{d.title}</span>,
    },
    {
      header: 'Tipo',
      className: 'w-44',
      sort: (d) => TYPE_LABELS[d.type],
      cell: (d) => TYPE_LABELS[d.type],
    },
    {
      header: 'Publicado em',
      from: canManage ? 'wide' : undefined,
      className: 'w-32 tabular-nums',
      sort: (d) => d.createdAt,
      cell: (d) => formatInstantBR(d.createdAt),
    },
    {
      header: 'Tamanho',
      from: canManage ? 'full' : undefined,
      className: 'w-24 tabular-nums',
      sort: (d) => d.sizeBytes,
      cell: (d) => fileSize(d.sizeBytes),
    },
    {
      header: 'Ações',
      className: canManage ? 'w-[13.5rem]' : 'w-28',
      actions: true,
      cell: actions,
    },
  ];
  const list = (
    <DataList
      rows={items}
      getKey={(d) => d.id}
      caption="Documentos"
      noun={['documento', 'documentos']}
      columns={columns}
      loading={loading}
      error={failed && 'Não foi possível carregar os documentos.'}
      onRetry={load}
      empty={
        canManage
          ? 'Nenhum documento publicado. Publique aqui o regimento interno, atas de assembleia e outros documentos do condomínio.'
          : 'Nenhum documento publicado ainda. A administração publica aqui o regimento interno, atas de assembleia e outros documentos do condomínio.'
      }
      emptyAction={
        canManage && (
          <Button
            type="button"
            variant="outline"
            className="min-h-[44px]"
            onClick={() => scrollToSection('enviar')}
          >
            Enviar o primeiro documento
          </Button>
        )
      }
      search={(d) => `${d.title} ${TYPE_LABELS[d.type]}`}
      searchPlaceholder="Buscar documento"
      filters={[{ label: 'Tipo de documento', value: (d) => TYPE_LABELS[d.type] }]}
      card={(d) => (
        <ListCard title={d.title} actions={actions(d)}>
          <p className="text-muted-foreground">{TYPE_LABELS[d.type]}</p>
        </ListCard>
      )}
    />
  );

  return (
    <Page variant="table">
      <PageHeader
        documentTitle="Documentos"
        title={
          <>
            <FileText className="h-6 w-6" aria-hidden="true" />
            Documentos
          </>
        }
        description={
          <span className="text-sm">
            Documentos do condomínio (regimento interno, assembleias e outros).
          </span>
        }
        actions={
          canManage && (
            <Button
              type="button"
              variant="outline"
              className="lg:hidden"
              onClick={() => scrollToSection('enviar')}
            >
              <Plus aria-hidden="true" /> Novo documento
            </Button>
          )
        }
      />

      {canManage ? (
        <DetailLayout
          main={list}
          aside={
            <Card id="enviar" tabIndex={-1} className="scroll-mt-4 outline-none">
              <CardHeader>
                <CardTitle className="text-base">Enviar documento</CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleUpload} className="flex flex-col gap-3">
                  <div>
                    <Label htmlFor="doc-title">Título</Label>
                    <Input
                      id="doc-title"
                      value={title}
                      maxLength={180}
                      onChange={(e) => setTitle(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label htmlFor="doc-type">Tipo</Label>
                    <select
                      id="doc-type"
                      value={type}
                      onChange={(e) => setType(e.target.value as DocumentType)}
                      className="block min-h-[44px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    >
                      {TYPES.map((t) => (
                        <option key={t} value={t}>
                          {TYPE_LABELS[t]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <Label htmlFor="doc-file">Arquivo (PDF, até 5MB)</Label>
                    <input
                      id="doc-file"
                      type="file"
                      accept="application/pdf,.pdf"
                      onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                      className="block w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="flex justify-end">
                    <Button type="submit" disabled={submitting}>
                      <Upload className="mr-2 h-4 w-4" aria-hidden="true" />
                      Enviar
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          }
        />
      ) : (
        list
      )}
    </Page>
  );
}
