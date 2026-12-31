import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ImageOff, RotateCw, X } from 'lucide-react';
import { cn } from '@/lib/utils';

function PhotoLightbox({ url, alt, onClose }: { url: string; alt: string; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      // O botão de fechar é o único foco possível dentro do diálogo.
      if (e.key === 'Tab') e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
      opener?.focus();
    };
  }, [onClose]);

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={alt}
      className="fixed inset-0 z-[70] flex items-center justify-center p-4"
    >
      <button
        type="button"
        aria-label="Fechar foto"
        tabIndex={-1}
        className="absolute inset-0 bg-black/90"
        onClick={onClose}
      />
      <img src={url} alt={alt} className="relative max-h-full max-w-full object-contain" />
      <button
        ref={closeRef}
        type="button"
        aria-label="Fechar"
        onClick={onClose}
        className="absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-full bg-black/70 text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
      >
        <X aria-hidden="true" />
      </button>
    </div>,
    document.body
  );
}

/** Miniatura que preenche o contêiner; clicar amplia na própria tela. `url` nula = carregando. */
export function PhotoView({
  url,
  alt,
  failed = false,
  onError,
  onRetry,
  zoomable = true,
}: {
  url: string | null;
  alt: string;
  failed?: boolean;
  onError?: () => void;
  onRetry?: () => void;
  /** false quando a miniatura já está dentro de um link. */
  zoomable?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const box = 'flex h-full w-full flex-col items-center justify-center gap-1 text-center';

  if (failed && !zoomable) {
    return (
      <span role="img" aria-label={`${alt} (não carregou)`} className={box}>
        <ImageOff aria-hidden="true" className="h-5 w-5 text-muted-foreground" />
      </span>
    );
  }
  if (failed) {
    return (
      <div role="alert" className={cn(box, 'p-1 text-xs text-muted-foreground')}>
        <span>Não foi possível carregar a foto</span>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="flex min-h-[44px] items-center gap-1 rounded-md px-2 font-medium text-foreground underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <RotateCw aria-hidden="true" className="h-4 w-4 shrink-0" /> Tentar de novo
          </button>
        )}
      </div>
    );
  }
  if (!url) {
    return <span className={cn(box, 'text-xs text-muted-foreground')}>Carregando…</span>;
  }
  const img = <img src={url} alt={alt} onError={onError} className="h-full w-full object-cover" />;
  if (!zoomable) return img;
  return (
    <>
      <button
        type="button"
        aria-label={`Ampliar: ${alt}`}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        className="block h-full w-full cursor-zoom-in focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        {img}
      </button>
      {open && <PhotoLightbox url={url} alt={alt} onClose={close} />}
    </>
  );
}
