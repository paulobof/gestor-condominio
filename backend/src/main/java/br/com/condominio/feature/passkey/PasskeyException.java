package br.com.condominio.feature.passkey;

/** Erros do cadastro de biometria. Status HTTP definido em {@code GlobalExceptionHandler}. */
public class PasskeyException extends RuntimeException {

  private final String code;

  public PasskeyException(String code, String message) {
    super(message);
    this.code = code;
  }

  public String getCode() {
    return code;
  }
}
