# Enquetes

Entregue em 2026-12-31. Backend `feature/poll`, frontend `features/polls`, migration `V57`.

## Decisões

1. **Um voto por unidade.** O primeiro morador que vota responde por ela; qualquer morador da
   unidade pode trocar o voto até o encerramento.
2. **Gestão:** Administrador e o papel atribuível **Gestor de Enquetes** (`POLL_MANAGER`), pela
   permission `POLL_MANAGE`. O Síndico não recebe por padrão.
3. **Sigilo:** ninguém vê a escolha de ninguém, nem o admin. Só totais.
4. **Sem parcial:** antes do encerramento, a gestão vê só quantas unidades votaram; o morador, nem isso.

## Ciclo

`DRAFT` (editável, só a gestão vê) → `OPEN` (pergunta e opções congeladas; dá para prorrogar ou
encerrar) → `CLOSED` (pelo prazo ou à mão; definitiva, porque reabrir viraria consulta de parcial).
Excluir é soft delete, em qualquer estado. Escolha única, 2 a 10 opções, prazo em America/Sao_Paulo.

## Como o sigilo é garantido

- `poll_vote` guarda enquete, unidade, opção e quem votou, para impedir repetição e permitir a troca.
  Sem datas e sem histórico: a troca atualiza a linha.
- `PollVoteRepository` não tem `findAll`/`findById`: só contagem, participação e a própria escolha.
  A consulta de totais exige `status = CLOSED` no próprio SQL.
- Quem votou vê a própria escolha; outro morador da unidade vê só "sua unidade já votou".
- Votar não gera log, evento, auditoria nem mensagem. As ações de gestão registram só ids.
- A exportação LGPD não inclui votos.

## Concorrência

- Índice único `(poll_id, unit_id)` com `INSERT ... ON CONFLICT DO NOTHING`. Quem chega depois recebe
  `409 UNIT_ALREADY_VOTED` e só troca se pedir (`replace: true`).
- Votar trava a enquete com `FOR SHARE` e confere o prazo depois da trava; encerrar, prorrogar e
  excluir usam trava exclusiva.
- Prazo vencido é gravado como `CLOSED` por um `UPDATE` no início de cada leitura, que espera os votos
  em curso. O resultado já nasce definitivo.

## API

| Rota | Quem |
|---|---|
| `GET /api/polls`, `GET /api/polls/{id}` | logado |
| `PUT /api/polls/{id}/vote` `{optionId, replace}` | conta ativa com unidade |
| `GET/POST /api/admin/polls`, `GET/PUT/DELETE /api/admin/polls/{id}` | `POLL_MANAGE` |
| `POST .../{id}/open`, `PUT .../{id}/deadline`, `POST .../{id}/close` | `POLL_MANAGE` |

## Limites conhecidos

- Quem tem acesso direto ao banco (ou a um backup) consegue ler os votos.
- Enquete com pouquíssimos votos, ou unânime, revela escolhas pelo próprio total.
- Quem gerencia usuários pode mudar a própria unidade e votar por ela.
- Nenhum aviso por WhatsApp ou e-mail nesta entrega.
