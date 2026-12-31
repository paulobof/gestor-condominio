import { api } from '@/lib/api';

export type ComplaintStatus =
  | 'OPEN'
  | 'IN_REVIEW'
  | 'READY'
  | 'FORWARDED'
  | 'RESOLVED'
  | 'REJECTED'
  | 'DISAPPROVED';

export const STATUS_LABEL: Record<ComplaintStatus, string> = {
  OPEN: 'Aberta',
  IN_REVIEW: 'Em análise',
  READY: 'Aceita – aguardando envio à síndica',
  FORWARDED: 'Encaminhada',
  RESOLVED: 'Resolvida',
  REJECTED: 'Recusada',
  DISAPPROVED: 'Reprovada',
};

/** Situações que aparecem no mural (mesma regra do backend), na ordem do fluxo. */
export const BOARD_STATUSES = ['READY', 'FORWARDED', 'RESOLVED'] as const;
export type BoardStatus = (typeof BOARD_STATUSES)[number];

/** O autor cancela até antes de encaminhar à síndica. */
export const CANCELLABLE: ComplaintStatus[] = ['OPEN', 'IN_REVIEW', 'READY'];
/** O autor reabre depois de finalizada (resolvida, reprovada pela síndica ou recusada). */
export const REOPENABLE: ComplaintStatus[] = ['RESOLVED', 'DISAPPROVED', 'REJECTED'];

export interface ComplaintPhoto {
  id: string;
  ordering: number;
  contentType: string;
}

export interface Complaint {
  id: string;
  code: number | null;
  typeId: string;
  typeName: string;
  subtypeId: string;
  subtypeName: string;
  locationId: string;
  locationName: string;
  locationDetail: string | null;
  description: string;
  status: ComplaintStatus;
  dueDate: string | null;
  rejectionReason: string | null;
  /** Motivo da reprovação pela síndica. */
  disapprovalReason?: string | null;
  /** Último motivo de reabertura informado pelo autor. */
  reopenReason?: string | null;
  resolutionNote: string | null;
  syndicResponse: string | null;
  syndicResponseAt: string | null;
  createdAt: string;
  forwardedAt: string | null;
  resolvedAt: string | null;
  /** Última cobrança enviada à síndica. */
  lastChargedAt?: string | null;
  /** Avaliação da solução (1-5): só para o autor e para a gestão/síndica. */
  ratingScore?: number | null;
  ratingComment?: string | null;
  editable: boolean;
  /** O leitor é o autor: só ele edita, cancela, reabre e avalia. */
  mine?: boolean;
  photos: ComplaintPhoto[];
  /** Datas das etapas do ciclo atual (depois da última reabertura). */
  progress?: ComplaintProgress;
}

/** Só datas: quem agiu e os motivos não vêm aqui. */
export interface ComplaintProgress {
  reopenedAt: string | null;
  receivedAt: string | null;
  acceptedAt: string | null;
  forwardedAt: string | null;
  closedAt: string | null;
}

export interface Page<T> {
  content: T[];
  totalElements: number;
  totalPages: number;
  number: number;
}

export interface CatalogItem {
  id: string;
  name: string;
  active: boolean;
  sortOrder: number;
}

export interface CatalogType extends CatalogItem {
  /** Reclamações do tipo aparecem no mural (Convivência, por padrão, não). */
  showOnBoard: boolean;
  subtypes: CatalogItem[];
}

export interface Catalog {
  types: CatalogType[];
  locations: CatalogItem[];
}

export interface ComplaintFieldsBody {
  typeId: string;
  subtypeId: string;
  locationId: string;
  locationDetail?: string | null;
  description: string;
}

/** authorName/unitCode só vêm para quem tem COMPLAINT_AUTHOR_VIEW (senão nulos/ausentes). */
export interface AdminComplaintRow {
  complaint: Complaint;
  authorName?: string | null;
  unitCode?: string | null;
}

/** Por onde a gestão levou a reclamação à síndica. */
export type DispatchChannel = 'EMAIL' | 'WHATSAPP' | 'OTHER';

