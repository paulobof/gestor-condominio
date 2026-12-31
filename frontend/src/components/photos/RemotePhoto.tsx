import { useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import { PhotoView } from './PhotoView';

/**
 * Foto servida pela API. `<img src>` não envia o Bearer, então os bytes são baixados pelo cliente
 * autenticado e viram object URL. Só baixa quando a miniatura chega perto da tela.
 */
export function RemotePhoto({
  path,
  alt,
  zoomable = true,
}: {
  /** Caminho na API, ex.: `/complaints/{id}/photos/{photoId}/file`. */
  path: string;
  alt: string;
  zoomable?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(() => typeof IntersectionObserver === 'undefined');
  const [attempt, setAttempt] = useState(0);
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (near || !ref.current) return;
    const observer = new IntersectionObserver(
      (entries) => entries.some((e) => e.isIntersecting) && setNear(true),
      { rootMargin: '200px' }
    );
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [near]);

  useEffect(() => {
    if (!near) return;
    let active = true;
    let objectUrl: string | null = null;
    setUrl(null);
    setFailed(false);
    api
      .get<Blob>(path, { responseType: 'blob' })
      .then(({ data }) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(data);
        setUrl(objectUrl);
      })
      .catch(() => active && setFailed(true));
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [near, path, attempt]);

  return (
    <div ref={ref} className="h-full w-full">
      <PhotoView
        url={url}
        alt={alt}
        failed={failed}
        onError={() => setFailed(true)}
        onRetry={() => setAttempt((n) => n + 1)}
        zoomable={zoomable}
      />
    </div>
  );
}
