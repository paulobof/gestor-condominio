package br.com.condominio.feature.nps.dto;

import br.com.condominio.feature.nps.NpsArea;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** Nota de uma área. A área vai no corpo, e não no endereço, para não aparecer em log de acesso. */
public record NpsRatingRequest(
    @NotNull NpsArea area,
    @NotNull @Min(0) @Max(10) Integer score,
    @Size(max = 500) String comment) {

  /** Sem os valores: a nota e o comentário não podem parar num log. */
  @Override
  public String toString() {
    return "NpsRatingRequest";
  }
}
