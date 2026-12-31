import { cn } from '@/lib/utils';
import { RemotePhoto } from '@/components/photos/RemotePhoto';
import { complaintPhotoPath, type Complaint } from '../api/complaintsApi';

/** Primeira foto (menor `ordering`) nos itens de lista, que já são links; sem foto, nada. */
export function ComplaintThumbnail({
  c,
  photoPath = complaintPhotoPath,
  size = 'md',
}: {
  c: Complaint;
  /** A síndica tem endpoint próprio. */
  photoPath?: (complaintId: string, photoId: string) => string;
  size?: 'sm' | 'md';
}) {
  const first = [...c.photos].sort((a, b) => a.ordering - b.ordering)[0];
  if (!first) return null;
  return (
    <div
      className={cn(
        'shrink-0 self-start overflow-hidden rounded-md border bg-muted',
        size === 'sm' ? 'h-12 w-12' : 'h-16 w-16'
      )}
    >
      <RemotePhoto
        path={photoPath(c.id, first.id)}
        alt={c.code != null ? `Foto da reclamação #${c.code}` : 'Foto da reclamação'}
        zoomable={false}
      />
    </div>
  );
}
