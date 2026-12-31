# Avaliação NPS das áreas

Entregue em 2026-12-31. Backend `feature/nps`, frontend `features/nps`, migration `V58`.
Revisado no mesmo dia: avaliação de todas as áreas num envio só e formulário em tabela no computador
(sem migration nova).

## Decisões

1. **Seis áreas:** Portaria, Limpeza, Manutenção, Administrativo, Conselho e Síndica
   (`NpsArea`). Cada uma tem a pergunta "Quanto você recomendaria o trabalho de ...?", nota de 0 a 10
   e comentário opcional (até 500 caracteres).
2. **Uma avaliação por unidade em cada área.** Qualquer morador ativo com unidade avalia; o primeiro
   responde pela unidade. A nota fica **travada por 3 meses de calendário** (America/Sao_Paulo):
   antes disso, nem a própria pessoa nem outro morador da unidade muda (`409 LOCKED`).
3. **Avaliar de novo não apaga a anterior:** ela recebe `superseded_at` e fica no histórico. Só a
   avaliação em vigor conta no resultado atual.
4. **Grupos NPS:** detrator 0 a 6, neutro 7 e 8, promotor 9 e 10. NPS = % promotores − %
   detratores, de −100 a +100, arredondado uma vez.
5. **Resultados para todo logado; comentários só para a gestão:** nova permission
   `NPS_COMMENT_VIEW` (id 27), dada ao `MANAGER` (Administrador) e ao novo papel atribuível **Gestor
   de Avaliações** (`NPS_MANAGER`, id 14). Síndico e conselho ficam de fora: são avaliados.
6. **Tudo num envio só, tudo-ou-nada:** o morador preenche as áreas que quiser (nota opcional por
   área, ao menos uma) e envia uma vez (`PUT /api/nps/ratings`). O service confere tudo antes de
   gravar, numa única transação: área repetida (`400 DUPLICATE_AREA`) ou alguma área ainda travada
   pela unidade (`409 LOCKED`, mensagem com as áreas e datas) e nada é gravado. A via antiga
   (`POST`, uma área por vez) foi removida; quem chamar com bundle antigo em cache recebe `405
   METHOD_NOT_ALLOWED` (antes do handler, virava 500).
7. **Unidade vem do banco, não do token:** a unidade pode ter mudado depois do login; conta não
   `ACTIVE` ou sem unidade não avalia (`403 NO_UNIT`).

## Como o sigilo é garantido

- **Divulgação em lotes de 3** (`PublishedNps`), na ordem de envio, e só com ao menos 3 unidades
  distintas. Quem olha antes e depois vê a soma de um lote inteiro, nunca o efeito de uma unidade.
  Enquanto não há lote divulgado, a área mostra "Poucas avaliações", sem dizer quantas.
- **Histórico por trimestre** guarda o último resultado já divulgado naquele trimestre: não traz
  informação nova nem permite descobrir nota por subtração.
- **Comentários** só saem dos lotes já divulgados e vêm sem id, autor, unidade, nota ou dia: apenas
  área, mês (`yyyy-MM`), grupo e texto. Dentro do mês, ordem alfabética do texto, para não revelar
  quem enviou antes nem casar comentários de uma pessoa em áreas diferentes.
- **Trava de concorrência:** `pg_advisory_xact_lock(5801, área)` enfileira os envios da mesma área
  até o fim da transação. Num lote, as áreas são travadas sempre na ordem do enum, para dois lotes
  nunca esperarem um pelo outro em círculo (deadlock); a data é lida depois da trava, para que a ordem das datas seja a ordem de
  gravação (o lote depende dela). Índice único parcial garante uma avaliação em vigor por
  unidade/área.
- **A pessoa vê a própria avaliação** (nota e comentário) enquanto ela está em vigor; outro morador
  da unidade vê só "a unidade já avaliou" e a data em que poderá mudar.
- **Lote não liga áreas no resultado:** cada área continua com seu próprio lote de divulgação; os
  comentários seguem sem dia e em ordem alfabética, então enviar tudo junto não casa as respostas de
  uma pessoa entre áreas.
- **Sem log, evento, auditoria ou mensagem** ao avaliar (o MDC levaria o `userId` junto). As áreas vão
  no corpo do PUT, não na URL; `NpsBatchRequest.toString()` e `NpsRatingRequest.toString()` não
  mostram valores. A tabela não tem
  `created_by`/`updated_by`.
- **LGPD:** `AccountAnonymizer` zera `author_user_id` das avaliações da conta anonimizada (a avaliação
  continua valendo pela unidade). Atividade registrada em `ProcessingActivitiesProvider`. A
  exportação de dados do titular não inclui avaliações.

## API

| Rota | Quem |
|---|---|
| `GET /api/nps/results` | logado |
| `GET /api/nps/mine` | logado (sem unidade: `hasUnit=false`, lista vazia) |
| `PUT /api/nps/ratings` `{ratings: [{area, score, comment}]}` (1 a 6, sem repetir área) → `MyNpsView` | logado, conta ativa com unidade |
| `GET /api/nps/comments` | `NPS_COMMENT_VIEW` |

Erros: `NO_UNIT` → 403, `LOCKED` → 409 (mensagem com as áreas travadas e as datas de liberação; nada
é gravado), `DUPLICATE_AREA` e validação → 400.

## Frontend

Página `/avaliacao` ("Avaliação", menu principal, exige login) com abas `Avaliar` (só quem tem
unidade; aviso de sigilo e da trava de 3 meses), `Resultados` (NPS, distribuição e tendência por
trimestre) e `Comentários` (só com `NPS_COMMENT_VIEW`; filtros).

`Avaliar` é um formulário só (`RatingForm`) com todas as áreas: escala 0–10 (rádios, "Limpar nota")
e comentário opcional (≤500, liberado depois da nota). Áreas travadas aparecem só para leitura
(nota própria ou "a unidade já avaliou" + data de liberação) e ficam fora do envio. Barra presa ao pé
da tela com "N de M áreas preenchidas" e um único "Enviar avaliação", com confirmação antes de
enviar. Com tudo travado, não há botão.

No computador (≥1280px, mesmo corte das listas) o formulário, os resultados e os comentários usam a
tabela de gestão (`DataList`): no formulário, colunas Área | Nota (botões em linha) | Comentário |
Situação. No celular, cards empilhados (touch ≥44px).

## Limites conhecidos

- Quem tem acesso direto ao banco (ou a um backup) liga a avaliação à unidade e ao autor.
- Lote unânime ou com poucas unidades ainda revela notas pelo próprio total.
- Comentário pode identificar quem escreveu pelo conteúdo; a tela só alerta.
- Quem gerencia usuários pode mudar a própria unidade e avaliar por ela.
- Nenhum aviso por WhatsApp nesta entrega; sem exclusão de avaliação pela interface.
