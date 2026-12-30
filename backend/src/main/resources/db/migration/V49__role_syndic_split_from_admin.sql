-- flyway:transactional=true

-- Separa Síndico de Administrador. Até aqui a role 1 (MANAGER) era as duas coisas: acesso total
-- e rótulo "Síndico". Regras novas (ex.: Reclamações — a síndica não vê quem reclamou, o admin vê)
-- exigem papéis distintos.
--   * role 1 (MANAGER) continua sendo o ADMIN (todas as permissions); só o rótulo muda. Os
--     titulares atuais seguem admin. role.name não muda (o código usa MANAGER).
--   * nova role SYNDIC "Síndico", atribuível pela tela de gestão de usuários, com as permissions
--     de gestão condominial. Fora: acesso (ROLE_ASSIGN, PERMISSION_GRANT, USER_MANAGE), auditoria
--     e reclamações (tratadas na feature de reclamações).
-- Expand puro: só UPDATE de rótulo e INSERTs.
UPDATE role SET label = 'Administrador' WHERE id = 1 AND name = 'MANAGER';

INSERT INTO role (id, name, label, max_holders, assignable)
VALUES (12, 'SYNDIC', 'Síndico', 1, true);

INSERT INTO role_permission (role_id, permission_id)
SELECT 12, id
  FROM permission
 WHERE code IN ('USER_VIEW',
                'REGISTRATION_VIEW',
                'REGISTRATION_APPROVE',
                'ANNOUNCEMENT_MANAGE',
                'DOCUMENT_MANAGE',
                'INFO_MANAGE',
                'FAQ_MANAGE',
                'LINK_MANAGE',
                'CONTACT_MANAGE',
                'TAG_MANAGE',
                'RECOMMENDATION_MODERATE',
                'CLASSIFIED_MODERATE',
                'PARKING_RENTAL_MODERATE');
