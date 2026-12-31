package br.com.condominio.feature.nps;

/** Áreas avaliadas, na ordem em que aparecem na tela. */
public enum NpsArea {
  CONCIERGE("Portaria"),
  CLEANING("Limpeza"),
  MAINTENANCE("Manutenção"),
  ADMINISTRATION("Administrativo"),
  COUNCIL("Conselho"),
  SYNDIC("Síndica");

  private final String label;

  NpsArea(String label) {
    this.label = label;
  }

  /** Nome em português, para as mensagens de erro. */
  public String label() {
    return label;
  }
}
