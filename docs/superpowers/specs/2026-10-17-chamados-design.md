# Reclamações (antigo "Chamados") — Design

**Data:** 2026-10-17 (revisado em 2026-12-29)
**Status:** implementado e em produção. Sem feature flag: o projeto não usa flags, a funcionalidade fica ligada em todos os ambientes.
**Nome:** a feature nasceu como "Chamados" e hoje se chama **Reclamações** na interface e nas rotas (`/reclamacoes`). O código e o banco continuam com `complaint*`.

## 1. Objetivo

Moradores registram problemas do prédio (ex.: Manutenção → Pintura) com tipo, subtipo, local, descrição e até 3 fotos. A gestão recebe, analisa, padroniza (edita) e, **semanalmente**, encaminha um lote à síndica. O app gera o texto do lote (envio manual por copiar/colar). Depois a gestão registra o **prazo informado pela síndica**, a **resposta da síndica** e marca como resolvida. Moradores veem um **mural** com o que já foi encaminhado, para dar transparência e evitar duplicatas.

### Decisões tomadas com o usuário

| Tema | Decisão |
|---|---|
| Visibilidade | Mural (moradores com unidade) com reclamações **Encaminhadas/Resolvidas**, sem autor/unidade; cada morador vê as **próprias** em qualquer status |
| Tipos fora do mural | O tipo do catálogo tem "Aparece no mural" (`show_on_board`). **Convivência** (barulho, uso indevido) **não** aparece no mural; só autor e gestão veem |
| Autor oculto | Tratar reclamação **não** dá direito a ver quem reclamou: isso exige `COMPLAINT_AUTHOR_VIEW`. A síndica não vê o autor |
| Tipo/subtipo/local | Cadastráveis pela gestão (tela de catálogo) + complemento livre do local |
| Encaminhamento | Lote semanal; app gera texto consolidado; envio manual |
| Resposta da síndica | **Uma** resposta por reclamação (texto livre, editável após encaminhar), visível aos moradores |
| Avisos | Grupo de WhatsApp da gestão a cada reclamação nova; WhatsApp ao autor quando ela avança (seção 6) |
| Anti-abuso | No máximo **10** reclamações por usuário em 24h (configurável) |

### Fora do escopo (YAGNI)

- Fotos no texto do lote.
- Comentários/conversa na reclamação.
- Votos "também tenho esse problema".

## 2. Fluxo de status

```
ABERTA ──► EM ANÁLISE ──► ACEITA ──► ENCAMINHADA ──► RESOLVIDA
   │            │   ▲         │
   │            │   └─────────┘ (voltar para análise)
   └────────────┴─────────────┴──► RECUSADA (motivo obrigatório)
ABERTA ──► (cancelada pelo autor: soft delete)
```

| Status (enum `ComplaintStatus`) | Rótulo na UI | Quem move | Regras |
|---|---|---|---|
| `OPEN` | Aberta | morador cria | autor pode editar, anexar fotos e cancelar (soft delete da reclamação e das fotos) |
| `IN_REVIEW` | Em análise | gestão `startReview()` | gestão pode editar texto, tipo e local |
| `READY` | Aceita | gestão `markReady()` | aguardando envio à síndica; elegível a lote; pode voltar para `IN_REVIEW` |
| `FORWARDED` | Encaminhada | gestão via lote `forward(batch)` | aparece no mural (se o tipo vai ao mural); prazo e resposta da síndica |
| `RESOLVED` | Resolvida | gestão `resolve(note?)` | a partir de `FORWARDED`; terminal |
| `REJECTED` | Recusada | gestão `reject(reason)` | recusa na triagem, a partir de `OPEN`/`IN_REVIEW`/`READY`; motivo obrigatório (≤500), visível ao autor |

Transição inválida → `ComplaintException("INVALID_STATE")` → **409**.

## 3. Modelo de dados

Migrations `V41__complaints.sql`, `V42` (rótulos), `V50__complaint_author_view_permission.sql`, `V51__complaint_type_show_on_board.sql`. Todas expand-only, `-- flyway:transactional=true`, PKs `gen_random_uuid()`. Soft delete (`@SQLDelete` + `@SQLRestriction`) em tudo, exceto `complaint_event` (log imutável).

