import { RemotePhoto } from '@/components/photos/RemotePhoto';
import { complaintPhotoPath, type Complaint } from '../api/complaintsApi';

/** Primeira foto (menor `ordering`) nos itens de lista, que já são links; sem foto, nada. */
export function ComplaintThumbnail({
  c,
  photoPath = complaintPhotoPath,
}: {
  c: Complaint;
  /** A síndica tem endpoint próprio. */
  photoPath?: (complaintId: string, photoId: string) => string;
}) {
  const first = [...c.photos].sort((a, b) => a.ordering - b.ordering)[0];
  if (!first) return null;
  return (
    <div className="h-16 w-16 shrink-0 self-start overflow-hidden rounded-md border bg-muted">
      <RemotePhoto
        path={photoPath(c.id, first.id)}
        alt={c.code != null ? `Foto da reclamação #${c.code}` : 'Foto da reclamação'}
        zoomable={false}
      />
    </div>
  );
}