export const CHANNEL_LABEL: Record<DispatchChannel, string> = {
  EMAIL: 'por e-mail',
  WHATSAPP: 'por WhatsApp',
  OTHER: 'por fora do app',
};

export interface ComplaintEvent {
  kind:
    | 'CREATED'
    | 'EDITED'
    | 'STATUS_CHANGED'
    | 'DUE_DATE_SET'
    | 'PHOTO_ADDED'
    | 'PHOTO_REMOVED'
    | 'CANCELLED'
    | 'RESPONSE_SET'
    | 'REOPENED'
    | 'RATED'
    | 'CHARGED';
  actorName: string | null;
  /** Ação do próprio autor; o nome só vem para quem pode ver o autor. */
  byAuthor?: boolean;
  /** Ação da síndica registrada pela gestão em nome dela. */
  onBehalfOfSyndic?: boolean;
  /** Só em encaminhada e cobrança (nulo nas antigas). */
  channel?: DispatchChannel | null;
  fromValue: string | null;
  toValue: string | null;
  createdAt: string;
}

export interface AdminComplaintDetail extends AdminComplaintRow {
  events: ComplaintEvent[];
}

/** E-mail pronto: quem envia é a gestão, da conta dela. */
export interface EmailDraft {
  subject: string;
  body: string;
}

export interface BatchPreview {
  /** Texto do lote: é ele que o backend confere ao confirmar. */
  text: string;
  count: number;
  email: EmailDraft;
}

export interface ComplaintBatch {
  id: string;
  sentAt: string;
  sentByName: string | null;
  complaintCount: number;
  renderedText: string;
  channel?: DispatchChannel | null;
}

export interface CatalogItemBody {
  name: string;
  sortOrder: number;
  active: boolean;
}

// ---- morador ----

export async function getCatalog() {
  return (await api.get('/complaints/catalog')).data as Catalog;
}

export async function createComplaint(body: ComplaintFieldsBody) {
  return (await api.post('/complaints', body)).data as Complaint;
}

export async function updateComplaint(id: string, body: ComplaintFieldsBody) {
  return (await api.put(`/complaints/${id}`, body)).data as Complaint;
}

export async function cancelComplaint(id: string) {
  await api.delete(`/complaints/${id}`);
}

export async function getComplaint(id: string) {
  return (await api.get(`/complaints/${id}`)).data as Complaint;
}

export async function listMine() {
  return (await api.get('/complaints/mine')).data as Complaint[];
}

/** Reclamações de todos os moradores da minha unidade. */
export async function listUnit() {
  return (await api.get('/complaints/unit')).data as Complaint[];
}

export async function reopenComplaint(id: string, reason: string) {
  return (await api.post(`/complaints/${id}/reopen`, { reason })).data as Complaint;
}

export async function rateComplaint(id: string, score: number, comment: string) {
  return (await api.put(`/complaints/${id}/rating`, { score, comment: comment || null }))
    .data as Complaint;
}

export async function listBoard(params: {
  typeId?: string;
  locationId?: string;
  status?: BoardStatus;
  page?: number;
  size?: number;
}) {
  const r = await api.get('/complaints/board', {
    params: {
      typeId: params.typeId,
      locationId: params.locationId,
      status: params.status,
      page: params.page ?? 0,
      size: params.size ?? 20,
    },
  });
  return r.data as Page<Complaint>;
}

