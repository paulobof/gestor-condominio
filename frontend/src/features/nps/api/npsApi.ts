import { api } from '@/lib/api';

/** Áreas avaliadas, na ordem em que aparecem na tela (a mesma do backend). */
export type NpsArea =
  | 'CONCIERGE'
  | 'CLEANING'
  | 'MAINTENANCE'
  | 'ADMINISTRATION'
  | 'COUNCIL'
  | 'SYNDIC';

export type NpsGroup = 'PROMOTER' | 'PASSIVE' | 'DETRACTOR';

export interface AreaStatus {
  area: NpsArea;
  canRate: boolean;
  /** `yyyy-MM-dd`; nulo se a unidade nunca avaliou a área. */
  availableFrom: string | null;
  /** Só vem para quem escreveu a avaliação em vigor. */
  mine: { score: number; comment: string | null } | null;
}

export interface MyNps {
  hasUnit: boolean;
  areas: AreaStatus[];
}

export interface AreaResult {
  area: NpsArea;
  /** Nulo enquanto há poucas avaliações. */
  result: {
    nps: number;
    total: number;
    promoters: number;
    passives: number;
    detractors: number;
  } | null;
  quarters: { year: number; quarter: number; nps: number; total: number }[];
}

export interface NpsComment {
  area: NpsArea;
  /** `yyyy-MM`. */
  month: string;
  group: NpsGroup;
  comment: string;
}

export const COMMENT_MAX = 500;

export async function getMyNps(): Promise<MyNps> {
  return (await api.get<MyNps>('/nps/mine')).data;
}

export async function getNpsResults(): Promise<AreaResult[]> {
  return (await api.get<AreaResult[]>('/nps/results')).data;
}

export async function getNpsComments(): Promise<NpsComment[]> {
  return (await api.get<NpsComment[]>('/nps/comments')).data;
}

export async function rateArea(area: NpsArea, score: number, comment: string): Promise<AreaStatus> {
  return (await api.post<AreaStatus>('/nps/ratings', { area, score, comment: comment || null }))
    .data;
}
