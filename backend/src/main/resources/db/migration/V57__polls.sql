-- flyway:transactional=true

-- Enquetes: um voto por unidade, resultado só depois de encerrada, sigilo do voto.
-- Expand puro: tabelas, permission e role novas; nada existente muda.

CREATE TABLE poll (
    id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    version             bigint NOT NULL DEFAULT 0,
    title               varchar(140) NOT NULL,
    description         varchar(2000),
    status              varchar(10) NOT NULL DEFAULT 'DRAFT',
    closes_at           timestamptz NOT NULL,
    opened_at           timestamptz,
    closed_at           timestamptz,
    created_by_user_id  uuid NOT NULL REFERENCES "user" (id) ON DELETE RESTRICT,
    created_at          timestamptz NOT NULL DEFAULT now(),
    updated_at          timestamptz NOT NULL DEFAULT now(),
    deleted_at          timestamptz,
    CONSTRAINT chk_poll_status CHECK (status IN ('DRAFT','OPEN','CLOSED')),
    CONSTRAINT chk_poll_opened CHECK (status = 'DRAFT' OR opened_at IS NOT NULL),
    CONSTRAINT chk_poll_closed CHECK ((status = 'CLOSED') = (closed_at IS NOT NULL))
);
CREATE INDEX idx_poll_status ON poll (status, closes_at) WHERE deleted_at IS NULL;

CREATE TABLE poll_option (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    poll_id     uuid NOT NULL REFERENCES poll (id) ON DELETE RESTRICT,
    position    int NOT NULL,
    label       varchar(120) NOT NULL,
    created_at  timestamptz NOT NULL DEFAULT now(),
    deleted_at  timestamptz,
    CONSTRAINT ux_poll_option_poll UNIQUE (poll_id, id)
);
CREATE UNIQUE INDEX ux_poll_option_position ON poll_option (poll_id, position)
    WHERE deleted_at IS NULL;

-- Voto da unidade. Existe só para impedir repetição e permitir a troca: a troca atualiza a linha,
-- sem histórico, e não há datas aqui para não ligar a escolha a um acesso. Nunca é apagado (sem
-- deleted_at): some junto com a enquete, que é quem tem soft delete.
CREATE TABLE poll_vote (
    id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    poll_id        uuid NOT NULL REFERENCES poll (id) ON DELETE RESTRICT,
    unit_id        uuid NOT NULL REFERENCES unit (id) ON DELETE RESTRICT,
    option_id      uuid NOT NULL,
    voter_user_id  uuid NOT NULL REFERENCES "user" (id) ON DELETE RESTRICT,
    CONSTRAINT fk_poll_vote_option FOREIGN KEY (poll_id, option_id)
        REFERENCES poll_option (poll_id, id) ON DELETE RESTRICT
);
CREATE UNIQUE INDEX ux_poll_vote_unit ON poll_vote (poll_id, unit_id);
COMMENT ON TABLE poll_vote IS 'Voto secreto: nunca expor escolha por unidade ou pessoa.';

-- Permission (26 = próxima livre) e role atribuível pela Gestão de usuários (13 = próxima livre).
-- Só o Administrador (MANAGER) e o Gestor de Enquetes recebem.
INSERT INTO permission (id, code, label) VALUES (26, 'POLL_MANAGE', 'Gerenciar enquetes');

INSERT INTO role (id, name, label, max_holders, assignable)
VALUES (13, 'POLL_MANAGER', 'Gestor de Enquetes', NULL, true);

INSERT INTO role_permission (role_id, permission_id)
SELECT id, 26 FROM role WHERE name IN ('MANAGER', 'POLL_MANAGER');
