import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Page } from '@/components/layout/Page';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth } from '@/features/auth/useAuth';
import { inviteResentMessage, inviteSentMessage } from '@/lib/invite';
import { PendingPasswordBadge } from '@/components/PendingPasswordBadge';
import {
  listUsers,
  listRoles,
  getUserRoleIds,
  assignRole,
  removeRole,
  getCreatableRoles,
  createUser,
  deleteUser,
  lookupUnit,
  getUser,
  updateUser,
  resendUserInvite,
  type AssignableRole,
  type RoleOption,
  type UserAccessRow,
} from '../api/accessApi';
import { ACCESS_MANAGER_ROLE, ADMIN_ROLE } from '../roles';

function errorMessage(err: unknown, fallback: string): string {
  const maybe = err as { response?: { data?: { message?: string } } };
  return maybe?.response?.data?.message ?? fallback;
}

/** Resolve o código de unidade em id (vazio → null). Lança se o código não existir. */
async function resolveUnitId(unitCode: string): Promise<string | null> {
  const code = unitCode.trim();
  if (!code) return null;
  return (await lookupUnit(code)).id;
}

const PAGE_SIZE = 20;

const GENDERS = [
  { value: '', label: '—' },
  { value: 'MALE', label: 'Masculino' },
  { value: 'FEMALE', label: 'Feminino' },
  { value: 'OTHER', label: 'Outro' },
  { value: 'NOT_INFORMED', label: 'Não informado' },
];