- **`complaint_type`**: `name` (único entre não-deletados), `active`, `sort_order`, **`show_on_board boolean not null default true`**.
- **`complaint_subtype`**, **`complaint_location`**: `name`, `active`, `sort_order`.
- **`complaint`**: `code` (sequence, `#123`), `author_user_id`, `author_unit_id`, `type_id`, `subtype_id`, `location_id`, `location_detail`, `description`, `status`, `due_date`, `rejection_reason`, `resolution_note`, `syndic_response`, `syndic_response_at`, `batch_id`, `forwarded_at`, `resolved_at`, `version` (otimista).
- **`complaint_photo`**: `complaint_id`, `object_key`, `content_type`, `size_bytes`, `ordering` (único por reclamação entre não-deletadas). Máx. 3.
- **`complaint_batch`**: `sent_by_user_id`, `sent_at`, `rendered_text`, `complaint_count`.
- **`complaint_event`**: `actor_user_id`, `kind` (`CREATED`, `EDITED`, `STATUS_CHANGED`, `DUE_DATE_SET`, `RESPONSE_SET`, `PHOTO_ADDED`, `PHOTO_REMOVED`, `CANCELLED`), `from_value`, `to_value`. Nunca PII em `from/to`.

Seed do catálogo: Manutenção, Limpeza, Segurança, **Convivência (fora do mural)**, Outros; locais Torre 1..3, Garagem etc. Desativar item **não altera** reclamações existentes.

## 4. Permissões

| Permission | O que libera | Roles |
|---|---|---|
| `COMPLAINT_MANAGE` | fila de gestão, análise, edição, recusa, lote, prazo, resposta, resolução | Administrador (role 1), Gestor de Reclamações |
| `COMPLAINT_CATALOG_MANAGE` | catálogo | Administrador, Gestor de Reclamações |
| `COMPLAINT_AUTHOR_VIEW` | ver nome/unidade do autor na gestão | Administrador, Gestor de Reclamações. **Síndico não** |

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
| GET | `/{id}` | detalhe: autor, gestão, ou morador com unidade se está no mural |
| PUT | `/{id}` | edita; só autor, só `OPEN` |
| DELETE | `/{id}` | cancela; só autor, só `OPEN` |
| GET | `/board` | mural: `FORWARDED` + `RESOLVED` de tipos com `show_on_board`, filtros `typeId`, `locationId`, `status` |

O `ComplaintView` **não contém** autor nem unidade. Reclamação alheia fora do mural (inclusive de tipo oculto) → 404.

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
| POST | `/{id}/resolve` | `{note?}` |
| POST | `/batches/preview` | `{ids}` → texto (não persiste) |
| POST | `/batches` | cria o lote, todos `READY → FORWARDED` numa transação (texto desatualizado → 409 `BATCH_STALE`) |
| GET | `/batches` | histórico de lotes |

`authorName` e `unitCode` (fila e detalhe) só vêm para quem tem `COMPLAINT_AUTHOR_VIEW`; sem ela vêm nulos e, no histórico, os eventos do próprio autor vêm sem `actorName` (só `byAuthor: true`; a UI mostra "morador (anônimo)"). A redação é feita no service, não na UI. O texto do lote não tem autor nem unidade.

### Catálogo — `/api/admin/complaint-catalog` (`COMPLAINT_CATALOG_MANAGE`)

CRUD de tipos/subtipos/locais (listar com inativos, criar, renomear, reordenar, ativar/desativar; nome duplicado → 409) e `PUT /types/{id}/show-on-board` `{showOnBoard}`.

### Erros (`GlobalExceptionHandler`)

`NOT_FOUND` 404 · `FORBIDDEN`/`NO_UNIT` 403 · `INVALID_STATE`/`DUPLICATE_NAME`/`BATCH_STALE` 409 · `CATALOG_INVALID` 422 · `DAILY_LIMIT` 429 · demais 400.

## 6. Notificações (WhatsApp, sempre via outbox + retry)

Texto renderizado no backend (`WhatsAppMessageRenderer`), envio em `@TransactionalEventListener(AFTER_COMMIT)` + `@Async`. Links montados por `FrontendLinks` (`app.frontend.base-url`; sem ela, a origem de `app.password-reset.base-url`).

**Grupo da gestão ("APP TRILOGY")** — ao abrir, pelo `ActivityNotifier`: código, tipo/subtipo, local do catálogo e link da tela de gestão. Sem descrição, complemento, nome, unidade ou papel do autor.

