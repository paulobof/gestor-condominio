package br.com.condominio.feature.nps.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

/** Avaliação de várias áreas num envio só: grava todas ou nenhuma. */
public record NpsBatchRequest(
    @NotEmpty @Size(max = 6) List<@NotNull @Valid NpsRatingRequest> ratings) {

  /** Sem os valores: as notas e os comentários não podem parar num log. */
  @Override
  public String toString() {
    return "NpsBatchRequest";
  }
}
