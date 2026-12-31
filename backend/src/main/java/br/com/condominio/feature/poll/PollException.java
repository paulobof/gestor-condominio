package br.com.condominio.feature.poll;

import lombok.Getter;

/**
 * Erros das enquetes, mapeados em {@code GlobalExceptionHandler}. A mensagem nunca cita a escolha
 * de voto de ninguém.
 */
@Getter
public class PollException extends RuntimeException {

  private final String code;

  public PollException(String code, String message) {
    super(message);
    this.code = code;
  }

  static PollException notFound() {
    return new PollException("NOT_FOUND", "Enquete não encontrada.");
  }

  static PollException closed() {
    return new PollException("POLL_CLOSED", "Esta enquete já foi encerrada.");
  }

  static PollException invalidState(String message) {
    return new PollException("INVALID_STATE", message);
  }
}
