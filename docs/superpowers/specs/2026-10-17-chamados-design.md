# Reclamações (antigo "Chamados") — Design

**Data:** 2026-10-17 (revisado em 2026-12-31: envio à síndica por e-mail, com cópia ao conselho)
**Status:** implementado e em produção. Sem feature flag: o projeto não usa flags, a funcionalidade fica ligada em todos os ambientes.
**Nome:** a feature nasceu como "Chamados" e hoje se chama **Reclamações** na interface e nas rotas (`/reclamacoes`). O código e o banco continuam com `complaint*`.

## 1. Objetivo

Moradores registram problemas do prédio (ex.: Manutenção → Pintura) com tipo, subtipo, local, descrição e até 3 fotos. O **Admin de Reclamações** faz a triagem (analisa, ajusta texto/tipo/local, aceita ou recusa) e encaminha as aceitas à **síndica** em lote. **Tudo passa pela síndica**: não há resolver sem encaminhar. A síndica pode agir no app (role Síndico) **ou** a gestão registra por ela ("em nome da síndica") — **por ora ninguém tem o papel de Síndico no app**: a gestão envia as reclamações por e-mail, com o conselho em cópia, e registra prazo, resposta e desfecho em nome dela. Moradores veem um **mural** com o que a gestão aceitou (aguardando envio à síndica, encaminhado ou resolvido) e as reclamações da própria unidade.

### Decisões tomadas com o usuário

| Tema | Decisão |
|---|---|
| Visibilidade | Mural (moradores com unidade) com reclamações **Aceitas/Encaminhadas/Resolvidas**, sem autor/unidade; cada morador vê as **próprias** e as **da sua unidade** em qualquer status (só o autor edita, cancela, reabre e avalia) |
| Tipos fora do mural | O tipo do catálogo tem "Aparece no mural" (`show_on_board`). **Convivência** (barulho, uso indevido) **não** aparece no mural; só autor e gestão veem |
| Autor oculto | Tratar reclamação **não** dá direito a ver quem reclamou: isso exige `COMPLAINT_AUTHOR_VIEW`. A síndica não vê o autor |
| Tipo/subtipo/local | Cadastráveis pela gestão (tela de catálogo) + complemento livre do local |
| Encaminhamento | Lote; o app **monta o e-mail** (destinatário, conselho em cópia, assunto e texto) e **quem envia é o gestor, da conta dele**. O servidor não envia e-mail. Só o **"Já enviei, marcar como encaminhadas"** muda o status. WhatsApp só aparece quando há número ou síndica no app; "Já entreguei por outro meio" continua possível |
| Síndica | Vê só **Encaminhadas**, sem autor. Aceita com prazo, responde, resolve ou **reprova** (motivo). Pode ser a própria síndica no app ou a gestão em nome dela (registrado no histórico) |
| Destino por e-mail | E-mail da síndica/administração + até 10 do conselho, cadastrados pela gestão (`app_setting`); nada é pré-preenchido com e-mail de usuário. Sem destinatário, a tela leva ao cadastro |
| Destino por WhatsApp (opcional) | Usuária ativa com role Síndico e telefone; senão o **"WhatsApp da síndica"** configurado pela gestão (`app_setting`, sem env); sem nenhum, o WhatsApp não aparece |
| Cobrança | "Cobrar síndica" por item ou em lote (encaminhadas sem resposta ou com prazo vencido), por e-mail do mesmo jeito: a data da cobrança só é gravada depois da confirmação + alerta diário automático de prazo vencido |
| Resposta da síndica | **Uma** resposta por reclamação (texto livre, editável após encaminhar), visível aos moradores |
| Morador | Cancela até antes de encaminhar; reabre resolvida/reprovada/recusada com motivo; avalia a solução (1-5 + comentário) |
| Avisos | Grupo de WhatsApp da gestão a cada reclamação nova/reaberta e no prazo vencido; WhatsApp ao autor ao abrir, aceitar, prazo e finalização (seção 6) |
| Anti-abuso | No máximo **10** reclamações por usuário em 24h (configurável) |