export async function uploadComplaintPhoto(id: string, file: File) {
  const form = new FormData();
  form.append('file', file);
  const r = await api.post(`/complaints/${id}/photos`, form, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return r.data as ComplaintPhoto;
}

export async function deleteComplaintPhoto(id: string, photoId: string) {
  await api.delete(`/complaints/${id}/photos/${photoId}`);
}

/** Bytes da foto, servidos pela própria API (exibir com `RemotePhoto`). */
export const complaintPhotoPath = (id: string, photoId: string) =>
  `/complaints/${id}/photos/${photoId}/file`;

export const syndicComplaintPhotoPath = (id: string, photoId: string) =>
  `/syndic/complaints/${id}/photos/${photoId}/file`;

// ---- admin ----

export async function adminQueue(statuses: ComplaintStatus[], page = 0, size = 20) {
  const r = await api.get('/admin/complaints', {
    params: { status: statuses, page, size },
    // status=OPEN&status=READY (sem colchetes) — formato que o Spring entende
    paramsSerializer: { indexes: null },
  });
  return r.data as Page<AdminComplaintRow>;
}

export async function adminDetail(id: string) {
  return (await api.get(`/admin/complaints/${id}`)).data as AdminComplaintDetail;
}

export async function adminAction(id: string, action: 'start-review' | 'ready' | 'reopen-review') {
  return (await api.post(`/admin/complaints/${id}/${action}`)).data as AdminComplaintDetail;
}

export async function adminReject(id: string, reason: string) {
  return (await api.post(`/admin/complaints/${id}/reject`, { reason }))
    .data as AdminComplaintDetail;
}

/** Reprovação pela síndica, registrada pela gestão em nome dela. */
export async function adminDisapprove(id: string, reason: string) {
  return (await api.post(`/admin/complaints/${id}/disapprove`, { reason }))
    .data as AdminComplaintDetail;
}

export async function adminEdit(id: string, body: ComplaintFieldsBody) {
  return (await api.put(`/admin/complaints/${id}`, body)).data as AdminComplaintDetail;
}

export async function adminSetDueDate(id: string, dueDate: string) {
  return (await api.put(`/admin/complaints/${id}/due-date`, { dueDate }))
    .data as AdminComplaintDetail;
}

export async function adminResolve(id: string, note: string) {
  return (await api.post(`/admin/complaints/${id}/resolve`, { note: note || null }))
    .data as AdminComplaintDetail;
}

export async function previewBatch(ids: string[]) {
  return (await api.post('/admin/complaints/batches/preview', { ids })).data as BatchPreview;
}

/** Entregue por fora do app. `expectedText`: o texto exibido/copiado; o backend recusa (409 BATCH_STALE) se mudou. */
export async function createBatch(ids: string[], expectedText: string) {
  return (await api.post('/admin/complaints/batches', { ids, expectedText }))
    .data as ComplaintBatch;
}

export async function listBatches() {
  return (await api.get('/admin/complaints/batches')).data as ComplaintBatch[];
}

// ---- catálogo (admin) ----

export async function adminCatalog() {
  return (await api.get('/admin/complaint-catalog')).data as Catalog;
}

export async function createType(body: CatalogItemBody) {
  return (await api.post('/admin/complaint-catalog/types', body)).data as CatalogType;
}

export async function updateType(id: string, body: CatalogItemBody) {
  return (await api.put(`/admin/complaint-catalog/types/${id}`, body)).data as CatalogType;
}

export async function setTypeShowOnBoard(id: string, showOnBoard: boolean) {
  return (await api.put(`/admin/complaint-catalog/types/${id}/show-on-board`, { showOnBoard }))
    .data as CatalogType;
}

export async function createSubtype(typeId: string, body: CatalogItemBody) {
  return (await api.post(`/admin/complaint-catalog/types/${typeId}/subtypes`, body))
    .data as CatalogItem;
}

export async function updateSubtype(id: string, body: CatalogItemBody) {
  return (await api.put(`/admin/complaint-catalog/subtypes/${id}`, body)).data as CatalogItem;
}

export async function createLocation(body: CatalogItemBody) {
  return (await api.post('/admin/complaint-catalog/locations', body)).data as CatalogItem;
}

export async function updateLocation(id: string, body: CatalogItemBody) {
  return (await api.put(`/admin/complaint-catalog/locations/${id}`, body)).data as CatalogItem;
}

/** Mensagem de erro do backend (ApiError.message) ou um fallback. */
export function backendMessage(e: unknown, fallback: string): string {
  return (e as { response?: { data?: { message?: string } } })?.response?.data?.message ?? fallback;
}

export async function adminSetSyndicResponse(id: string, text: string) {
  return (await api.put(`/admin/complaints/${id}/response`, { text })).data as AdminComplaintDetail;
}

export type CatalogKind = 'types' | 'subtypes' | 'locations';

/** Troca o item com o vizinho (o backend renumera os irmãos numa transação). */
export async function moveCatalogItem(kind: CatalogKind, id: string, direction: 'UP' | 'DOWN') {
  await api.post(`/admin/complaint-catalog/${kind}/${id}/move`, { direction });
}

// ---- gestão → síndica (e-mail, enviado pela própria gestão) ----

/** `to`: síndica ou administração (nulo = não cadastrado); `cc`: conselho. */
export interface SyndicEmail {
  to: string | null;
  cc: string[];
}

export async function getSyndicEmail() {
  return (await api.get('/admin/complaints/syndic/email')).data as SyndicEmail;
}

export async function setSyndicEmail(to: string, cc: string[]) {
  return (await api.put('/admin/complaints/syndic/email', { to, cc })).data as SyndicEmail;
}

/** A gestão já enviou o e-mail: marca como encaminhadas (409 BATCH_STALE se o texto mudou). */
export async function confirmBatchByEmail(ids: string[], expectedText: string) {
  return (await api.post('/admin/complaints/syndic/email/confirm-batch', { ids, expectedText }))
    .data as ComplaintBatch;
}

/** E-mail de cobrança pronto. Não registra nada. */
export async function previewChargeEmail(ids: string[]) {
  return (await api.post('/admin/complaints/syndic/email/charge-preview', { ids }))
    .data as EmailDraft;
}

/** A gestão já enviou a cobrança: grava a data (409 CHARGE_STALE se algo mudou). */
export async function confirmChargeByEmail(ids: string[], expectedText: string) {
  return (await api.post('/admin/complaints/syndic/email/confirm-charge', { ids, expectedText }))
    .data as { count: number; chargedAt: string };
}

// ---- gestão → síndica (WhatsApp, só com número configurado ou síndica no app) ----

export interface SyndicContact {
  /** USER: síndica no app; SETTING: número configurado; NONE: sem destino. */
  source: 'USER' | 'SETTING' | 'NONE';
  available: boolean;
  maskedPhone: string | null;
  configuredPhone: string | null;
}

export async function getSyndicContact() {
  return (await api.get('/admin/complaints/syndic/contact')).data as SyndicContact;
}

export async function setSyndicPhone(phone: string) {
  return (await api.put('/admin/complaints/syndic/contact', { phone })).data as SyndicContact;
}

/** Confirma o lote e envia o texto por WhatsApp (409 BATCH_STALE se o texto mudou). */
export async function sendBatchToSyndic(ids: string[], expectedText: string) {
  return (await api.post('/admin/complaints/syndic/send-batch', { ids, expectedText }))
    .data as ComplaintBatch;
}

export async function chargeSyndic(ids: string[]) {
  return (await api.post('/admin/complaints/syndic/charge', { ids })).data as {
    count: number;
    chargedAt: string;
  };
}

/** Encaminhada sem resposta da síndica ou com prazo vencido (mesma regra do backend). */
export function isChargeable(c: Complaint, todayIso: string): boolean {
  if (c.status !== 'FORWARDED') return false;
  const noResponse = !c.syndicResponse || !c.syndicResponse.trim();
  const overdue = !!c.dueDate && c.dueDate < todayIso;
  return noResponse || overdue;
}

// ---- síndica no app ----

export async function syndicList(page = 0, size = 20) {
  return (await api.get('/syndic/complaints', { params: { page, size } })).data as Page<Complaint>;
}

export async function syndicDetail(id: string) {
  return (await api.get(`/syndic/complaints/${id}`)).data as Complaint;
}

export async function syndicSetDueDate(id: string, dueDate: string) {
  return (await api.put(`/syndic/complaints/${id}/due-date`, { dueDate })).data as Complaint;
}

export async function syndicDisapprove(id: string, reason: string) {
  return (await api.post(`/syndic/complaints/${id}/disapprove`, { reason })).data as Complaint;
}

export async function syndicRespond(id: string, text: string) {
  return (await api.put(`/syndic/complaints/${id}/response`, { text })).data as Complaint;
}

export async function syndicResolve(id: string, note: string) {
  return (await api.post(`/syndic/complaints/${id}/resolve`, { note: note || null }))
    .data as Complaint;
}
