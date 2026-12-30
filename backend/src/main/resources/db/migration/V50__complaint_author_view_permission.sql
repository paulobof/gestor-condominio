-- flyway:transactional=true

-- Reclamações: "tratar reclamação" (COMPLAINT_MANAGE) deixa de implicar "ver quem reclamou".
-- Nova permission COMPLAINT_AUTHOR_VIEW: sem ela a API de gestão não devolve nome, unidade nem o
-- nome do autor no histórico. Concedida ao Administrador (role 1, MANAGER) e ao Gestor de
-- Reclamações (COMPLAINT_MANAGER). A role Síndico (SYNDIC, V49) NÃO recebe: a síndica não vê o
-- autor. Expand puro: só INSERTs (24 = próximo id livre de permission; máx atual = 23).
INSERT INTO permission (id, code, label)
VALUES (24, 'COMPLAINT_AUTHOR_VIEW', 'Ver autor das reclamações');

INSERT INTO role_permission (role_id, permission_id)
SELECT r.id, 24
  FROM role r
 WHERE r.name IN ('MANAGER', 'COMPLAINT_MANAGER');
