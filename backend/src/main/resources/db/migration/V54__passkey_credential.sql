-- flyway:transactional=true

-- Login com biometria (WebAuthn/passkeys). Guarda só a chave PÚBLICA de cada aparelho: a digital
-- ou o rosto nunca saem do aparelho, nem a chave privada. Expand puro.
CREATE TABLE passkey_credential (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    version          bigint NOT NULL DEFAULT 0,
    user_id          uuid NOT NULL REFERENCES "user" (id) ON DELETE RESTRICT,
    -- Identificador público da credencial, em base64url (até 1023 bytes pela especificação).
    credential_id    varchar(1400) NOT NULL,
    public_key_cose  bytea NOT NULL,
    -- Passkeys sincronizadas (iCloud, Google) informam sempre 0.
    signature_count  bigint NOT NULL DEFAULT 0,
    backup_eligible  boolean NOT NULL DEFAULT false,
    backed_up        boolean NOT NULL DEFAULT false,
    device_name      varchar(60) NOT NULL,
    last_used_at     timestamptz,
    created_at       timestamptz NOT NULL DEFAULT now(),
    updated_at       timestamptz NOT NULL DEFAULT now(),
    deleted_at       timestamptz
);
CREATE UNIQUE INDEX ux_passkey_credential_credential_id
    ON passkey_credential (credential_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_passkey_credential_user ON passkey_credential (user_id) WHERE deleted_at IS NULL;