### Fora do escopo (YAGNI)

- Fotos no e-mail: não vão sozinhas; a tela oferece baixá-las para anexar (o link do app exige login).
- Servidor enviando e-mail (SMTP).
- Comentários/conversa na reclamação.
- Votos "também tenho esse problema".

## 2. Fluxo de status

```
            (morador)                (Admin de Reclamações)                (síndica no app ou gestão por ela)
  criar ──► ABERTA ──► EM ANÁLISE ──► ACEITA ──► ENCAMINHADA ──┬──► RESOLVIDA ───┐
              │  ▲          │   ▲        │  (lote / e-mail      │                 │
              │  │          │   └────────┘   confirmado)         └──► REPROVADA ───┤
              │  │          │  voltar p/ análise                                    │
              │  │          └──────────┴──► RECUSADA (triagem, motivo) ────────────┤
              │  │                                                                 │
              │  └──────────────── REABRIR (autor, motivo; evento REOPENED) ◄──────┘
              │
  ABERTA/EM ANÁLISE/ACEITA ──► cancelada pelo autor (soft delete da reclamação e das fotos)
```

Em ENCAMINHADA: prazo (aceitar com prazo), resposta e cobranças não mudam o status.

| Status (enum `ComplaintStatus`) | Rótulo na UI | Quem move | Regras |
|---|---|---|---|
| `OPEN` | Aberta | morador cria / reabre | autor edita, anexa fotos e cancela |
| `IN_REVIEW` | Em análise | Admin `startReview()` | gestão edita texto, tipo e local; autor ainda pode cancelar |
| `READY` | Aceita – aguardando envio à síndica | Admin `markReady()` ("Aceitar") | aparece no mural (se o tipo vai ao mural); a síndica ainda não vê; elegível a lote; pode voltar para `IN_REVIEW` (e sai do mural); autor ainda pode cancelar |
| `FORWARDED` | Encaminhada | lote `forward(batch)` | continua no mural; a síndica passa a ver e age; prazo, resposta, cobrança |
| `RESOLVED` | Resolvida | síndica ou gestão por ela `resolve(note?)` | só a partir de `FORWARDED`; autor pode avaliar e reabrir |
| `DISAPPROVED` | Reprovada | síndica ou gestão por ela `disapprove(reason)` | só a partir de `FORWARDED`; motivo obrigatório (≤500); autor pode reabrir |
| `REJECTED` | Recusada | Admin `reject(reason)` | recusa na triagem (`OPEN`/`IN_REVIEW`/`READY`); motivo obrigatório; autor pode reabrir |

Reabrir (`reopen(reason)`, só autor, de `RESOLVED`/`DISAPPROVED`/`REJECTED`) volta para `OPEN` e limpa prazo, motivos, nota e avaliação (o histórico fica em `complaint_event`). Avaliar (`rate(score, comment?)`, só autor, só `RESOLVED`) é uma por reclamação e editável.

Transição inválida → `ComplaintException("INVALID_STATE")` → **409**. Ação de quem não é o autor (cancelar, reabrir, avaliar) → 404.

## 3. Modelo de dados

Migrations `V41__complaints.sql`, `V42` (rótulos), `V50__complaint_author_view_permission.sql`, `V51__complaint_type_show_on_board.sql`, `V52__complaints_phase2.sql`, `V56__complaint_dispatch_channel.sql`. Todas expand-only, `-- flyway:transactional=true`, PKs `gen_random_uuid()`. Soft delete (`@SQLDelete` + `@SQLRestriction`) em tudo, exceto `complaint_event` (log imutável).

