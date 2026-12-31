import type { AnnouncementImportance } from '../api/announcementsApi';

export const IMPORTANCE_COLOR: Record<AnnouncementImportance, string> = {
  HIGH: 'hsl(var(--brand-red))',
  MEDIUM: 'hsl(var(--brand-yellow))',
  LOW: 'hsl(var(--brand-blue))',
};
