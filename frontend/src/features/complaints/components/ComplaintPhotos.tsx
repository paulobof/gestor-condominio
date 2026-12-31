import { RemotePhoto } from '@/components/photos/RemotePhoto';
import { complaintPhotoPath, type ComplaintPhoto } from '../api/complaintsApi';

/** Galeria somente-leitura. `photoPath` muda na tela da síndica, que tem endpoint próprio. */
export function ComplaintPhotos({
  complaintId,
  photos,
  photoPath = complaintPhotoPath,
}: {
  complaintId: string;
  photos: ComplaintPhoto[];
  photoPath?: (complaintId: string, photoId: string) => string;
}) {
  if (photos.length === 0) return null;
  return (
    <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {photos.map((p, i) => (
        <li key={p.id} className="aspect-square overflow-hidden rounded-md border bg-muted">
          <RemotePhoto path={photoPath(complaintId, p.id)} alt={`Foto ${i + 1} da reclamação`} />
        </li>
      ))}
    </ul>
  );
}
