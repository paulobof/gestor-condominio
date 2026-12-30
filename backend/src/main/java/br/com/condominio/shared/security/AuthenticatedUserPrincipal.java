package br.com.condominio.shared.security;

import java.util.List;
import java.util.UUID;

public record AuthenticatedUserPrincipal(
    UUID userId,
    String displayName,
    List<String> roles,
    List<String> authorities,
    UUID unitId,
    boolean isUnitMaster,
    UUID sessionId) {

  /** Sem sessão identificada (tokens emitidos antes do claim {@code sid}). */
  public AuthenticatedUserPrincipal(
      UUID userId,
      String displayName,
      List<String> roles,
      List<String> authorities,
      UUID unitId,
      boolean isUnitMaster) {
    this(userId, displayName, roles, authorities, unitId, isUnitMaster, null);
  }
}
