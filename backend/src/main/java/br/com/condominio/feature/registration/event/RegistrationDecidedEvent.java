package br.com.condominio.feature.registration.event;

import java.util.UUID;

/**
 * O cadastro pendente de um morador foi aprovado ou recusado (pelo master da unidade ou pelo
 * admin). Dispara o aviso por WhatsApp ao próprio morador (AFTER_COMMIT, ver {@code
 * RegistrationDecidedEventListener}). Só leva o id: telefone e nome são lidos no listener, para não
 * circular PII em eventos.
 *
 * @param userId morador cujo cadastro foi decidido
 * @param decision aprovado ou recusado
 * @param reason motivo da recusa (pode ser nulo/vazio; sempre nulo quando aprovado)
 */
public record RegistrationDecidedEvent(UUID userId, Decision decision, String reason) {

  public enum Decision {
    APPROVED,
    REJECTED
  }

  public static RegistrationDecidedEvent approved(UUID userId) {
    return new RegistrationDecidedEvent(userId, Decision.APPROVED, null);
  }

  public static RegistrationDecidedEvent rejected(UUID userId, String reason) {
    return new RegistrationDecidedEvent(userId, Decision.REJECTED, reason);
  }
}