- **`complaint_type`**: `name` (único entre não-deletados), `active`, `sort_order`, **`show_on_board boolean not null default true`**.
- **`complaint_subtype`**, **`complaint_location`**: `name`, `active`, `sort_order`.
- **`complaint`**: `code` (sequence, `#123`), `author_user_id`, `author_unit_id`, `type_id`, `subtype_id`, `location_id`, `location_detail`, `description`, `status`, `due_date`, `rejection_reason`, `resolution_note`, `syndic_response`, `syndic_response_at`, `batch_id`, `forwarded_at`, `resolved_at`, `version` (otimista); fase 2: `disapproval_reason`, `reopen_reason`, `rating_score` (1-5), `rating_comment`, `rated_at`, `last_charged_at`.
- **`complaint_photo`**: `complaint_id`, `object_key`, `content_type`, `size_bytes`, `ordering` (único por reclamação entre não-deletadas). Máx. 3.
- **`complaint_batch`**: `sent_by_user_id`, `sent_at`, `rendered_text`, `complaint_count`, **`channel`** (V56, nulo nos antigos).
- **`complaint_event`**: `actor_user_id`, `kind` (`CREATED`, `EDITED`, `STATUS_CHANGED`, `DUE_DATE_SET`, `RESPONSE_SET`, `PHOTO_ADDED`, `PHOTO_REMOVED`, `CANCELLED`, `REOPENED`, `RATED`, `CHARGED`), `from_value`, `to_value`, **`on_behalf_of_syndic`** (ação da síndica registrada pela gestão), **`channel`** (V56: `EMAIL`, `WHATSAPP`, `OTHER`; só em encaminhada e cobrança). Nunca PII em `from/to`.
- **`app_setting`** (genérica, soft delete): `key` único, `value`, `updated_by_user_id`. Chaves: `complaints.syndic_email`, `complaints.council_emails` (minúsculos, separados por vírgula, sem repetição, até 10 e 500 caracteres), `complaints.syndic_whatsapp` (WhatsApp da síndica, só dígitos) e `complaints.overdue_alert.last_date` (marca do alerta diário).

Seed do catálogo: Manutenção, Limpeza, Segurança, **Convivência (fora do mural)**, Outros; locais Torre 1..3, Garagem etc. Desativar item **não altera** reclamações existentes.

## 4. Permissões

| Permission | O que libera |
|---|---|
| `COMPLAINT_MANAGE` | fila, triagem, edição, recusa, lote, encaminhar, cobrar, registrar pela síndica (prazo, resposta, resolver, reprovar), ver e configurar os e-mails e o WhatsApp de destino |
| `COMPLAINT_CATALOG_MANAGE` | catálogo |
| `COMPLAINT_AUTHOR_VIEW` | ver nome/unidade do autor na gestão |
| `COMPLAINT_RESPOND` (V52) | tela da síndica: só encaminhadas, sem autor; aceitar com prazo, responder, resolver, reprovar |

| Role | Permissions de reclamação |
|---|---|
| Administrador (`MANAGER`, role 1) | todas (`MANAGE`, `CATALOG_MANAGE`, `AUTHOR_VIEW`, `RESPOND`) |
| **Admin de Reclamações** (`COMPLAINT_MANAGER`, role 10; antes "Gestor de Reclamações") | `MANAGE`, `CATALOG_MANAGE`, `AUTHOR_VIEW` |
| Síndico (`SYNDIC`, role 12) | `RESPOND` (**não** vê o autor) |
| Morador | abrir/acompanhar (precisa de unidade) |

- Abrir reclamação e ver o mural: autenticado **com unidade vinculada** (sem unidade → 403 `NO_UNIT`). O botão "Nova reclamação" só aparece para quem tem unidade; a rota direta sem unidade mostra uma mensagem.
- Sempre `hasAuthority(...)`, nunca `hasRole`.

## 5. API

### Morador — `/api/complaints`

