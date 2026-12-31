package br.com.condominio.feature.nps.dto;

import br.com.condominio.feature.nps.NpsArea;
import java.time.LocalDate;
import java.util.List;

/** Situação da unidade de quem está logado. Sem unidade, {@code areas} vem vazia. */
public record MyNpsView(boolean hasUnit, List<AreaStatus> areas) {

  /**
   * @param availableFrom quando a unidade pode avaliar de novo; nulo se nunca avaliou
   * @param mine a avaliação em vigor, só se foi a própria pessoa que a escreveu
   */
  public record AreaStatus(
      NpsArea area, boolean canRate, LocalDate availableFrom, OwnRating mine) {}

  public record OwnRating(int score, String comment) {}
}
