package br.com.condominio.feature.auth;

/**
 * Login com a senha certa de um cadastro que ainda não pode entrar. Só é lançada <b>depois</b> que
 * a senha confere: assim quem não sabe a senha não descobre se o e-mail existe nem em que pé está o
 * cadastro (continua recebendo o 401 genérico).
 */
public class AccountNotActiveException extends RuntimeException {

  private final String code;
  private final String reason;

  private AccountNotActiveException(String code, String message, String reason) {
    super(message);
    this.code = code;
    this.reason = reason;
  }

  /** Cadastro esperando a aprovação do responsável pela unidade (ou da administração). */
  public static AccountNotActiveException pending() {
    return new AccountNotActiveException(
        "ACCOUNT_PENDING",
        "Seu cadastro ainda está aguardando aprovação do responsável pela unidade.",
        null);
  }

  /** Cadastro recusado; {@code reason} é o motivo escrito por quem recusou (pode ser vazio). */
  public static AccountNotActiveException rejected(String reason) {
    String clean = reason == null || reason.isBlank() ? null : reason.strip();
    String message =
        clean == null
            ? "Seu cadastro não foi aprovado."
            : "Seu cadastro não foi aprovado. Motivo: " + clean;
    return new AccountNotActiveException("ACCOUNT_REJECTED", message, clean);
  }

  public String getCode() {
    return code;
  }

  public String getReason() {
    return reason;
  }
}
