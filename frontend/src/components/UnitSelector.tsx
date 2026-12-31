import { useEffect, useState } from 'react';
import { Label } from '@/components/ui/label';
import { lookupUnit } from '@/features/consent/api/consentApi';

interface Props {
  value: string | null;
  onChange: (code: string | null, hasActiveMaster: boolean | null) => void;
}

const TOWERS = ['A', 'B', 'C'];
const FLOORS = Array.from({ length: 32 - 4 + 1 }, (_, i) => i + 4);
const POSITIONS = [1, 2, 3, 4, 5, 6];

export function UnitSelector({ value, onChange }: Props) {
  const [tower, setTower] = useState<string>('');
  const [floor, setFloor] = useState<number | ''>('');
  const [position, setPosition] = useState<number | ''>('');

  useEffect(() => {
    if (tower && floor && position) {
      const code = `${floor}${String(position).padStart(2, '0')}${tower}`;
      lookupUnit(code)
        .then((r) => onChange(code, r.hasActiveMaster))
        .catch(() => onChange(null, null));
    } else {
      onChange(null, null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tower, floor, position]);

  return (
    <div className="grid grid-cols-3 gap-3">
      <div>
        <Label htmlFor="unit-tower">Torre</Label>
        <select
          id="unit-tower"
          className="min-h-[44px] w-full rounded-md border border-input bg-background px-3 py-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          value={tower}
          onChange={(e) => setTower(e.target.value)}
        >
          <option value="">—</option>
          {TOWERS.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
      </div>
      <div>
        <Label htmlFor="unit-floor">Andar</Label>
        <select
          id="unit-floor"
          className="min-h-[44px] w-full rounded-md border border-input bg-background px-3 py-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          value={floor}
          onChange={(e) => setFloor(e.target.value ? parseInt(e.target.value, 10) : '')}
        >
          <option value="">—</option>
          {FLOORS.map((f) => (
            <option key={f} value={f}>
              {f}
            </option>
          ))}
        </select>
      </div>
      <div>
        <Label htmlFor="unit-position">Apto</Label>
        <select
          id="unit-position"
          className="min-h-[44px] w-full rounded-md border border-input bg-background px-3 py-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          value={position}
          onChange={(e) => setPosition(e.target.value ? parseInt(e.target.value, 10) : '')}
        >
          <option value="">—</option>
          {POSITIONS.map((p) => (
            <option key={p} value={p}>
              {String(p).padStart(2, '0')}
            </option>
          ))}
        </select>
      </div>
      {value && (
        <p className="col-span-3 text-sm text-muted-foreground">
          Unidade selecionada: <strong>{value}</strong>
        </p>
      )}
    </div>
  );
}
