import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Page, PageHeader } from '@/components/layout/Page';
import { DataList, type Column } from '@/components/list/DataList';
import { ListCard } from '@/components/list/ListCard';
import { SearchField } from '@/components/list/DataTable';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ConfirmDeleteButton } from '@/components/list/ConfirmDeleteButton';
import { Input } from '@/components/ui/input';
import { useIsTableScreen } from '@/lib/useIsDesktop';
import { useRecords } from '@/lib/useRecords';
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
  const desktop = useIsTableScreen();
  const [query, setQuery] = useState('');
  // A busca é no servidor (inclui o e-mail, que não vem na lista): espera a pessoa parar de digitar.
  const [term, setTerm] = useState('');
  const fetchPage = useCallback(
    (page: number, size = PAGE_SIZE) => listUsers(term, page, size),
    [term]
  );
  const list = useRecords<UserAccessRow>(fetchPage, desktop, true);
  const { rows, setRows, refresh } = list;
  const [selected, setSelected] = useState<UserAccessRow | null>(null);
  // Edição no endereço: o nome na tabela é um link de verdade e o "voltar" do navegador fecha.
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const editingId = canManage ? params.get('usuario') : null;
  const editTo = (id: string) => `?usuario=${id}`;
  const closeEdit = () => setParams({}, { replace: true });
  const [roleIds, setRoleIds] = useState<Set<number>>(new Set());
  const [pending, setPending] = useState<Set<number>>(new Set());
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    listRoles()
      .then(setRoles)
      .catch(() => toast.error('Erro ao carregar os perfis de acesso.'));
  }, []);

  useEffect(() => {
    if (query === term) return;
    const t = setTimeout(() => setTerm(query), 300);
    return () => clearTimeout(t);
  }, [query, term]);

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
      refresh();
      toast.success('Usuário excluído.');
    } catch (err) {
      toast.error(errorMessage(err, 'Falha ao excluir usuário.'));
    }
  };

  const showList = !selected && !editingId && !adding;

  const roleBadges = (u: UserAccessRow) =>
    u.roles.length > 0 && (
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
    );
  const actions = (u: UserAccessRow) => (
    <>
      {canAssign && (
        <Button type="button" variant="outline" onClick={() => void openRoles(u)}>
          Acessos
        </Button>
      )}
      {canManage && (
        <Button type="button" variant="outline" onClick={() => navigate(editTo(u.id))}>
          Dados
        </Button>
      )}
      {canManage && <ConfirmDeleteButton name={u.displayName} onConfirm={() => onDelete(u.id)} />}
    </>
  );
  const none = <span className="text-muted-foreground">—</span>;
  const columns: Column<UserAccessRow>[] = [
    {
      header: 'Nome',
      sort: (u) => u.displayName,
      cell: (u) =>
        canManage ? (
          <Link
            to={editTo(u.id)}
            className="inline-flex min-h-7 items-center pointer-coarse:min-h-11 rounded font-medium text-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {u.displayName}
          </Link>
        ) : (
          <span className="font-medium">{u.displayName}</span>
        ),
    },
    {
      header: 'Unidade',
      className: 'w-28',
      sort: (u) => u.unitLabel,
      cell: (u) => u.unitLabel || none,
    },
    { header: 'Telefone', className: 'w-40 tabular-nums', cell: (u) => u.phone || none },
    {
      header: 'Perfis',
      sort: (u) => u.roles.map((r) => r.label).join(', '),
      cell: (u) => roleBadges(u) || none,
    },
    ...(canAssign || canManage
      ? [{ header: 'Ações', className: 'w-64', actions: true, cell: actions }]
      : []),
  ];

  return (
    <Page variant={showList ? 'table' : 'form'}>
      <PageHeader
        title="Gestão de usuários"
        accent="ink"
        actions={
          showList &&
          canManage && (
            <Button type="button" onClick={() => setAdding(true)}>
              Adicionar usuário
            </Button>
          )
        }
      />

      {showList && (
        <>
          {!desktop && (
            <div className="max-w-xl">
              <label htmlFor="user-search" className="sr-only">
                Buscar usuário por nome, e-mail ou ap
              </label>
              <Input
                id="user-search"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar por nome, e-mail ou ap"
              />
            </div>
          )}

          <DataList
            rows={rows}
            getKey={(u) => u.id}
            caption="Usuários"
            noun={['usuário', 'usuários']}
            total={list.total}
            loading={list.loading}
            error={list.error && 'Não foi possível carregar os usuários.'}
            onRetry={refresh}
            empty="Nenhum usuário encontrado."
            columns={columns}
            toolbar={
              <SearchField
                value={query}
                onChange={setQuery}
                placeholder="Buscar nome, e-mail ou ap"
              />
            }
            filters={[{ label: 'Perfil', value: (u) => u.roles.map((r) => r.label) }]}
            onOpen={canManage ? (u) => navigate(editTo(u.id)) : undefined}
            card={(u) => (
              <ListCard title={u.displayName} actions={(canAssign || canManage) && actions(u)}>
                {(u.unitLabel || u.phone) && (
                  <p className="flex flex-wrap gap-x-3 text-muted-foreground">
                    {u.unitLabel && <span>{u.unitLabel}</span>}
                    {u.phone && <span className="tabular-nums">{u.phone}</span>}
                  </p>
                )}
                {roleBadges(u)}
              </ListCard>
            )}
          />

          {!list.loading && list.hasMore && (
            <Button
              type="button"
              variant="outline"
              className="w-full sm:w-auto"
              disabled={list.loadingMore}
              onClick={list.loadMore}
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
            setTerm('');
            refresh();
          }}
          onCancel={() => setAdding(false)}
        />
      )}

      {editingId && !adding && !selected && (
        <EditUserForm
          key={editingId}
          userId={editingId}
          onDone={() => {
            closeEdit();
            refresh();
          }}
          onCancel={closeEdit}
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
                className="min-h-[44px] w-full rounded-lg border border-input bg-background px-3 text-sm"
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
                className="min-h-[44px] w-full rounded-lg border border-input bg-background px-3 text-sm"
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
        className="min-h-[44px] w-full rounded-lg border border-input bg-background px-3 text-sm"
      />
    </div>
  );
}