| Método | Rota | Descrição |
|---|---|---|
| GET | `/catalog` | tipos ativos (com subtipos e `showOnBoard`) e locais |
| POST | `/` | cria → `OPEN`. Limite diário → 429 `DAILY_LIMIT` |
| POST | `/{id}/photos` | multipart, ≤1MB, JPEG/PNG/WebP por magic-bytes, máx. 3 |
| DELETE | `/{id}/photos/{photoId}` | só autor, só `OPEN` |
| GET | `/{id}/photos/{photoId}/url` | URL assinada; mesma regra de visibilidade do detalhe |
| GET | `/mine` | do autor, todos os status |
| GET | `/unit` | da unidade do leitor (todos os moradores), todos os status |
| GET | `/{id}` | detalhe: autor, mesma unidade, gestão, ou morador com unidade se está no mural |
| PUT | `/{id}` | edita; só autor, só `OPEN` |
| DELETE | `/{id}` | cancela; só autor, `OPEN`/`IN_REVIEW`/`READY` |
| POST | `/{id}/reopen` | `{reason}`; só autor; `RESOLVED`/`DISAPPROVED`/`REJECTED` → `OPEN` |
| PUT | `/{id}/rating` | `{score 1-5, comment?}`; só autor; só `RESOLVED` |
| GET | `/board` | mural: `READY` + `FORWARDED` + `RESOLVED` (`Complaint.BOARD_STATUSES`, a mesma regra do detalhe e da foto) de tipos com `show_on_board`, filtros `typeId`, `locationId`, `status` |

O `ComplaintView` **não contém** autor nem unidade (traz `mine` = o leitor é o autor). A avaliação só vem para o autor e para gestão/síndica; no mural, o motivo de reabertura e a última cobrança também não vão a terceiros. Reclamação de outra unidade fora do mural (inclusive de tipo oculto) → 404 (teste de IDOR).

### Gestão — `/api/admin/complaints` (`COMPLAINT_MANAGE`)

| Método | Rota | Descrição |
|---|---|---|
| GET | `/` | fila paginada (default `OPEN`,`IN_REVIEW`,`READY`) |
| GET | `/{id}` | detalhe + histórico |
| POST | `/{id}/start-review`, `/{id}/ready`, `/{id}/reopen-review` | transições |
| PUT | `/{id}` | edita (`IN_REVIEW`/`READY`) |
| POST | `/{id}/reject` | `{reason}` |
| PUT | `/{id}/due-date` | `{dueDate}`; só `FORWARDED`, não no passado |
| PUT | `/{id}/response` | `{text}`; `FORWARDED`/`RESOLVED` |
| POST | `/{id}/resolve` | `{note?}` (em nome da síndica) |
| POST | `/{id}/disapprove` | `{reason}`; só `FORWARDED` (em nome da síndica) |
| POST | `/batches/preview` | `{ids}` → texto do lote + e-mail pronto `{subject, body}` (não persiste) |
| POST | `/batches` | entregue por fora do app (`OTHER`): cria o lote, todos `READY → FORWARDED` numa transação (texto desatualizado → 409 `BATCH_STALE`) |
| GET | `/batches` | histórico de lotes |
| GET/PUT | `/syndic/email` | `{to, cc[]}`; vazio limpa; endereço inválido → 400 sem repetir o valor |
| POST | `/syndic/email/confirm-batch` | `{ids, expectedText}`: a gestão já enviou o e-mail; mesmas regras do lote (409 `BATCH_STALE`/`INVALID_STATE`); sem destinatário → 422 `NO_SYNDIC_EMAIL` |
| POST | `/syndic/email/charge-preview` | `{ids}` → `{subject, body}` da cobrança; não grava nada |
| POST | `/syndic/email/confirm-charge` | `{ids, expectedText}`: grava `CHARGED` + `last_charged_at`; texto diferente do atual → 409 `CHARGE_STALE` |
| GET/PUT | `/syndic/contact` | destino efetivo (`USER`/`SETTING`/`NONE`, mascarado) e o "WhatsApp da síndica" `{phone}` (vazio limpa) |
| POST | `/syndic/send-batch` | `{ids, expectedText}`: confirma o lote **e** envia o texto por WhatsApp na mesma transação; texto desatualizado → 409 `BATCH_STALE` e nada é gravado nem enviado; sem destino → 422 `NO_SYNDIC_CONTACT` |
| POST | `/syndic/charge` | `{ids}`: cobra a síndica por WhatsApp (só `FORWARDED` sem resposta ou com prazo vencido; senão 409, nada muda); evento `CHARGED` + `last_charged_at`; uma mensagem com a lista |

