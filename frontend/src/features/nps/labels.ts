import type { NpsArea, NpsGroup } from './api/npsApi';

export const AREA_LABEL: Record<NpsArea, string> = {
  CONCIERGE: 'Portaria',
  CLEANING: 'Limpeza',
  MAINTENANCE: 'Manutenção',
  ADMINISTRATION: 'Administrativo',
  COUNCIL: 'Conselho',
  SYNDIC: 'Síndica',
};
export const AREAS = Object.keys(AREA_LABEL) as NpsArea[];

export const AREA_QUESTION: Record<NpsArea, string> = {
  CONCIERGE: 'Quanto você recomendaria o trabalho da portaria?',
  CLEANING: 'Quanto você recomendaria o trabalho da limpeza?',
  MAINTENANCE: 'Quanto você recomendaria o trabalho da manutenção?',
  ADMINISTRATION: 'Quanto você recomendaria o trabalho do administrativo?',
  COUNCIL: 'Quanto você recomendaria o trabalho do conselho?',
  SYNDIC: 'Quanto você recomendaria o trabalho da síndica?',
};

export const GROUPS: NpsGroup[] = ['PROMOTER', 'PASSIVE', 'DETRACTOR'];

export const GROUP_LABEL: Record<NpsGroup, { one: string; many: string; range: string }> = {
  PROMOTER: { one: 'Promotor', many: 'Promotores', range: '9 e 10' },
  PASSIVE: { one: 'Neutro', many: 'Neutros', range: '7 e 8' },
  DETRACTOR: { one: 'Detrator', many: 'Detratores', range: '0 a 6' },
};

const MONTHS = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
];

/** `2026-03` → `março de 2026`. */
export function monthLabel(month: string): string {
  const [year, m] = month.split('-');
  return `${MONTHS[Number(m) - 1]} de ${year}`;
}

/** NPS com sinal: `+30`, `0`, `−20`. */
export const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');
