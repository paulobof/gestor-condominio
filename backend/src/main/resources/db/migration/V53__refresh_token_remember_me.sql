-- flyway:transactional=true

-- "Permanecer conectado": a escolha fica junto do refresh token e é copiada a cada rotação; é ela
-- que define a validade no servidor e se o cookie é persistente.
--   true  = marcou        (validade longa, cookie persistente)
--   false = não marcou    (validade curta, cookie de sessão)
--   NULL  = sessão aberta antes deste recurso: segue como era (persistente, APP_JWT_REFRESH_TTL)
-- Expand puro: sem default de propósito, para o código anterior continuar inserindo NULL.
ALTER TABLE refresh_token ADD COLUMN remember_me boolean;
