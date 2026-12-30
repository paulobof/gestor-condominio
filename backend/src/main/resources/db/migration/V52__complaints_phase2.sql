-- flyway:transactional=true

-- Reclamações, fase 2. Expand puro (colunas/tabela novas, CHECK ampliado, INSERTs e rótulo):
-- o código anterior continua funcionando com este schema.

-- 1. Status REPROVADA (DISAPPROVED): a síndica (ou a gestão por ela) reprova uma reclamação
--    encaminhada, com motivo. Diferente de RECUSADA (REJECTED), que é a recusa na triagem.
ALTER TABLE complaint DROP CONSTRAINT chk_complaint_status;
ALTER TABLE complaint ADD CONSTRAINT chk_complaint_status CHECK (status IN
    ('OPEN','IN_REVIEW','READY','FORWARDED','RESOLVED','REJECTED','DISAPPROVED'));

ALTER TABLE complaint
    ADD COLUMN disapproval_reason varchar(500),
    -- Último motivo de reabertura informado pelo autor (histórico no complaint_event).
    ADD COLUMN reopen_reason      varchar(500),
    -- Avaliação da solução pelo autor: uma por reclamação, editável.
    ADD COLUMN rating_score       smallint,
    ADD COLUMN rating_comment     varchar(500),
    ADD COLUMN rated_at           timestamptz,
    -- Última cobrança enviada à síndica (cada cobrança também gera evento CHARGED).
    ADD COLUMN last_charged_at    timestamptz,
    ADD CONSTRAINT chk_complaint_rating CHECK (rating_score IS NULL OR rating_score BETWEEN 1 AND 5);

-- 2. Quem registrou a ação da síndica: ela mesma (false) ou a gestão em nome dela (true).
ALTER TABLE complaint_event
    ADD COLUMN on_behalf_of_syndic boolean NOT NULL DEFAULT false;

-- 3. Configurações editáveis pela gestão (ex.: "WhatsApp da síndica"), sem env.
CREATE TABLE app_setting (
    id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    version            bigint NOT NULL DEFAULT 0,
    key                varchar(80) NOT NULL,
    value              varchar(500),
    updated_by_user_id uuid REFERENCES "user" (id) ON DELETE RESTRICT,
    created_at         timestamptz NOT NULL DEFAULT now(),
    updated_at         timestamptz NOT NULL DEFAULT now(),
    deleted_at         timestamptz
);
CREATE UNIQUE INDEX ux_app_setting_key ON app_setting (key) WHERE deleted_at IS NULL;

-- 4. Permission da síndica no app: ver só as encaminhadas e aceitar com prazo, reprovar,
--    responder e resolver. Vai para a role Síndico (SYNDIC, V49) e para o Administrador (role 1,
--    que tem todas as permissions). 25 = próximo id livre (máx atual = 24, V50).
INSERT INTO permission (id, code, label)
VALUES (25, 'COMPLAINT_RESPOND', 'Responder reclamações (síndica)');

INSERT INTO role_permission (role_id, permission_id)
SELECT r.id, 25 FROM role r WHERE r.name IN ('SYNDIC', 'MANAGER');

-- 5. A role de triagem passa a se chamar "Admin de Reclamações" (mesma role, sem duplicata).
--    Já tem COMPLAINT_MANAGE, COMPLAINT_CATALOG_MANAGE e COMPLAINT_AUTHOR_VIEW; enviar lote,
--    cobrar, registrar resposta pela síndica e configurar o WhatsApp da síndica estão sob
--    COMPLAINT_MANAGE.
UPDATE role SET label = 'Admin de Reclamações' WHERE name = 'COMPLAINT_MANAGER';
