import { useEffect, useState } from 'react';
import { fetchCurrent } from './api/consentApi';
import { PolicyText } from './PolicyText';

interface Props {
  accepted: boolean;
  onChange: (accepted: boolean, version: string | null) => void;
}

export function ConsentBox({ accepted, onChange }: Props) {
  const [doc, setDoc] = useState<{ version: string; body: string } | null>(null);

  useEffect(() => {
    fetchCurrent()
      .then(setDoc)
      .catch(() => setDoc(null));
  }, []);

  if (!doc) return <p className="text-sm text-muted-foreground">Carregando termo...</p>;

  return (
    <div className="space-y-3">
      <div className="max-h-72 overflow-y-auto rounded-md border border-border bg-muted/30 p-4 text-sm leading-relaxed">
        <PolicyText body={doc.body} />
      </div>
      <label className="flex min-h-[44px] cursor-pointer items-center gap-3 text-sm">
        <input
          type="checkbox"
          checked={accepted}
          onChange={(e) => onChange(e.target.checked, doc.version)}
          className="h-5 w-5 shrink-0 accent-primary"
        />
        <span>Li e aceito o termo de privacidade (versão {doc.version}).</span>
      </label>
    </div>
  );
}
