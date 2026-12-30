package br.com.condominio.feature.auth;

/**
 * Token já trocado voltou a ser usado: indício de cópia. A família inteira foi revogada, e quem
 * abre a transação precisa declarar {@code dontRollbackOn} desta exceção: sem isso o rollback
 * desfaz a revogação.
 */
public class RefreshTokenReusedException extends SecurityException {

  public RefreshTokenReusedException() {
    super("Refresh token replay detected");
  }
}
