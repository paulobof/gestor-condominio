import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, MapPin } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { useBackTo } from '@/lib/useBackTo';
import type { Complaint } from '../api/complaintsApi';
import { ComplaintTimeline } from './ComplaintTimeline';
import { StatusBadge } from './StatusBadge';

export function BackLink({ to }: { to: string }) {
  return (
    <Button asChild variant="ghost" className="-ml-2 px-2">
      <Link to={useBackTo(to)}>
        <ArrowLeft aria-hidden="true" /> Voltar
      </Link>
    </Button>
  );
}

/** Topo do detalhe, igual para morador, gestão e síndica. */
export function ComplaintHeading({ c, children }: { c: Complaint; children?: ReactNode }) {
  return (
    <CardHeader className="space-y-2 p-4 sm:p-6">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-medium tabular-nums text-muted-foreground">
          {c.code != null ? `#${c.code}` : ''}
        </span>
        <StatusBadge status={c.status} />
      </div>
      <h1 className="text-xl font-semibold leading-tight sm:text-2xl">
        {c.typeName} › {c.subtypeName}
      </h1>
      <p className="flex items-start gap-1.5 text-sm text-muted-foreground">
        <MapPin aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
        <span>
          {c.locationName}
          {c.locationDetail ? ` — ${c.locationDetail}` : ''}
        </span>
      </p>
      {children}
    </CardHeader>
  );
}

export function TimelineCard({ c }: { c: Complaint }) {
  return (
    <Card>
      <CardHeader className="p-4 pb-3 sm:p-6 sm:pb-4">
        <h2 className="text-lg font-semibold leading-none">Andamento</h2>
      </CardHeader>
      <CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
        <ComplaintTimeline c={c} />
      </CardContent>
    </Card>
  );
}
