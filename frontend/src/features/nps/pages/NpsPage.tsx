import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { Page, PageHeader } from '@/components/layout/Page';
import { ErrorState, ListSkeleton } from '@/components/list/ListStates';
import { TabBar, TabPanel, type TabOption } from '@/components/list/TabBar';
import { useAuth } from '@/features/auth/useAuth';
import {
  getMyNps,
  getNpsResults,
  type AreaResult,
  type AreaStatus,
  type MyNps,
} from '../api/npsApi';
import { AreaRatingCard } from '../components/AreaRatingCard';
import { NpsComments } from '../components/NpsComments';
import { NpsResults } from '../components/NpsResults';

type Tab = 'avaliar' | 'resultados' | 'comentarios';

export function NpsPage() {
  const { user } = useAuth();
  const hasUnit = !!user?.unitId;
  const canReadComments = user?.authorities.includes('NPS_COMMENT_VIEW') ?? false;
  const tabs: TabOption<Tab>[] = [
    ...(hasUnit ? [{ key: 'avaliar' as const, label: 'Avaliar' }] : []),
    { key: 'resultados', label: 'Resultados' },
    ...(canReadComments ? [{ key: 'comentarios' as const, label: 'Comentários' }] : []),
  ];
  const [params, setParams] = useSearchParams();
  const tab = tabs.find((t) => t.key === params.get('aba'))?.key ?? tabs[0].key;

  return (
    <Page variant="table">
      <PageHeader
        title="Avaliação"
        accent="green"
        description={
          hasUnit
            ? 'Dê sua nota às áreas do condomínio e veja os resultados.'
            : 'Veja como os moradores avaliam as áreas do condomínio. Só quem mora em uma unidade aprovada pode avaliar.'
        }
      />
      <TabBar
        id="avaliacao"
        label="Avaliação"
        tabs={tabs}
        value={tab}
        onChange={(aba) => setParams({ aba }, { replace: true })}
      />
      <TabPanel id="avaliacao" value={tab}>
        {tab === 'avaliar' && <RatingTab />}
        {tab === 'resultados' && <ResultsTab />}
        {tab === 'comentarios' && <NpsComments />}
      </TabPanel>
    </Page>
  );
}

function RatingTab() {
  const [mine, setMine] = useState<MyNps | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    setFailed(false);
    getMyNps()
      .then(setMine)
      .catch(() => setFailed(true));
  }, []);
  useEffect(load, [load]);

  if (failed) {
    return <ErrorState onRetry={load}>Não foi possível carregar suas avaliações.</ErrorState>;
  }
  if (!mine) return <ListSkeleton />;
  if (!mine.hasUnit) return <p>Só quem mora em uma unidade aprovada pode avaliar.</p>;

  const replace = (saved: AreaStatus) =>
    setMine({ ...mine, areas: mine.areas.map((a) => (a.area === saved.area ? saved : a)) });

  return (
    <>
      <div className="flex max-w-4xl items-start gap-3 rounded-lg border bg-card p-4 text-sm">
        <ShieldCheck aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
        <div className="space-y-1.5">
          <p className="font-medium">Avalie as áreas que quiser. Antes, saiba que:</p>
          <ul className="list-disc space-y-1 pl-4">
            <li>
              Vale uma avaliação por unidade em cada área, e{' '}
              <strong>só dá para mudar a nota e o comentário depois de 3 meses</strong>.
            </li>
            <li>
              O app não mostra a ninguém quem avaliou nem de qual unidade. Quem mora com você vê só
              que a unidade já avaliou.
            </li>
            <li>
              A gestão lê os comentários sem saber quem escreveu: não coloque nome, unidade nem algo
              que identifique você.
            </li>
          </ul>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 min-[1400px]:grid-cols-3">
        {mine.areas.map((s) => (
          <AreaRatingCard key={s.area} status={s} onSaved={replace} onLocked={load} />
        ))}
      </div>
    </>
  );
}

function ResultsTab() {
  const [rows, setRows] = useState<AreaResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    setFailed(false);
    getNpsResults()
      .then(setRows)
      .catch(() => setFailed(true))
      .finally(() => setLoading(false));
  }, []);
  useEffect(load, [load]);

  return <NpsResults rows={rows} loading={loading} failed={failed} onRetry={load} />;
}
