import { useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

/** Campo + botão para adicionar um item ao catálogo. */
export function AddItem({
  label,
  button,
  onAdd,
}: {
  label: string;
  button: string;
  onAdd: (name: string) => Promise<boolean>;
}) {
  const [name, setName] = useState('');
  const id = useId(); // "Novo subtipo" se repete por tipo: id precisa ser único
  return (
    <div className="flex flex-wrap items-end gap-2">
      <div className="space-y-1">
        <Label htmlFor={id}>{label}</Label>
        <Input id={id} value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
      </div>
      <Button
        disabled={!name.trim()}
        onClick={async () => {
          if (await onAdd(name.trim())) setName('');
        }}
      >
        {button}
      </Button>
    </div>
  );
}
