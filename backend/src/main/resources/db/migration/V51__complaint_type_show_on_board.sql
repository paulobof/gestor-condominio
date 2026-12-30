-- flyway:transactional=true

-- Reclamações: o tipo do catálogo decide se as reclamações dele aparecem no mural do prédio.
-- Default true (tudo continua como estava). O tipo "Convivência" do seed (V41) passa a não ir ao
-- mural (barulho, uso indevido etc. expõem vizinhos). O seed não tem código/slug estável, então
-- ele é identificado pelo nome, sem diferenciar maiúsculas. A gestão muda isso depois pela tela
-- do catálogo. Expand puro: coluna nova com default + UPDATE de dado.
ALTER TABLE complaint_type ADD COLUMN show_on_board boolean NOT NULL DEFAULT true;

UPDATE complaint_type
   SET show_on_board = false
 WHERE lower(name) = 'convivência'
   AND deleted_at IS NULL;