Prazo, resposta, resolver e reprovar feitos pela gestão ficam com `on_behalf_of_syndic = true` no histórico ("em nome da síndica").

### Síndica — `/api/syndic/complaints` (`COMPLAINT_RESPOND`)

| Método | Rota | Descrição |
|---|---|---|
| GET | `/` | só `FORWARDED`, paginado, sem autor |
| GET | `/{id}` | detalhe; fora de `FORWARDED` → 404 |
| PUT | `/{id}/due-date` | aceitar com prazo |
| PUT | `/{id}/response` | resposta |
| POST | `/{id}/resolve` | `{note?}` |
| POST | `/{id}/disapprove` | `{reason}` |

`authorName` e `unitCode` (fila e detalhe) só vêm para quem tem `COMPLAINT_AUTHOR_VIEW`; sem ela vêm nulos e, no histórico, os eventos do próprio autor vêm sem `actorName` (só `byAuthor: true`; a UI mostra "morador (anônimo)"). A redação é feita no service, não na UI. O texto do lote não tem autor nem unidade.

### Catálogo — `/api/admin/complaint-catalog` (`COMPLAINT_CATALOG_MANAGE`)

CRUD de tipos/subtipos/locais (listar com inativos, criar, renomear, reordenar, ativar/desativar; nome duplicado → 409) e `PUT /types/{id}/show-on-board` `{showOnBoard}`.

### Erros (`GlobalExceptionHandler`)

`NOT_FOUND` 404 · `FORBIDDEN`/`NO_UNIT` 403 · `INVALID_STATE`/`DUPLICATE_NAME`/`BATCH_STALE`/`CHARGE_STALE` 409 · `CATALOG_INVALID`/`NO_SYNDIC_CONTACT`/`NO_SYNDIC_EMAIL` 422 · `DAILY_LIMIT` 429 · demais 400.

## 6. Notificações (WhatsApp, sempre via outbox + retry)

Texto renderizado no backend (`WhatsAppMessageRenderer`), envio em `@TransactionalEventListener(AFTER_COMMIT)` + `@Async`. Links montados por `FrontendLinks` (`app.frontend.base-url`; sem ela, a origem de `app.password-reset.base-url`).

**Grupo da gestão ("APP TRILOGY")** — ao abrir, pelo `ActivityNotifier`: código, tipo/subtipo, local do catálogo e link da tela de gestão. Sem descrição, complemento, nome, unidade ou papel do autor.

`🟢 [PRD] Criado · Reclamação: '#123 · Manutenção / Pintura · Torre 2'` + link `/admin/reclamacoes/{id}`.

Também: reaberta pelo autor (`✏️ … Reclamação reaberta: '#123'` + link) e o alerta diário de prazo vencido (`⏰ [PRD] Alerta · Reclamações com prazo vencido: '#12, #15'` + link `/admin/reclamacoes`).

**Autor** — só com opt-in de WhatsApp (`user.whatsapp_opt_in`) e telefone; sem isso não envia e não dá erro:

| Evento | Template |
|---|---|
| abriu | `COMPLAINT_RECEIVED` — "Recebemos a sua reclamação #N…" |
| aceita na triagem (`READY`) | `COMPLAINT_ACCEPTED` — "…foi aceita e será levada à síndica." |
| prazo definido/alterado | `COMPLAINT_DUE_DATE` — "…tem prazo previsto para dd/MM/aaaa." |
| finalizada: resolvida | `COMPLAINT_RESOLVED` — com a observação, se houver |
| finalizada: reprovada pela síndica | `COMPLAINT_DISAPPROVED` — com o motivo e convite a reabrir |
| finalizada: recusada na triagem | `COMPLAINT_REJECTED` — com o motivo |

Não há mensagem em "encaminhada" nem em "resposta registrada" isolada.

