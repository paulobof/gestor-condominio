import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Page, PageHeader } from '@/components/layout/Page';
import { formatDateBR, formatInstantBR } from '@/lib/date';
import { syndicComplaintPhotoPath, syndicList, type Complaint } from '../api/complaintsApi';
import { ComplaintThumbnail } from '../components/ComplaintThumbnail';

/** Tela da síndica: só as reclamações encaminhadas a ela, sem autor nem unidade. */
export function SyndicComplaintsPage() {
  const [rows, setRows] = useState<Complaint[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [page, setPage] = useState({ number: 0, totalPages: 1 });

  const load = (pageNo: number) => {
    setLoading(true);
    syndicList(pageNo)
      .then((p) => {
        setRows((prev) => (pageNo === 0 ? p.content : [...prev, ...p.content]));
        setPage({ number: p.number, totalPages: p.totalPages });
      })
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  };

  useEffect(() => load(0), []);

  return (
    <Page variant="list">
      <PageHeader title="Reclamações para a síndica" />
      <p className="text-sm text-muted-foreground">
        Reclamações que a gestão encaminhou. Defina o prazo, responda, marque como resolvida ou
        reprove com o motivo.
      </p>
      {loading && rows.length === 0 && <p>Carregando…</p>}
      {error && <p role="alert">Não foi possível carregar as reclamações.</p>}
      {!loading && !error && rows.length === 0 && (
        <p className="text-muted-foreground">Nenhuma reclamação aguardando você.</p>
      )}
      <ul className="grid grid-cols-1 gap-2 xl:grid-cols-2">
        {rows.map((c) => (
          <li key={c.id}>
            <Link
              to={`/sindica/reclamacoes/${c.id}`}
              className="flex min-h-[44px] gap-3 rounded-lg border p-3 hover:bg-muted/50"
            >
              <ComplaintThumbnail c={c} photoPath={syndicComplaintPhotoPath} />
              <div className="min-w-0 flex-1 space-y-1">
                <p className="font-medium">
                  #{c.code} {c.typeName} › {c.subtypeName} — {c.locationName}
                </p>
                <p className="text-sm text-muted-foreground">
                  Encaminhada em {formatInstantBR(c.forwardedAt)}
                  {c.dueDate ? ` · prazo ${formatDateBR(c.dueDate)}` : ' · sem prazo'}
                  {c.syndicResponse ? ' · respondida' : ''}
                </p>
              </div>
            </Link>
          </li>
        ))}
      </ul>
      {!loading && page.number + 1 < page.totalPages && (
        <Button variant="outline" className="min-h-[44px]" onClick={() => load(page.number + 1)}>
          Carregar mais
        </Button>
      )}
    </Page>
  );
}
