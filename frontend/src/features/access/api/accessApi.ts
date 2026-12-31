import { api } from '@/lib/api';

export interface RoleBadge {
  id: number;
  label: string;
}

export interface UserAccessRow {
  id: string;
  displayName: string;
  unitLabel: string | null;
  phone: string | null;
  roles: RoleBadge[];
}

export interface PageResult<T> {
  content: T[];
  number: number;
  totalPages: number;
  totalElements?: number;
  last: boolean;
}

export interface AssignableRole {
  id: number;
  name: string;
  label: string;
}

export async function listUsers(q: string, page = 0, size = 20) {
  const r = await api.get('/access/users', { params: { q, page, size } });
  return r.data as PageResult<UserAccessRow>;
}

/**
 * Role da tela de perfis. {@code assignable=false} (Administrador, Morador) só aparece como
 * leitura; {@code maxHolders} nulo = sem limite de titulares.
 */
export interface RoleOption extends AssignableRole {
  maxHolders: number | null;
  assignable: boolean;
}

/** Todas as roles (geríveis e fixas). */
export async function listRoles() {
  const r = await api.get('/access/roles');
  return r.data as RoleOption[];
}

export async function getUserRoleIds(userId: string) {
  const r = await api.get(`/access/users/${userId}/roles`);
  return r.data as number[];
}

export async function assignRole(userId: string, roleId: number) {
  await api.post(`/access/users/${userId}/roles/${roleId}`);
}

export async function removeRole(userId: string, roleId: number) {
  await api.delete(`/access/users/${userId}/roles/${roleId}`);
}

export interface CreateUserPayload {
  fullName: string;
  email: string;
  phone: string;
  unitId: string | null;
  roleIds: number[];
}

/**
 * Espelha CreatedUserResponse. Sem senha: o usuário recebe pelo WhatsApp o link para criar a sua.
 * {@code inviteSentTo} é o telefone mascarado (ex.: "•••• 7777").
 */
export interface CreatedUser {
  id: string;
  fullName: string;
  inviteSentTo: string;
}

export async function getCreatableRoles() {
  const r = await api.get('/access/creatable-roles');
  return r.data as AssignableRole[];
}

export async function createUser(payload: CreateUserPayload) {
  const r = await api.post('/access/users', payload);
  return r.data as CreatedUser;
}

/** Reenvia pelo WhatsApp o link para o usuário criar a senha. */
export async function resendUserInvite(id: string) {
  const r = await api.post(`/access/users/${id}/invite`);
  return r.data as { inviteSentTo: string };
}

export async function deleteUser(id: string) {
  await api.delete(`/access/users/${id}`);
}

export async function lookupUnit(code: string) {
  const r = await api.get('/units/lookup', { params: { code } });
  return r.data as { id: string; code: string };
}

export interface UserDetail {
  id: string;
  fullName: string;
  greetingName: string | null;
  phone: string | null;
  unitCode: string | null;
  email: string | null;
  gender: string | null;
  birthDate: string | null;
  /** Ainda não criou a senha pelo convite do WhatsApp. */
  pendingPassword: boolean;
}

export interface UpdateUserPayload {
  fullName: string;
  greetingName: string | null;
  phone: string;
  unitId: string | null;
  email: string;
  gender: string | null;
  birthDate: string | null;
}

export async function getUser(id: string) {
  const r = await api.get(`/access/users/${id}`);
  return r.data as UserDetail;
}

export async function updateUser(id: string, payload: UpdateUserPayload) {
  await api.put(`/access/users/${id}`, payload);
}