**Sem repetição ao autor**: o aviso de aceita sai uma vez por ciclo (pelo `complaint_event`: voltar para análise e aceitar de novo não avisa; `REOPENED` começa outro ciclo) e o de prazo só quando a data muda. Na outbox, a linha é reservada (`last_attempt_at`) antes do reenvio e as criadas há menos de 45 s ficam com o envio imediato, então dois envios da mesma linha não correm juntos, nem com dois backends no ar. Timeout depois de enviar não é repetido na hora (o gateway pode ter entregado); a outbox tenta de novo no ciclo seguinte, até 5 vezes, e aí ainda pode haver duplicata.

**Síndica por WhatsApp** (só com destino, seção 1; sem ele, nada é enviado; não depende de opt-in — é mensagem de trabalho). Sempre sem autor e sem unidade, só código, tipo/subtipo, local e prazo. Se o destino é a síndica no app, a mensagem termina com o link `/sindica/reclamacoes`; se é o número avulso, pede retorno por WhatsApp.

| Evento | Template |
|---|---|
| "Enviar por WhatsApp" | `COMPLAINT_SYNDIC_BATCH` — o texto do lote |
| "Cobrar por WhatsApp" | `COMPLAINT_SYNDIC_CHARGE` — "…estas reclamações aguardam o seu retorno:" + lista |
| prazo vencido (diário) | `COMPLAINT_SYNDIC_OVERDUE` — "…estão com o prazo vencido e ainda não foram resolvidas:" + lista |

**E-mail à síndica, com cópia ao conselho** — não é notificação do sistema: `ComplaintEmailRenderer` monta assunto e texto (código, tipo/subtipo, local, descrição e, na cobrança, data de envio e prazo; nunca autor, unidade ou telefone) e a tela abre o programa de e-mail (`mailto:`) ou o Gmail web já preenchidos. Tudo passa por `encodeURIComponent` (acentos, `&`, `+`, quebras). Se o link passar de 2000 caracteres (`mailto:`) ou 6000 (Gmail), o texto **não é cortado**: o e-mail abre com destinatários e assunto, o texto é copiado e a tela pede para colar. Sem assinatura: quem assina é quem envia.

**Alerta diário de prazo vencido** — sempre no grupo da gestão; à síndica só se houver WhatsApp dela. `ComplaintOverdueScheduler`, 08:00 `America/Sao_Paulo`, com o `Clock` do projeto. Encaminhadas com `due_date` < hoje. Idempotente: a marca `complaints.overdue_alert.last_date` é lida com `SELECT … FOR UPDATE` e gravada na mesma transação; segunda execução no mesmo dia não envia nada.

## 7. Backend — componentes

Pacote `feature/complaint` (+ `catalog`, `batch`, `notify`, `syndic`) e `feature/setting` (`AppSetting`):

- **`Complaint`** (domínio rico): transições, `isVisibleTo(user, unit, canManage, typeOnBoard)`, eventos.
- **`ComplaintService`**, **`ComplaintAdminService`**, **`SyndicComplaintService`** (síndica no app), **`ComplaintBatchService`**, **`ComplaintCatalogService`** — `@Transactional` só aqui.
- **`syndic/`**: `SyndicContactService` (destino: usuária Síndico via JdbcTemplate com filtro manual de `deleted_at`, senão `app_setting`), `SyndicEmailService` (destinatários do e-mail), `SyndicDispatchService` (encaminhar e cobrar por e-mail confirmado ou WhatsApp, alerta diário), `SyndicWhatsAppListener` (outbox, after-commit), `ComplaintOverdueScheduler`.
- **`ComplaintPhotoService`** + **`ComplaintPhotoPersister`**: upload ao MinIO **fora** da transação; a gravação trava a reclamação (`SELECT … FOR UPDATE`) e reconfere autor/status/limite de 3 (seguro contra uploads paralelos). Falha ao gravar depois do upload → apaga o objeto do MinIO (compensação). Cancelar faz soft delete das linhas de foto (o arquivo fica, como em classificados).
- **Limite diário**: `app.complaints.max-per-day` (env `APP_COMPLAINTS_MAX_PER_DAY`, default 10), contando as criadas nas últimas 24h **incluindo canceladas** (query nativa proposital, para abrir-e-cancelar não driblar o limite).
- **`ComplaintBatchTextRenderer`**: texto do lote agrupado por tipo, sem autor/unidade, data em `America/Sao_Paulo`.
- Logs: nunca descrição nem dados do autor; só ids.

