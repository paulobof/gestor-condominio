import { isAxiosError } from 'axios';
import { api } from '@/lib/api';

export type PollStatus = 'DRAFT' | 'OPEN' | 'CLOSED';

export const STATUS_LABEL: Record<PollStatus, string> = {
  DRAFT: 'Rascunho',
  OPEN: 'Aberta',
  CLOSED: 'Encerrada',
};

export interface PollOption {
  id: string;
  label: string;
  /** Só vêm na enquete encerrada. */
  votes?: number;
  percent?: number;
}

export interface Participation {
  canVote: boolean;
  unitVoted: boolean;
  votedByMe: boolean;
}

export interface PollSummary {
  id: string;
  title: string;
  description: string | null;
  status: PollStatus;
  closesAt: string;
  closedAt: string | null;
  participation: Participation;
}

export interface Poll {
  id: string;
  title: string;
  description?: string;
  status: PollStatus;
  closesAt: string;
  closedAt?: string;
  options: PollOption[];
  /** Só na encerrada. */
  participatingUnits?: number;
  participation: Participation;
  /** Só quando o voto da unidade foi feito por quem está logado. */
  myOptionId?: string;
}

export interface PollAdminRow {
  id: string;
  title: string;
  status: PollStatus;
  createdAt: string;
  closesAt: string;
  closedAt: string | null;
  participatingUnits: number;
}

export interface PollAdmin extends PollAdminRow {
  description: string | null;
  openedAt: string | null;
  options: PollOption[];
}

export interface PollBody {
  title: string;
  description: string | null;
  options: string[];
  closesAt: string;
}

interface PageOf<T> {
  content: T[];
  totalElements: number;
  totalPages: number;
  number: number;
}

export async function listPolls(page = 0, size = 20) {
  return (await api.get<PageOf<PollSummary>>('/polls', { params: { page, size } })).data;
}

export async function getPoll(id: string) {
  return (await api.get<Poll>(`/polls/${id}`)).data;
}

/** `replace`: a pessoa sabe que a unidade já votou e quer trocar. */
export async function votePoll(id: string, optionId: string, replace: boolean) {
  return (await api.put<Poll>(`/polls/${id}/vote`, { optionId, replace })).data;
}

export async function listAdminPolls(page = 0, size = 20) {
  return (await api.get<PageOf<PollAdminRow>>('/admin/polls', { params: { page, size } })).data;
}

export async function getAdminPoll(id: string) {
  return (await api.get<PollAdmin>(`/admin/polls/${id}`)).data;
}

export async function createPoll(body: PollBody) {
  return (await api.post<PollAdmin>('/admin/polls', body)).data;
}

export async function updatePoll(id: string, body: PollBody) {
  return (await api.put<PollAdmin>(`/admin/polls/${id}`, body)).data;
}

export async function openPoll(id: string) {
  return (await api.post<PollAdmin>(`/admin/polls/${id}/open`)).data;
}

export async function extendPoll(id: string, closesAt: string) {
  return (await api.put<PollAdmin>(`/admin/polls/${id}/deadline`, { closesAt })).data;
}

export async function closePoll(id: string) {
  return (await api.post<PollAdmin>(`/admin/polls/${id}/close`)).data;
}

export async function deletePoll(id: string) {
  await api.delete(`/admin/polls/${id}`);
}

/** Mensagem do servidor para erros de regra (4xx); senão, a padrão da tela. */
export function pollError(err: unknown, fallback: string): string {
  if (!isAxiosError<{ message?: string }>(err) || !err.response) return fallback;
  return (err.response.status < 500 && err.response.data?.message) || fallback;
}
