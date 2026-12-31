package br.com.condominio.feature.nps;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

class NpsRatingTest {

  private static NpsRating at(String instant) {
    return NpsRating.submit(
        NpsArea.CLEANING, UUID.randomUUID(), UUID.randomUUID(), 8, "ok", Instant.parse(instant));
  }

  // São Paulo é UTC-3: 02:59Z ainda é o dia anterior aqui.
  @ParameterizedTest
  @CsvSource({
    "2026-01-15T15:00:00Z, 2026-04-15",
    "2026-01-15T02:59:59Z, 2026-04-14",
    "2026-01-15T03:00:00Z, 2026-04-15",
    "2026-11-30T15:00:00Z, 2027-02-28",
    "2027-11-30T15:00:00Z, 2028-02-29",
  })
  void availableFrom_tresMesesDeCalendarioEmSaoPaulo(String submitted, LocalDate expected) {
    assertThat(at(submitted).availableFrom()).isEqualTo(expected);
  }

  @ParameterizedTest
  @CsvSource({
    "2026-01-15T15:00:01Z, true",
    "2026-04-14T15:00:00Z, true",
    "2026-04-15T02:59:59Z, true",
    "2026-04-15T03:00:00Z, false",
    "2026-07-01T00:00:00Z, false",
  })
  void trava_abreExatamenteAMeiaNoiteDoDiaLiberado(String now, boolean locked) {
    assertThat(at("2026-01-15T15:00:00Z").isLockedAt(Instant.parse(now))).isEqualTo(locked);
  }

  @Test
  void supersede_recusaAntesDaHora() {
    NpsRating r = at("2026-01-15T15:00:00Z");
    assertThatThrownBy(() -> r.supersede(Instant.parse("2026-04-15T02:59:59Z")))
        .isInstanceOf(IllegalStateException.class);
    r.supersede(Instant.parse("2026-04-15T03:00:00Z"));
    assertThat(r.getSupersededAt()).isEqualTo("2026-04-15T03:00:00Z");
  }

  @Test
  void comentarioEmBrancoViraNulo_eOCaractereNuloSai() {
    UUID id = UUID.randomUUID();
    Instant now = Instant.now();
    assertThat(NpsRating.submit(NpsArea.SYNDIC, id, id, 0, "  \n ", now).getComment()).isNull();
    assertThat(NpsRating.submit(NpsArea.SYNDIC, id, id, 0, null, now).getComment()).isNull();
    assertThat(NpsRating.submit(NpsArea.SYNDIC, id, id, 0, " a\0b ", now).getComment())
        .isEqualTo("ab");
  }

  @Test
  void notaForaDaEscalaERecusada_eToStringNaoRevelaNada() {
    UUID id = UUID.randomUUID();
    assertThatThrownBy(() -> NpsRating.submit(NpsArea.SYNDIC, id, id, 11, null, Instant.now()))
        .isInstanceOf(IllegalArgumentException.class);
    assertThatThrownBy(() -> NpsRating.submit(NpsArea.SYNDIC, id, id, -1, null, Instant.now()))
        .isInstanceOf(IllegalArgumentException.class);
    assertThat(NpsRating.submit(NpsArea.SYNDIC, id, id, 7, "segredo", Instant.now()).toString())
        .isEqualTo("NpsRating()");
  }
}