## 8. Frontend — `features/complaints`

- **`/reclamacoes`** — abas Mural, Minhas reclamações e Da minha unidade (esta só com unidade); "Nova reclamação" só para quem tem unidade. Filtro de tipo do mural não lista tipos fora do mural; filtro de status: Aceita, Encaminhada, Resolvida.
- **`/reclamacoes/nova`**, **`/reclamacoes/:id/editar`** — selects encadeados, complemento, descrição, até 3 fotos comprimidas no cliente. Se o tipo não vai ao mural: "Esta reclamação não aparece no mural do prédio."
- **`/reclamacoes/:id`** — detalhe; o autor cancela (até Aceita), reabre com motivo e avalia (1-5); vizinhos só leem.
- **`/admin/reclamacoes`** — fila em abas: **Pendentes** (`OPEN`, `IN_REVIEW`: falta analisar), **Aceitas** (`READY`, com atalho "Preparar e-mail"), Encaminhadas, Resolvidas, Recusadas e Reprovadas; em Encaminhadas, "última cobrança em" e "Cobrar síndica (N)" em lote. Detalhe com edição, ações, registro em nome da síndica (prazo, resposta, resolver, reprovar), "Cobrar síndica", avaliação e histórico (marca "em nome da síndica"); autor só aparece se vier na resposta.
- **`/admin/reclamacoes/encaminhar`** — "Preparar e-mail" → destinatários, assunto e texto com copiar, **Abrir no e-mail**, **Abrir no Gmail**, baixar fotos e, à parte, **"Já enviei, marcar como encaminhadas"** (confirma citando os códigos); "Já entreguei por outro meio" e, só se houver destino, WhatsApp; card "Para quem enviar" (e-mails e WhatsApp opcional); histórico com o canal. "Cobrar síndica" usa o mesmo painel (`EmailPanel`), no detalhe e em lote.
- **`/sindica/reclamacoes`** e **`/sindica/reclamacoes/:id`** — tela da síndica (`COMPLAINT_RESPOND`): só encaminhadas; aceitar com prazo, responder, resolver, reprovar.
- **`/admin/reclamacoes/catalogo`** — tipos (com "Aparece no mural"), subtipos e locais.

## 9. Testes

Domínio (`ComplaintTest`), services (Mockito), web (`@WebMvcTest` + `MockAuth`: permissões, autor ausente sem `COMPLAINT_AUTHOR_VIEW`, show-on-board), listeners de WhatsApp, renderer (textos exatos), frontend (vitest + RTL) e E2E (Playwright, API mockada). `npm run build` antes do push.

## 10. Segurança (STRIDE resumido)

- **Spoofing/Elevation**: autoria vem do token; ações de gestão por permission.
- **Tampering**: autor só edita em `OPEN`; edições da gestão geram evento.
- **Repudiation**: `complaint_event` (com `on_behalf_of_syndic`) + `complaint_batch.sent_by_user_id`.
- **Information disclosure**: mural, tela da síndica e mensagens à síndica sem autor/unidade; e-mails de destino só para `COMPLAINT_MANAGE`, telefone da síndica mascarado na tela, ambos nunca em log; outra unidade → 404; autor só com `COMPLAINT_AUTHOR_VIEW` (redação no service, inclusive no histórico); tipos fora do mural → 404 para terceiros; URL de foto assinada e curta; avisos de WhatsApp sem descrição nem dados do autor.
- **DoS**: 3 fotos × 1MB; 10 reclamações/24h por usuário; rate limit existente.
