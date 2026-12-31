package br.com.condominio.feature.nps;

import static org.assertj.core.api.Assertions.assertThat;

import br.com.condominio.feature.nps.PublishedNps.Quarter;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

class PublishedNpsTest {

  private static final Instant Q1 = Instant.parse("2026-02-10T12:00:00Z");
  private static final Instant Q2 = Instant.parse("2026-05-20T12:00:00Z");

  private final List<NpsRating> sent = new ArrayList<>();

  private UUID rate(UUID unit, int score, Instant base) {
    sent.add(
        NpsRating.submit(
            NpsArea.CLEANING, unit, null, score, null, base.plus(Duration.ofMinutes(sent.size()))));
    return unit;
  }

  private UUID rate(int score) {
    return rate(UUID.randomUUID(), score, Q1);
  }

  private PublishedNps published() {
    return new PublishedNps(sent);
  }

  @ParameterizedTest
  @CsvSource({
    "0, DETRACTOR",
    "6, DETRACTOR",
    "7, PASSIVE",
    "8, PASSIVE",
    "9, PROMOTER",
    "10, PROMOTER"
  })
  void grupoDaNota(int score, NpsGroup group) {
    assertThat(NpsGroup.of(score)).isEqualTo(group);
  }

  @ParameterizedTest
  @CsvSource({
    "3, 0, 0, 100",
    "0, 0, 3, -100",
    "0, 3, 0, 0",
    "1, 1, 1, 0",
    "2, 1, 0, 67",
    "0, 1, 2, -67",
    "5, 3, 2, 30",
  })
  void nps_promotoresMenosDetratores(int promoters, int passives, int detractors, int nps) {
    assertThat(new NpsTally(promoters, passives, detractors).nps()).isEqualTo(nps);
  }

  @Test
  void comMenosDeTresUnidadesNaoHaResultadoNemHistoricoNemComentarios() {
    rate(10);
    rate(0);
    assertThat(published().current()).isEmpty();
    assertThat(published().byQuarter()).isEmpty();
    assertThat(published().ratings()).isEmpty();
  }

  @Test
  void tresAvaliacoesDeDuasUnidadesNaoBastam() {
    UUID a = rate(10);
    rate(10);
    rate(a, 0, Q2);
    assertThat(published().current()).isEmpty();
    assertThat(published().ratings()).isEmpty();
  }

  @Test
  void aTerceiraUnidadeLiberaOResultado() {
    rate(10);
    rate(8);
    rate(3);
    assertThat(published().current()).contains(new NpsTally(1, 1, 1));
  }

  @Test
  void votoNovoSoEntraJuntoComOutrosDois() {
    rate(10);
    rate(8);
    rate(3);
    NpsTally before = published().current().orElseThrow();
    rate(0);
    assertThat(published().current()).contains(before);
    rate(0);
    assertThat(published().current()).contains(before);
    assertThat(published().ratings()).hasSize(3);
    rate(9);
    assertThat(published().current()).contains(new NpsTally(2, 1, 3));
    assertThat(published().ratings()).hasSize(6);
  }

  @Test
  void valeSoAMaisRecenteDeCadaUnidade_eOHistoricoGuardaAEvolucao() {
    UUID a = rate(0);
    UUID b = rate(0);
    UUID c = rate(0);
    rate(a, 10, Q2);
    rate(b, 9, Q2);
    rate(c, 7, Q2);

    assertThat(published().current()).contains(new NpsTally(2, 1, 0));
    assertThat(published().byQuarter())
        .containsExactly(
            Map.entry(new Quarter(2026, 1), new NpsTally(0, 0, 3)),
            Map.entry(new Quarter(2026, 2), new NpsTally(2, 1, 0)));
  }

  @Test
  void trimestreComPoucasAvaliacoesNovasNaoAparece() {
    rate(10);
    rate(10);
    rate(10);
    rate(UUID.randomUUID(), 0, Q2);
    rate(UUID.randomUUID(), 0, Q2);
    assertThat(published().byQuarter()).containsOnlyKeys(new Quarter(2026, 1));
    assertThat(published().current()).contains(new NpsTally(3, 0, 0));
  }

  @Test
  void trimestreSegueOHorarioDeSaoPaulo() {
    assertThat(Quarter.of(Instant.parse("2026-04-01T02:59:59Z"))).isEqualTo(new Quarter(2026, 1));
    assertThat(Quarter.of(Instant.parse("2026-04-01T03:00:00Z"))).isEqualTo(new Quarter(2026, 2));
    assertThat(Quarter.of(Instant.parse("2027-01-01T02:00:00Z"))).isEqualTo(new Quarter(2026, 4));
  }
}