export function AccessManagementPage() {
  const { user } = useAuth();
  const canManage = user?.authorities.includes('USER_MANAGE') ?? false;
  const canAssign = user?.authorities.includes('ROLE_ASSIGN') ?? false;
  const isAdmin = user?.roles?.includes(ADMIN_ROLE) ?? false;

  const [roles, setRoles] = useState<RoleOption[]>([]);
  const [query, setQuery] = useState('');
  const [rows, setRows] = useState<UserAccessRow[]>([]);
  const [page, setPage] = useState(0);
  const [last, setLast] = useState(true);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<UserAccessRow | null>(null);
  const [editing, setEditing] = useState<UserAccessRow | null>(null);
  const [roleIds, setRoleIds] = useState<Set<number>>(new Set());
  const [pending, setPending] = useState<Set<number>>(new Set());
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    listRoles()
      .then(setRoles)
      .catch(() => toast.error('Erro ao carregar os perfis de acesso.'));
  }, []);

  const load = useCallback(async (q: string, p: number, append: boolean) => {
    setLoading(true);
    try {
      const res = await listUsers(q, p, PAGE_SIZE);
      setRows((prev) => (append ? [...prev, ...res.content] : res.content));
      setPage(res.number);
      setLast(res.last);
    } catch {
      toast.error('Erro ao carregar usuários.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      void load(query, 0, false);
    }, 300);
    return () => clearTimeout(t);
  }, [query, load]);

  const openRoles = async (u: UserAccessRow) => {
    setRoleIds(new Set());
    setSelected(u);
    try {
      setRoleIds(new Set(await getUserRoleIds(u.id)));
    } catch {
      toast.error('Erro ao carregar acessos do usuário.');
      setSelected(null);
    }
  };

  const backFromRoles = () => {
    if (selected) {
      const updated = roles
        .filter((r) => roleIds.has(r.id))
        .map((r) => ({ id: r.id, label: r.label }));
      setRows((prev) =>
        prev.map((row) => (row.id === selected.id ? { ...row, roles: updated } : row))
      );
    }
    setSelected(null);
  };

  const toggle = async (role: RoleOption) => {
    if (!selected) return;
    const has = roleIds.has(role.id);
    setRoleIds((prev) => {
      const next = new Set(prev);
      if (has) next.delete(role.id);
      else next.add(role.id);
      return next;
    });
    setPending((prev) => new Set(prev).add(role.id));
    try {
      if (has) await removeRole(selected.id, role.id);
      else await assignRole(selected.id, role.id);
      toast.success('Acesso atualizado.');
    } catch (err) {
      setRoleIds((prev) => {
        const next = new Set(prev);
        if (has) next.add(role.id);
        else next.delete(role.id);
        return next;
      });
      toast.error(errorMessage(err, 'Falha ao atualizar acesso.'));
    } finally {
      setPending((prev) => {
        const next = new Set(prev);
        next.delete(role.id);
        return next;
      });
    }
  };

  const onDelete = async (id: string) => {
    try {
      await deleteUser(id);
      setRows((prev) => prev.filter((r) => r.id !== id));
      toast.success('Usuário excluído.');
    } catch (err) {
      toast.error(errorMessage(err, 'Falha ao excluir usuário.'));
    } finally {
      setConfirmDelete(null);
    }
  };

  const showList = !selected && !editing && !adding;

  return (
    <Page variant="list">
      <h1 className="flex items-center gap-2 text-2xl font-heading font-semibold">
        <span
          aria-hidden="true"
          className="inline-block h-6 w-1.5 rounded-full"
          style={{ backgroundColor: 'hsl(var(--brand-ink))' }}
        />
        Gestão de usuários
      </h1>

      {showList && (
        <>
          <div className="mb-4 flex gap-2">
            <label htmlFor="user-search" className="sr-only">
              Buscar usuário por nome, e-mail ou ap
            </label>
            <input
              id="user-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar por nome, e-mail ou ap"
              className="min-h-[44px] flex-1 rounded-lg border border-border bg-background px-3 text-sm"
            />
            {canManage && (
              <Button type="button" className="min-h-[44px]" onClick={() => setAdding(true)}>
                Adicionar usuário
              </Button>
            )}
          </div>

          {!loading && rows.length === 0 && (
            <p className="text-muted-foreground">Nenhum usuário encontrado.</p>
          )}

          <ul className="space-y-2">
            {rows.map((u) => (
              <li
                key={u.id}
                className="flex flex-wrap items-center gap-2 rounded-lg border border-border px-3 py-2"
              >
                <span className="flex min-w-0 flex-1 flex-col gap-1 text-sm">
                  <span className="flex flex-wrap items-center gap-x-2">
                    <span className="font-medium">{u.displayName}</span>
                    {u.unitLabel && <span className="text-muted-foreground">{u.unitLabel}</span>}
                    {u.phone && <span className="text-muted-foreground">{u.phone}</span>}
                  </span>
                  {u.roles.length > 0 && (
                    <span className="flex flex-wrap gap-1">
                      {u.roles.map((r) => (
                        <span
                          key={r.id}
                          className="rounded-full bg-accent px-2 py-0.5 text-xs text-accent-foreground"
                        >
                          {r.label}
                        </span>
                      ))}
                    </span>
                  )}
                </span>
                <span className="flex shrink-0 flex-wrap gap-1">
                  {canAssign && (
                    <Button
                      type="button"
                      variant="outline"
                      className="min-h-[44px]"
                      onClick={() => void openRoles(u)}
                    >
                      Acessos
                    </Button>
                  )}
                  {canManage && (
                    <Button
                      type="button"
                      variant="outline"
                      className="min-h-[44px]"
                      onClick={() => setEditing(u)}
                    >
                      Dados
                    </Button>
                  )}
                  {canManage &&
                    (confirmDelete === u.id ? (
                      <>
                        <Button
                          type="button"
                          variant="destructive"
                          className="min-h-[44px]"
                          onClick={() => void onDelete(u.id)}
                        >
                          Confirmar
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          className="min-h-[44px]"
                          onClick={() => setConfirmDelete(null)}
                        >
                          Cancelar
                        </Button>
                      </>
                    ) : (
                      <Button
                        type="button"
                        variant="outline"
                        className="min-h-[44px]"
                        aria-label={`Excluir ${u.displayName}`}
                        onClick={() => setConfirmDelete(u.id)}
                      >
                        Excluir
                      </Button>
                    ))}
                </span>
              </li>
            ))}
          </ul>

          {!last && (
            <Button
              type="button"
              variant="outline"
              className="mt-4 min-h-[44px] w-full"
              disabled={loading}
              onClick={() => void load(query, page + 1, true)}
            >
              Carregar mais
            </Button>
          )}
        </>
      )}

      {adding && (
        <AddUserForm
          isAdmin={isAdmin}
          onDone={() => {
            setAdding(false);
            setQuery('');
            void load('', 0, false);
          }}
          onCancel={() => setAdding(false)}
        />
      )}

      {editing && (
        <EditUserForm
          userId={editing.id}
          onDone={() => {
            setEditing(null);
            void load(query, 0, false);
          }}
          onCancel={() => setEditing(null)}
        />
      )}

      {selected && (
        <RolesPanel
          user={selected}
          roles={roles}
          roleIds={roleIds}
          pending={pending}
          isAdmin={isAdmin}
          onToggle={(r) => void toggle(r)}
          onBack={backFromRoles}
        />
      )}
    </Page>
  );
}

