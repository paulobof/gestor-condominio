-- flyway:transactional=true

-- Início da sessão (a mesma em todas as rotações da família): base do teto absoluto de validade.
-- NULL = sessão aberta antes deste recurso; passa a contar da primeira renovação.
-- Expand puro: o código anterior continua inserindo NULL.
ALTER TABLE refresh_token ADD COLUMN session_started_at timestamptz;
