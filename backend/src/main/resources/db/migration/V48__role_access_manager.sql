-- flyway:transactional=true

-- Gestor de Acessos: role delegável que carrega ROLE_ASSIGN (gerir os perfis dos usuários na tela
-- /admin/acessos). Só o admin (MANAGER) concede ou remove esta role — regra no AccessService.
-- Quem a recebe não pode mexer na role de admin, na própria Gestor de Acessos nem nos perfis do
-- admin. Apenas adiciona dados (expand): nenhuma role/permission existente muda.
INSERT INTO role (id, name, label, max_holders, assignable)
VALUES (11, 'ACCESS_MANAGER', 'Gestor de Acessos', NULL, true);

INSERT INTO role_permission (role_id, permission_id)
SELECT 11, id FROM permission WHERE code = 'ROLE_ASSIGN';
