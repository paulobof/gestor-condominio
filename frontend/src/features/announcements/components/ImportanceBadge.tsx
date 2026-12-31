import type { AnnouncementImportance } from '../api/announcementsApi';

const IMPORTANCE_LABEL: Record<AnnouncementImportance, string> = {
  HIGH: 'Urgente',
  MEDIUM: 'Importante',
  LOW: 'Informativo',
};

const TONE: Record<AnnouncementImportance, string> = {
  HIGH: 'bg-[hsl(var(--brand-red))] text-white',
  MEDIUM: 'bg-[hsl(var(--brand-yellow))] text-black',
  LOW: 'bg-primary text-primary-foreground',
};

/** Selo de importância. O amarelo da marca só tem contraste com texto escuro. */
export function ImportanceBadge({ importance }: { importance: AnnouncementImportance }) {
  return (
    <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${TONE[importance]}`}>
      {IMPORTANCE_LABEL[importance]}
    </span>
  );
}
