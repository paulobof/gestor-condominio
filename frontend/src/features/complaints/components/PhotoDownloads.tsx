import { useState } from 'react';
import { toast } from 'sonner';
import { Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { complaintPhotoPath, type Complaint } from '../api/complaintsApi';

const EXTENSION: Record<string, string> = { 'image/png': 'png', 'image/webp': 'webp' };

async function download(c: Complaint) {
  const photos = [...c.photos].sort((a, b) => a.ordering - b.ordering);
  for (const [i, p] of photos.entries()) {
    const { data } = await api.get<Blob>(complaintPhotoPath(c.id, p.id), { responseType: 'blob' });
    const url = URL.createObjectURL(data);
    const a = document.createElement('a');
    a.href = url;
    a.download = `reclamacao-${c.code ?? c.id}-foto-${i + 1}.${EXTENSION[p.contentType] ?? 'jpg'}`;
    document.body.append(a);
    a.click();
    a.remove();
    // Alguns navegadores ainda leem o endereço depois do clique.
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }
}

/** Fotos das reclamações escolhidas, para anexar ao e-mail à mão. */
export function PhotoDownloads({ complaints }: { complaints: Complaint[] }) {
  const [busy, setBusy] = useState(false);
  const withPhotos = complaints.filter((c) => c.photos.length > 0);
  if (withPhotos.length === 0) return null;
  const total = withPhotos.reduce((n, c) => n + c.photos.length, 0);

  const run = async (list: Complaint[]) => {
    setBusy(true);
    try {
      for (const c of list) await download(c);
    } catch {
      toast.error('Não foi possível baixar todas as fotos. Tente de novo.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-label="Fotos para anexar" className="space-y-2 rounded-md border p-3">
      <h3 className="font-medium">Fotos para anexar ({total})</h3>
      <p className="text-sm text-muted-foreground">
        As fotos não vão sozinhas no e-mail, e no app só dá para vê-las com login. Baixe e anexe
        antes de enviar. O navegador pode pedir permissão para baixar vários arquivos.
      </p>
      <div className="flex flex-wrap gap-2">
        {withPhotos.length > 1 && (
          <Button variant="outline" disabled={busy} onClick={() => run(withPhotos)}>
            <Download aria-hidden="true" /> Baixar todas ({total})
          </Button>
        )}
        {withPhotos.map((c) => (
          <Button key={c.id} variant="outline" disabled={busy} onClick={() => run([c])}>
            <Download aria-hidden="true" /> #{c.code}: {c.photos.length}{' '}
            {c.photos.length === 1 ? 'foto' : 'fotos'}
          </Button>
        ))}
      </div>
    </section>
  );
}
