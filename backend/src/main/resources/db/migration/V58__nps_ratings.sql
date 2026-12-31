-- flyway:transactional=true

-- Avaliação NPS: uma nota de 0 a 10 por unidade em cada área, com comentário opcional, alterável só
-- depois de 3 meses. Expand puro (tabela nova e INSERTs): o código anterior continua funcionando.
--
-- Sigilo: guarda só o necessário para a trava (unidade, área e data) e para a pessoa rever a própria
-- avaliação (autor, apagado quando a conta é anonimizada). Sem created_by/updated_by nem log de escolha.
CREATE TABLE nps_rating (
    id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    version        bigint NOT NULL DEFAULT 0,
    area           varchar(20) NOT NULL,
    unit_id        uuid NOT NULL REFERENCES unit (id) ON DELETE RESTRICT,
    author_user_id uuid REFERENCES "user" (id) ON DELETE RESTRICT,
    score          smallint NOT NULL,
    comment        varchar(500),
    submitted_at   timestamptz NOT NULL,
    -- Preenchido quando a unidade avalia a área de novo: a anterior fica no histórico.
    superseded_at  timestamptz,
    deleted_at     timestamptz,
    CONSTRAINT chk_nps_rating_area CHECK (area IN
        ('CONCIERGE','CLEANING','MAINTENANCE','ADMINISTRATION','COUNCIL','SYNDIC')),
    CONSTRAINT chk_nps_rating_score CHECK (score BETWEEN 0 AND 10)
);

-- No máximo uma avaliação em vigor por unidade e área.
CREATE UNIQUE INDEX ux_nps_rating_current ON nps_rating (unit_id, area)
    WHERE superseded_at IS NULL AND deleted_at IS NULL;
CREATE INDEX ix_nps_rating_area_submitted ON nps_rating (area, submitted_at);
CREATE INDEX ix_nps_rating_author ON nps_rating (author_user_id);

-- Ler os comentários (sem autor nem unidade). Síndico e conselho ficam de fora: são avaliados.
INSERT INTO permission (id, code, label)
VALUES (27, 'NPS_COMMENT_VIEW', 'Ver comentários das avaliações');

INSERT INTO role (id, name, label, max_holders, assignable)
VALUES (14, 'NPS_MANAGER', 'Gestor de Avaliações', NULL, true);

INSERT INTO role_permission (role_id, permission_id)
SELECT r.id, 27 FROM role r WHERE r.name IN ('MANAGER', 'NPS_MANAGER');
