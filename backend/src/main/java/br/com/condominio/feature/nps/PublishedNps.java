package br.com.condominio.feature.nps;

import java.time.Instant;
import java.time.YearMonth;
import java.time.temporal.IsoFields;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.TreeMap;
import java.util.UUID;

/**
 * O que pode ser mostrado de uma área sem revelar a nota de ninguém.
 *
 * <p>As avaliações são divulgadas em lotes de {@value #BATCH}, na ordem de envio: quem olha o
 * resultado antes e depois vê sempre a soma de um lote inteiro, nunca a mudança causada por uma
 * unidade. Um resultado só existe com ao menos {@value #MIN_UNITS} unidades. O histórico guarda,
 * por trimestre, o último resultado que já tinha sido divulgado nele, então não traz informação
 * nova nem permite descobrir uma nota por subtração.
 */
final class PublishedNps {

  static final int MIN_UNITS = 3;
  static final int BATCH = 3;

  /** Trimestre do calendário (America/Sao_Paulo). */
  record Quarter(int year, int quarter) implements Comparable<Quarter> {
    static Quarter of(Instant at) {
      YearMonth month = YearMonth.from(at.atZone(NpsRating.ZONE));
      return new Quarter(month.getYear(), month.get(IsoFields.QUARTER_OF_YEAR));
    }

    @Override
    public int compareTo(Quarter o) {
      return year != o.year ? Integer.compare(year, o.year) : Integer.compare(quarter, o.quarter);
    }
  }

  private final Map<Quarter, NpsTally> byQuarter = new TreeMap<>();
  private final List<NpsRating> ratings;
  private NpsTally current;

  /**
   * @param inOrder todas as avaliações da área, inclusive as substituídas, em ordem de envio
   */
  PublishedNps(List<NpsRating> inOrder) {
    Map<UUID, NpsGroup> latestByUnit = new HashMap<>();
    int published = 0;
    for (int i = 1; i <= inOrder.size(); i++) {
      NpsRating r = inOrder.get(i - 1);
      latestByUnit.put(r.getUnitId(), NpsGroup.of(r.getScore()));
      if (i % BATCH == 0 && latestByUnit.size() >= MIN_UNITS) {
        current = NpsTally.of(latestByUnit.values());
        byQuarter.put(Quarter.of(r.getSubmittedAt()), current);
        published = i;
      }
    }
    ratings = new ArrayList<>(inOrder.subList(0, published));
  }

  /** Vazio enquanto há poucas avaliações. */
  Optional<NpsTally> current() {
    return Optional.ofNullable(current);
  }

  Map<Quarter, NpsTally> byQuarter() {
    return byQuarter;
  }

  /** Avaliações dos lotes já divulgados: só delas saem os comentários. */
  List<NpsRating> ratings() {
    return ratings;
  }
}
