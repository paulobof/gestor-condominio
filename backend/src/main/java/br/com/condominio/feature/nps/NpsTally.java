package br.com.condominio.feature.nps;

import java.util.Collection;

/** Contagem de avaliações por grupo e o NPS que sai dela. */
public record NpsTally(int promoters, int passives, int detractors) {

  static NpsTally of(Collection<NpsGroup> groups) {
    int promoters = 0;
    int passives = 0;
    int detractors = 0;
    for (NpsGroup g : groups) {
      switch (g) {
        case PROMOTER -> promoters++;
        case PASSIVE -> passives++;
        case DETRACTOR -> detractors++;
      }
    }
    return new NpsTally(promoters, passives, detractors);
  }

  public int total() {
    return promoters + passives + detractors;
  }

  /** % de promotores menos % de detratores, de -100 a 100, arredondado uma vez só. */
  public int nps() {
    return (int) Math.round(100.0 * (promoters - detractors) / total());
  }
}
