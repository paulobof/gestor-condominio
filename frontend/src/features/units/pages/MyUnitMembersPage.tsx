import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Page, PageHeader } from '@/components/layout/Page';
import { DataList, type Column } from '@/components/list/DataList';
import { ListCard } from '@/components/list/ListCard';
import { ConfirmDeleteButton } from '@/components/list/ConfirmDeleteButton';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PhoneInput } from '@/components/ui/phone-input';
import { useAuth } from '@/features/auth/useAuth';
import { inviteResentMessage, inviteSentMessage } from '@/lib/invite';
import { PendingPasswordBadge } from '@/components/PendingPasswordBadge';
import {
  listMembers,
  listMyUnits,
  getMemberDetail,
  createMember,
  updateMember,
  deleteMember,
  resendMemberInvite,
  listJoinRequests,
  approveJoinRequest,
  rejectJoinRequest,
  type UnitMember,
  type MyUnit,
  type UnitJoinRequest,
} from '../api/unitMembersApi';

function errorMessage(err: unknown, fallback: string): string {
  const maybe = err as { response?: { data?: { message?: string } } };
  return maybe?.response?.data?.message ?? fallback;
}

const GENDERS = [
  { value: '', label: '—' },
  { value: 'MALE', label: 'Masculino' },
  { value: 'FEMALE', label: 'Feminino' },
  { value: 'OTHER', label: 'Outro' },
  { value: 'NOT_INFORMED', label: 'Não informado' },
];