`🟢 [PRD] Criado · Reclamação: '#123 · Manutenção / Pintura · Torre 2'` + link `/admin/reclamacoes/{id}`.

**Autor** — só com opt-in de WhatsApp (`user.whatsapp_opt_in`) e telefone; sem isso não envia e não dá erro:

| Evento | Template |
|---|---|
| abriu | `COMPLAINT_RECEIVED` — "Recebemos a sua reclamação #N…" |
| aceita na triagem (`READY`) | `COMPLAINT_ACCEPTED` — "…foi aceita e será levada à síndica." |
| prazo definido/alterado | `COMPLAINT_DUE_DATE` — "…tem prazo previsto para dd/MM/aaaa." |
| resolvida | `COMPLAINT_RESOLVED` — com a observação, se houver |
| recusada na triagem | `COMPLAINT_REJECTED` — com o motivo |

Não há mensagem em "encaminhada" nem em "resposta registrada" isolada.

## 7. Backend — componentes

Pacote `feature/complaint` (+ `catalog`, `batch`, `notify`):

- **`Complaint`** (domínio rico): transições, `isVisibleTo(user, unit, canManage, typeOnBoard)`, eventos.
- **`ComplaintService`**, **`ComplaintAdminService`**, **`ComplaintBatchService`**, **`ComplaintCatalogService`** — `@Transactional` só aqui.
- **`ComplaintPhotoService`** + **`ComplaintPhotoPersister`**: upload ao MinIO **fora** da transação; a gravação trava a reclamação (`SELECT … FOR UPDATE`) e reconfere autor/status/limite de 3 (seguro contra uploads paralelos). Falha ao gravar depois do upload → apaga o objeto do MinIO (compensação). Cancelar faz soft delete das linhas de foto (o arquivo fica, como em classificados).
- **Limite diário**: `app.complaints.max-per-day` (env `APP_COMPLAINTS_MAX_PER_DAY`, default 10), contando as criadas nas últimas 24h **incluindo canceladas** (query nativa proposital, para abrir-e-cancelar não driblar o limite).
- **`ComplaintBatchTextRenderer`**: texto do lote agrupado por tipo, sem autor/unidade, data em `America/Sao_Paulo`.
- Logs: nunca descrição nem dados do autor; só ids.

## 8. Frontend — `features/complaints`

- **`/reclamacoes`** — abas Mural e Minhas reclamações; "Nova reclamação" só para quem tem unidade. Filtro de tipo do mural não lista tipos fora do mural.
- **`/reclamacoes/nova`**, **`/reclamacoes/:id/editar`** — selects encadeados, complemento, descrição, até 3 fotos comprimidas no cliente. Se o tipo não vai ao mural: "Esta reclamação não aparece no mural do prédio."
- **`/reclamacoes/:id`** — detalhe.
- **`/admin/reclamacoes`** — fila; detalhe com edição, ações e histórico; autor só aparece se vier na resposta.
- **`/admin/reclamacoes/encaminhar`** — gerar texto, copiar, confirmar lote; histórico.
- **`/admin/reclamacoes/catalogo`** — tipos (com "Aparece no mural"), subtipos e locais.

## 9. Testes

Domínio (`ComplaintTest`), services (Mockito), web (`@WebMvcTest` + `MockAuth`: permissões, autor ausente sem `COMPLAINT_AUTHOR_VIEW`, show-on-board), listeners de WhatsApp, renderer (textos exatos), frontend (vitest + RTL) e E2E (Playwright, API mockada). `npm run build` antes do push.

## 10. Segurança (STRIDE resumido)

- **Spoofing/Elevation**: autoria vem do token; ações de gestão por permission.
- **Tampering**: autor só edita em `OPEN`; edições da gestão geram evento.
- **Repudiation**: `complaint_event` + `complaint_batch.sent_by_user_id`.
- **Information disclosure**: mural e texto do lote sem autor/unidade; autor só com `COMPLAINT_AUTHOR_VIEW` (redação no service, inclusive no histórico); tipos fora do mural → 404 para terceiros; URL de foto assinada e curta; avisos de WhatsApp sem descrição nem dados do autor.
- **DoS**: 3 fotos × 1MB; 10 reclamações/24h por usuário; rate limit existente.
