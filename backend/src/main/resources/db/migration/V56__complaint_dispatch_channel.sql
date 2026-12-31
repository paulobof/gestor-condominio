-- flyway:transactional=true

-- Por qual canal a gestão levou a reclamação à síndica (EMAIL, WHATSAPP ou OTHER). Expand puro:
-- colunas nulas, o código anterior continua funcionando. Nulo = registrado antes desta versão.
ALTER TABLE complaint_event ADD COLUMN channel varchar(20);
ALTER TABLE complaint_batch ADD COLUMN channel varchar(20);
