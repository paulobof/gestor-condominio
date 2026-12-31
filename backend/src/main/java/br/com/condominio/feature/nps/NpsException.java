package br.com.condominio.feature.nps;

/**
 * Erros da avaliação NPS mapeados em {@code GlobalExceptionHandler}: NO_UNIT → 403, LOCKED → 409,
 * DUPLICATE_AREA → 400.
 */
public class NpsException extends RuntimeException {
  private final String code;

  public NpsException(String code, String message) {
    super(message);
    this.code = code;
  }

  public String getCode() {
    return code;
  }
}