export function MyUnitMembersPage() {
  const { user } = useAuth();
  const canManage = user?.authorities.includes('RESIDENT_MANAGE') ?? false;

  const [rows, setRows] = useState<UnitMember[]>([]);
  const [units, setUnits] = useState<MyUnit[]>([]);
  const [loading, setLoading] = useState(true);
  // Edição no endereço: o nome na tabela é um link de verdade e o "voltar" do navegador fecha.
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const editing = canManage ? rows.find((r) => r.id === params.get('morador')) : undefined;
  const editTo = (id: string) => `?morador=${id}`;
  const closeEdit = () => setParams({}, { replace: true });
  const [adding, setAdding] = useState(false);
  const [failed, setFailed] = useState(false);
  const [requests, setRequests] = useState<UnitJoinRequest[]>([]);
  const [decidingId, setDecidingId] = useState<string | null>(null);
  const [resendingId, setResendingId] = useState<string | null>(null);

  const multiUnit = units.length > 1;

  const load = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    try {
      setRows(await listMembers());
    } catch {
      setFailed(true);
      toast.error('Erro ao carregar os moradores.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadRequests = useCallback(async () => {
    if (!canManage) return;
    try {
      setRequests(await listJoinRequests());
    } catch {
      /* sem permissao ou sem unidade: secao some */
    }
  }, [canManage]);

  useEffect(() => {
    void load();
    void loadRequests();
  }, [load, loadRequests]);

  useEffect(() => {
    listMyUnits()
      .then(setUnits)
      .catch(() => {
        /* sem unidades extras: segue single-unit */
      });
  }, []);

  const onDelete = async (id: string) => {
    try {
      await deleteMember(id);
      setRows((prev) => prev.filter((r) => r.id !== id));
      toast.success('Morador removido.');
    } catch (err) {
      toast.error(errorMessage(err, 'Falha ao remover morador.'));
    }
  };

  const onResendInvite = async (m: UnitMember) => {
    setResendingId(m.id);
    try {
      const out = await resendMemberInvite(m.id);
      toast.success(inviteResentMessage(out.inviteSentTo));
    } catch (err) {
      toast.error(errorMessage(err, 'Falha ao reenviar o link.'));
    } finally {
      setResendingId(null);
    }
  };

  const decide = async (req: UnitJoinRequest, approve: boolean) => {
    setDecidingId(req.id);
    try {
      if (approve) {
        await approveJoinRequest(req.id);
        toast.success(`${req.fullName} agora tem acesso.`);
      } else {
        await rejectJoinRequest(req.id);
        toast.success('Pedido recusado.');
      }
      setRequests((prev) => prev.filter((r) => r.id !== req.id));
      if (approve) void load();
    } catch (err) {
      toast.error(errorMessage(err, 'Falha ao responder o pedido.'));
    } finally {
      setDecidingId(null);
    }
  };

  const showList = !editing && !adding;

  const unitTag = (code?: string | null) =>
    multiUnit &&
    code && (
      <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-xs font-normal text-muted-foreground">
        {code}
      </span>
    );
  const actions = (m: UnitMember) => (
    <>
      {m.pendingPassword && (
        <Button
          type="button"
          variant="outline"
          disabled={resendingId === m.id}
          aria-label={`Reenviar link para ${m.fullName}`}
          onClick={() => void onResendInvite(m)}
        >
          Reenviar link
        </Button>
      )}
      <Button type="button" variant="outline" onClick={() => navigate(editTo(m.id))}>
        Dados
      </Button>
      <ConfirmDeleteButton name={m.fullName} onConfirm={() => onDelete(m.id)} />
    </>
  );
  const columns: Column<UnitMember>[] = [
    {
      header: 'Nome',
      sort: (m) => m.fullName,
      cell: (m) => (
        <>
          {canManage ? (
            <Link
              to={editTo(m.id)}
              className="inline-flex min-h-7 items-center pointer-coarse:min-h-11 rounded font-medium text-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {m.fullName}
            </Link>
          ) : (
            <span className="font-medium">{m.fullName}</span>
          )}
          {m.pendingPassword && <PendingPasswordBadge />}
        </>
      ),
    },
    ...(multiUnit
      ? [
          {
            header: 'Unidade',
            className: 'w-28',
            sort: (m: UnitMember) => m.unitCode,
            cell: (m: UnitMember) => m.unitCode ?? '—',
          },
        ]
      : []),
    { header: 'E-mail', sort: (m) => m.email, cell: (m) => m.email },
    { header: 'Telefone', className: 'w-40 tabular-nums', cell: (m) => m.phone },
    ...(canManage
      ? [{ header: 'Ações', className: 'w-[17rem]', actions: true, cell: actions }]
      : []),
  ];
  const requestActions = (r: UnitJoinRequest) => (
    <>
      <Button
        type="button"
        disabled={decidingId === r.id}
        aria-label={`Aprovar ${r.fullName}`}
        onClick={() => void decide(r, true)}
      >
        Aprovar
      </Button>
      <Button
        type="button"
        variant="outline"
        disabled={decidingId === r.id}
        aria-label={`Recusar ${r.fullName}`}
        onClick={() => void decide(r, false)}
      >
        Recusar
      </Button>
    </>
  );
  const requestColumns: Column<UnitJoinRequest>[] = [
    { header: 'Nome', cell: (r) => <span className="font-medium">{r.fullName}</span> },
    ...(multiUnit
      ? [
          {
            header: 'Unidade',
            className: 'w-28',
            cell: (r: UnitJoinRequest) => r.unitCode ?? '—',
          },
        ]
      : []),
    { header: 'E-mail', cell: (r) => r.email ?? '—' },
    { header: 'Telefone', className: 'w-40 tabular-nums', cell: (r) => r.phone ?? '—' },
    { header: 'Ações', className: 'w-[17rem]', actions: true, cell: requestActions },
  ];

  return (
    <Page variant={showList ? 'table' : 'form'}>
      <PageHeader
        title="Moradores da minha unidade"
        accent="ink"
        actions={
          showList &&
          canManage && (
            <Button type="button" onClick={() => setAdding(true)}>
              Adicionar morador
            </Button>
          )
        }
      />

      {showList && canManage && requests.length > 0 && (
        <section aria-labelledby="pedidos-titulo">
          <h2 id="pedidos-titulo" className="mb-2 text-lg font-heading font-semibold">
            Pedidos de acesso ({requests.length})
          </h2>
          <p className="mb-3 text-sm text-muted-foreground">
            Estas pessoas se cadastraram informando a sua unidade. Só entram se você aprovar.
          </p>
          <DataList
            rows={requests}
            getKey={(r) => r.id}
            caption="Pedidos de acesso"
            columns={requestColumns}
            cardsClassName="md:grid-cols-1"
            card={(r) => (
              <ListCard
                title={
                  <>
                    {r.fullName}
                    {unitTag(r.unitCode)}
                  </>
                }
                actions={requestActions(r)}
              >
                <p className="flex flex-wrap gap-x-3 text-muted-foreground">
                  {r.email && <span className="break-all">{r.email}</span>}
                  {r.phone && <span className="tabular-nums">{r.phone}</span>}
                </p>
              </ListCard>
            )}
          />
        </section>
      )}

      {showList && (
        <>
          <DataList
            rows={rows}
            getKey={(m) => m.id}
            caption="Moradores da unidade"
            noun={['morador', 'moradores']}
            loading={loading}
            error={failed && 'Não foi possível carregar os moradores.'}
            onRetry={() => void load()}
            empty="Nenhum morador cadastrado nesta unidade."
            columns={columns}
            search={(m) => `${m.fullName} ${m.email} ${m.phone} ${m.unitCode ?? ''}`}
            searchPlaceholder="Buscar por nome ou contato"
            filters={[
              { label: 'Unidade', value: (m) => m.unitCode },
              { label: 'Acesso', value: (m) => (m.pendingPassword ? 'Senha pendente' : 'Ativo') },
            ]}
            onOpen={canManage ? (m) => navigate(editTo(m.id)) : undefined}
            card={(m) => (
              <ListCard
                title={
                  <>
                    {m.fullName}
                    {unitTag(m.unitCode)}
                    {m.pendingPassword && <PendingPasswordBadge />}
                  </>
                }
                actions={canManage && actions(m)}
              >
                <p className="flex flex-wrap gap-x-3 text-muted-foreground">
                  <span className="break-all">{m.email}</span>
                  <span className="tabular-nums">{m.phone}</span>
                </p>
              </ListCard>
            )}
          />
        </>
      )}

      {adding && (
        <AddMemberForm
          units={units}
          onDone={() => {
            setAdding(false);
            void load();
          }}
          onCancel={() => setAdding(false)}
        />
      )}

      {editing && (
        <EditMemberForm
          key={editing.id}
          member={editing}
          onDone={() => {
            closeEdit();
            void load();
          }}
          onCancel={closeEdit}
        />
      )}
    </Page>
  );
}

