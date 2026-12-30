package br.com.condominio.feature.auth;

/**
 * O token acabou de ser trocado por outra aba ou requisição do mesmo navegador. Não é reuso
 * malicioso: a sessão segue de pé e o cliente pode repetir uma vez, já com o cookie novo.
 */
public class RefreshTokenRotatedException extends SecurityException {

  public RefreshTokenRotatedException() {
    super("Refresh token just rotated");
  }
}
