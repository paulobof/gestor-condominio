package br.com.condominio.feature.nps;

/** Grupo da nota no NPS: detrator (0 a 6), neutro (7 e 8) ou promotor (9 e 10). */
public enum NpsGroup {
  PROMOTER,
  PASSIVE,
  DETRACTOR;

  public static NpsGroup of(int score) {
    if (score >= 9) {
      return PROMOTER;
    }
    return score >= 7 ? PASSIVE : DETRACTOR;
  }
}
