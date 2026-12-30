package br.com.condominio.feature.complaint.syndic;

/**
 * Para onde vão as mensagens à síndica. {@code USER}: a usuária ativa com a role Síndico e telefone
 * (usa o app, então a mensagem leva o link da tela dela). {@code SETTING}: o número configurado
 * pela gestão ("WhatsApp da síndica"), para quando ela não usa o app. {@code NONE}: nenhum dos
 * dois.
 */
public record SyndicContact(Source source, String phone) {

  public enum Source {
    USER,
    SETTING,
    NONE
  }

  public static SyndicContact none() {
    return new SyndicContact(Source.NONE, null);
  }

  public boolean available() {
    return source != Source.NONE;
  }

  /** Telefone mascarado para a tela (só os 4 últimos dígitos). */
  public String masked() {
    if (phone == null) return null;
    String d = phone.replaceAll("\\D", "");
    return d.length() <= 4 ? "****" : "••••" + d.substring(d.length() - 4);
  }
}
