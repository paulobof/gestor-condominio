package br.com.condominio.feature.nps.dto;

import br.com.condominio.feature.nps.NpsArea;
import java.util.List;

/**
 * Resultado de uma área. {@code result} é nulo e {@code quarters} vazio enquanto há poucas
 * avaliações, sem dizer quantas são.
 */
public record NpsAreaResultView(NpsArea area, Result result, List<QuarterResult> quarters) {

  public record Result(int nps, int total, int promoters, int passives, int detractors) {}

  public record QuarterResult(int year, int quarter, int nps, int total) {}
}
