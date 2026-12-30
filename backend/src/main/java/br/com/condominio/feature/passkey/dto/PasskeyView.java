package br.com.condominio.feature.passkey.dto;

import br.com.condominio.feature.passkey.PasskeyCredential;
import java.time.Instant;
import java.util.UUID;

public record PasskeyView(UUID id, String deviceName, Instant createdAt, Instant lastUsedAt) {

  public static PasskeyView from(PasskeyCredential c) {
    return new PasskeyView(c.getId(), c.getDeviceName(), c.getCreatedAt(), c.getLastUsedAt());
  }
}