/**
 * Perfis de um usuário: marca/desmarca as roles geríveis (várias ao mesmo tempo) e mostra as fixas
 * (admin, Morador) só como leitura. Espelha as regras do backend: não tirar o último perfil; só o
 * admin mexe em Gestor de Acessos e nos perfis do admin. O backend é quem decide (403/409).
 */
function RolesPanel({
  user,
  roles,
  roleIds,
  pending,
  isAdmin,
  onToggle,
  onBack,
}: {
  user: UserAccessRow;
  roles: RoleOption[];
  roleIds: Set<number>;
  pending: Set<number>;
  isAdmin: boolean;
  onToggle: (role: RoleOption) => void;
  onBack: () => void;
}) {
  const manageable = roles.filter((r) => r.assignable);
  const fixed = roles.filter((r) => !r.assignable && roleIds.has(r.id));
  const targetIsAdmin = roles.some((r) => r.name === ADMIN_ROLE && roleIds.has(r.id));
  const lockedByAdmin = !isAdmin && targetIsAdmin;

  const reasonFor = (role: RoleOption): string | null => {
    if (lockedByAdmin) return null; // aviso único acima da lista
    if (!isAdmin && role.name === ACCESS_MANAGER_ROLE) {
      return 'Só o administrador concede ou remove este perfil.';
    }
    if (roleIds.has(role.id) && roleIds.size === 1) {
      return 'O usuário precisa ter ao menos um perfil.';
    }
    return null;
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">
          Perfis de {user.displayName}
          {user.unitLabel ? ` — ${user.unitLabel}` : ''}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-muted-foreground">
          Marque todos os perfis que o usuário deve ter. Cada alteração é salva na hora.
        </p>
        {lockedByAdmin && (
          <p role="note" className="rounded-lg border border-border px-3 py-2 text-sm">
            Somente o administrador pode alterar os perfis do administrador.
          </p>
        )}
        {fixed.length > 0 && (
          <div className="space-y-1">
            <p className="text-sm font-medium">Perfis fixos</p>
            <div className="flex flex-wrap gap-1">
              {fixed.map((r) => (
                <span
                  key={r.id}
                  className="rounded-full bg-accent px-2 py-0.5 text-xs text-accent-foreground"
                >
                  {r.label}
                </span>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              Não são alterados por aqui (Morador vem do cadastro da unidade).
            </p>
          </div>
        )}
        <fieldset className="space-y-1">
          <legend className="text-sm font-medium">Perfis de acesso</legend>
          {manageable.map((role) => {
            const reason = reasonFor(role);
            const hintId = `role-hint-${role.id}`;
            return (
              <div key={role.id}>
                <label className="flex min-h-[44px] items-center gap-3 text-sm">
                  <input
                    type="checkbox"
                    className="h-5 w-5"
                    checked={roleIds.has(role.id)}
                    onChange={() => onToggle(role)}
                    aria-label={role.label}
                    aria-describedby={reason ? hintId : undefined}
                    disabled={pending.has(role.id) || lockedByAdmin || reason !== null}
                  />
                  <span>{role.label}</span>
                  {role.maxHolders !== null && (
                    <span className="text-xs text-muted-foreground">máx. {role.maxHolders}</span>
                  )}
                </label>
                {reason && (
                  <p id={hintId} className="-mt-1 mb-1 pl-8 text-xs text-muted-foreground">
                    {reason}
                  </p>
                )}
              </div>
            );
          })}
        </fieldset>
        <Button type="button" variant="outline" className="min-h-[44px]" onClick={onBack}>
          Voltar à lista
        </Button>
      </CardContent>
    </Card>
  );
}

function AddUserForm({
  isAdmin,
  onDone,
  onCancel,
}: {
  isAdmin: boolean;
  onDone: () => void;
  onCancel: () => void;
}) {
  const [creatable, setCreatable] = useState<AssignableRole[]>([]);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [unitCode, setUnitCode] = useState('');
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [saving, setSaving] = useState(false);
  const [inviteMessage, setInviteMessage] = useState<string | null>(null);

  useEffect(() => {
    getCreatableRoles()
      .then((rs) => {
        // Gestor de Acessos só o admin concede (o backend também barra).
        setCreatable(isAdmin ? rs : rs.filter((r) => r.name !== ACCESS_MANAGER_ROLE));
        const resident = rs.find((r) => r.name === 'RESIDENT');
        if (resident) setPicked(new Set([resident.id]));
      })
      .catch(() => toast.error('Erro ao carregar os perfis.'));
  }, [isAdmin]);

  const toggle = (id: number) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (picked.size === 0) {
      toast.error('Selecione ao menos um perfil.');
      return;
    }
    setSaving(true);
    try {
      let unitId: string | null;
      try {
        unitId = await resolveUnitId(unitCode);
      } catch {
        toast.error('Unidade não encontrada.');
        setSaving(false);
        return;
      }
      const out = await createUser({
        fullName: fullName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        unitId,
        roleIds: [...picked],
      });
      setInviteMessage(inviteSentMessage('Usuário', out.inviteSentTo));
      toast.success('Usuário cadastrado.');
    } catch (err) {
      toast.error(errorMessage(err, 'Falha ao criar usuário.'));
    } finally {
      setSaving(false);
    }
  };

  if (inviteMessage) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Usuário cadastrado</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <p role="status">{inviteMessage}</p>
          <Button type="button" className="min-h-[44px]" onClick={onDone}>
            Concluir
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Adicionar usuário</CardTitle>
      </CardHeader>
      <CardContent>
        <form className="space-y-3" onSubmit={(e) => void submit(e)}>
          <Field id="nu-name" label="Nome" value={fullName} onChange={setFullName} required />
          <Field
            id="nu-email"
            label="E-mail"
            type="email"
            value={email}
            onChange={setEmail}
            required
          />
          <Field
            id="nu-phone"
            label="Telefone"
            value={phone}
            onChange={setPhone}
            required
            placeholder="+5511999999999"
          />
          <Field
            id="nu-unit"
            label="Unidade (código, opcional)"
            value={unitCode}
            onChange={setUnitCode}
          />
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Perfis</legend>
            {creatable.map((r) => (
              <label key={r.id} className="flex min-h-[44px] items-center gap-3 text-sm">
                <input
                  type="checkbox"
                  className="h-5 w-5"
                  checked={picked.has(r.id)}
                  onChange={() => toggle(r.id)}
                  aria-label={r.label}
                />
                <span>{r.label}</span>
              </label>
            ))}
          </fieldset>
          <div className="flex gap-2">
            <Button type="submit" className="min-h-[44px]" disabled={saving}>
              Criar
            </Button>
            <Button type="button" variant="outline" className="min-h-[44px]" onClick={onCancel}>
              Cancelar
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

function EditUserForm({
  userId,
  onDone,
  onCancel,
}: {
  userId: string;
  onDone: () => void;
  onCancel: () => void;
}) {
  const [fullName, setFullName] = useState('');
  const [greetingName, setGreetingName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [unitCode, setUnitCode] = useState('');
  const [gender, setGender] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [pendingPassword, setPendingPassword] = useState(false);
  const [resending, setResending] = useState(false);

  useEffect(() => {
    getUser(userId)
      .then((d) => {
        setFullName(d.fullName ?? '');
        setGreetingName(d.greetingName ?? '');
        setEmail(d.email ?? '');
        setPhone(d.phone ?? '');
        setUnitCode(d.unitCode ?? '');
        setGender(d.gender ?? '');
        setBirthDate(d.birthDate ?? '');
        setPendingPassword(d.pendingPassword);
        setLoaded(true);
      })
      .catch(() => {
        toast.error('Erro ao carregar o usuário.');
        onCancel();
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      let unitId: string | null;
      try {
        unitId = await resolveUnitId(unitCode);
      } catch {
        toast.error('Unidade não encontrada.');
        setSaving(false);
        return;
      }
      await updateUser(userId, {
        fullName: fullName.trim(),
        greetingName: greetingName.trim() || null,
        phone: phone.trim(),
        unitId,
        email: email.trim(),
        gender: gender || null,
        birthDate: birthDate || null,
      });
      toast.success('Dados atualizados.');
      onDone();
    } catch (err) {
      toast.error(errorMessage(err, 'Falha ao atualizar os dados.'));
    } finally {
      setSaving(false);
    }
  };

  const resendInvite = async () => {
    setResending(true);
    try {
      const out = await resendUserInvite(userId);
      toast.success(inviteResentMessage(out.inviteSentTo));
    } catch (err) {
      toast.error(errorMessage(err, 'Falha ao reenviar o link.'));
    } finally {
      setResending(false);
    }
  };

  // Preserva um gênero vindo do backend que não esteja na lista, p/ não zerá-lo silenciosamente ao salvar.
  const genderOptions =
    gender && !GENDERS.some((g) => g.value === gender)
      ? [...GENDERS, { value: gender, label: gender }]
      : GENDERS;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Editar dados</CardTitle>
      </CardHeader>
      <CardContent>
        {!loaded ? (
          <p className="text-sm text-muted-foreground">Carregando…</p>
        ) : (
          <form className="space-y-3" onSubmit={(e) => void submit(e)}>
            {pendingPassword && (
              <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm">
                <PendingPasswordBadge />
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-[44px]"
                  disabled={resending}
                  onClick={() => void resendInvite()}
                >
                  Reenviar link
                </Button>
              </div>
            )}
            <Field id="eu-name" label="Nome" value={fullName} onChange={setFullName} required />
            <Field
              id="eu-greeting"
              label="Como chamar (opcional)"
              value={greetingName}
              onChange={setGreetingName}
            />
            <Field
              id="eu-email"
              label="E-mail"
              type="email"
              value={email}
              onChange={setEmail}
              required
            />
            <Field
              id="eu-phone"
              label="Telefone"
              value={phone}
              onChange={setPhone}
              required
              placeholder="+5511999999999"
            />
            <Field
              id="eu-unit"
              label="Unidade (código, opcional)"
              value={unitCode}
              onChange={setUnitCode}
            />
            <div className="space-y-1">
              <label htmlFor="eu-gender" className="text-sm font-medium">
                Gênero
              </label>
              <select
                id="eu-gender"
                value={gender}
                onChange={(e) => setGender(e.target.value)}
                className="min-h-[44px] w-full rounded-lg border border-border bg-background px-3 text-sm"
              >
                {genderOptions.map((g) => (
                  <option key={g.value} value={g.value}>
                    {g.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="eu-birth" className="text-sm font-medium">
                Data de nascimento
              </label>
              <input
                id="eu-birth"
                type="date"
                value={birthDate}
                onChange={(e) => setBirthDate(e.target.value)}
                className="min-h-[44px] w-full rounded-lg border border-border bg-background px-3 text-sm"
              />
            </div>
            <div className="flex gap-2">
              <Button type="submit" className="min-h-[44px]" disabled={saving}>
                Salvar
              </Button>
              <Button type="button" variant="outline" className="min-h-[44px]" onClick={onCancel}>
                Cancelar
              </Button>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  );
}

function Field({
  id,
  label,
  value,
  onChange,
  type = 'text',
  required = false,
  placeholder,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  required?: boolean;
  placeholder?: string;
}) {
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <input
        id={id}
        type={type}
        required={required}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="min-h-[44px] w-full rounded-lg border border-border bg-background px-3 text-sm"
      />
    </div>
  );
}