function AddMemberForm({
  units,
  onDone,
  onCancel,
}: {
  units: MyUnit[];
  onDone: () => void;
  onCancel: () => void;
}) {
  const multiUnit = units.length > 1;
  const [fullName, setFullName] = useState('');
  const [greetingName, setGreetingName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [gender, setGender] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [unitId, setUnitId] = useState('');
  const [whatsappOptIn, setWhatsappOptIn] = useState(false);
  const [saving, setSaving] = useState(false);
  const [inviteMessage, setInviteMessage] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const out = await createMember({
        fullName: fullName.trim(),
        greetingName: greetingName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        gender: gender || null,
        birthDate: birthDate || null,
        whatsappOptIn,
        unitId: multiUnit ? unitId || null : null,
      });
      setInviteMessage(inviteSentMessage('Morador', out.inviteSentTo));
      toast.success('Morador cadastrado.');
    } catch (err) {
      toast.error(errorMessage(err, 'Falha ao cadastrar morador.'));
    } finally {
      setSaving(false);
    }
  };

  if (inviteMessage) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Morador cadastrado</CardTitle>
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
        <CardTitle className="text-base">Adicionar morador</CardTitle>
      </CardHeader>
      <CardContent>
        <form className="space-y-3" onSubmit={(e) => void submit(e)}>
          {multiUnit && (
            <div className="space-y-1">
              <label htmlFor="nm-unit" className="text-sm font-medium">
                Unidade
              </label>
              <select
                id="nm-unit"
                value={unitId}
                onChange={(e) => setUnitId(e.target.value)}
                className="min-h-[44px] w-full rounded-lg border border-input bg-background px-3 text-sm"
              >
                <option value="">Selecione…</option>
                {units.map((u) => (
                  <option key={u.unitId} value={u.unitId}>
                    {u.code}
                  </option>
                ))}
              </select>
            </div>
          )}
          <Field id="nm-name" label="Nome" value={fullName} onChange={setFullName} required />
          <Field
            id="nm-greeting"
            label="Como chamar"
            value={greetingName}
            onChange={setGreetingName}
            required
          />
          <Field
            id="nm-email"
            label="E-mail"
            type="email"
            value={email}
            onChange={setEmail}
            required
          />
          <div className="space-y-1">
            <label htmlFor="nm-phone" className="text-sm font-medium">
              Telefone
            </label>
            <PhoneInput id="nm-phone" value={phone} onChange={setPhone} />
          </div>
          <div className="space-y-1">
            <label htmlFor="nm-gender" className="text-sm font-medium">
              Gênero
            </label>
            <select
              id="nm-gender"
              value={gender}
              onChange={(e) => setGender(e.target.value)}
              className="min-h-[44px] w-full rounded-lg border border-input bg-background px-3 text-sm"
            >
              {GENDERS.map((g) => (
                <option key={g.value} value={g.value}>
                  {g.label}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label htmlFor="nm-birth" className="text-sm font-medium">
              Data de nascimento
            </label>
            <input
              id="nm-birth"
              type="date"
              value={birthDate}
              onChange={(e) => setBirthDate(e.target.value)}
              className="min-h-[44px] w-full rounded-lg border border-input bg-background px-3 text-sm"
            />
          </div>
          <label className="flex min-h-[44px] items-center gap-3 text-sm">
            <input
              type="checkbox"
              className="h-5 w-5 shrink-0"
              checked={whatsappOptIn}
              onChange={(e) => setWhatsappOptIn(e.target.checked)}
            />
            <span>
              O morador aceita receber pelo WhatsApp avisos sobre o andamento das reclamações dele
              (o link para criar a senha é enviado de qualquer forma)
            </span>
          </label>
          <div className="flex gap-2">
            <Button
              type="submit"
              className="min-h-[44px]"
              disabled={saving || (multiUnit && !unitId)}
            >
              Cadastrar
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

function EditMemberForm({
  member,
  onDone,
  onCancel,
}: {
  member: UnitMember;
  onDone: () => void;
  onCancel: () => void;
}) {
  const [fullName, setFullName] = useState(member.fullName);
  const [greetingName, setGreetingName] = useState(member.greetingName ?? '');
  const [email, setEmail] = useState(member.email ?? '');
  const [phone, setPhone] = useState(member.phone ?? '');
  const [gender, setGender] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [saving, setSaving] = useState(false);

  // Gênero e data de nascimento não vêm na lista; busca o detalhe para pré-preencher
  // e evitar que um "Salvar" sem alterações apague os valores salvos.
  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const detail = await getMemberDetail(member.id);
        if (!active) return;
        setFullName(detail.fullName);
        setGreetingName(detail.greetingName ?? '');
        setEmail(detail.email ?? '');
        setPhone(detail.phone ?? '');
        setGender(detail.gender ?? '');
        setBirthDate(detail.birthDate ?? '');
      } catch {
        toast.error('Erro ao carregar os dados do morador.');
      }
    })();
    return () => {
      active = false;
    };
  }, [member.id]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateMember(member.id, {
        fullName: fullName.trim(),
        greetingName: greetingName.trim(),
        phone: phone.trim(),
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

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Editar dados</CardTitle>
      </CardHeader>
      <CardContent>
        <form className="space-y-3" onSubmit={(e) => void submit(e)}>
          <Field id="em-name" label="Nome" value={fullName} onChange={setFullName} required />
          <Field
            id="em-greeting"
            label="Como chamar (opcional)"
            value={greetingName}
            onChange={setGreetingName}
          />
          <Field
            id="em-email"
            label="E-mail"
            type="email"
            value={email}
            onChange={setEmail}
            required
          />
          <div className="space-y-1">
            <label htmlFor="em-phone" className="text-sm font-medium">
              Telefone
            </label>
            <PhoneInput id="em-phone" value={phone} onChange={setPhone} />
          </div>
          <div className="space-y-1">
            <label htmlFor="em-gender" className="text-sm font-medium">
              Gênero
            </label>
            <select
              id="em-gender"
              value={gender}
              onChange={(e) => setGender(e.target.value)}
              className="min-h-[44px] w-full rounded-lg border border-input bg-background px-3 text-sm"
            >
              {GENDERS.map((g) => (
                <option key={g.value} value={g.value}>
                  {g.label}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label htmlFor="em-birth" className="text-sm font-medium">
              Data de nascimento
            </label>
            <input
              id="em-birth"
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
