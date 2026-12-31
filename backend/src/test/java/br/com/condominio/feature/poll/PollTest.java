package br.com.condominio.feature.poll;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import java.util.stream.IntStream;
import org.assertj.core.api.ThrowableAssert.ThrowingCallable;
import org.hibernate.annotations.SQLDelete;
import org.hibernate.annotations.SQLRestriction;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

class PollTest {

  private static final Instant NOW = Instant.parse("2027-01-10T12:00:00Z");
  private static final Instant DEADLINE = NOW.plus(Duration.ofDays(3));

  private static Poll draft(String... options) {
    return Poll.draft(UUID.randomUUID(), " Cor da fachada ", " ", List.of(options), DEADLINE, NOW);
  }

  private static Poll opened() {
    Poll p = draft("Azul", "Verde");
    p.getOptions().forEach(o -> ReflectionTestUtils.setField(o, "id", UUID.randomUUID()));
    p.open(NOW);
    return p;
  }

  private static void assertCode(ThrowingCallable call, String code) {
    assertThatThrownBy(call)
        .isInstanceOf(PollException.class)
        .hasFieldOrPropertyWithValue("code", code);
  }

  @Test
  void rascunho_aparaTextosEGuardaAsOpcoesNaOrdem() {
    Poll p = draft(" Azul ", "Verde");
    assertThat(p.getStatus()).isEqualTo(PollStatus.DRAFT);
    assertThat(p.getTitle()).isEqualTo("Cor da fachada");
    assertThat(p.getDescription()).isNull();
    assertThat(p.getOptions()).extracting(PollOption::getLabel).containsExactly("Azul", "Verde");
  }

  @Test
  void opcoes_de2a10_semRepeticaoNemVazio() {
    assertCode(() -> draft("Só uma"), "INVALID_OPTIONS");
    assertCode(() -> draft("Azul", "azul "), "INVALID_OPTIONS");
    assertCode(() -> draft("Azul", "  "), "INVALID_OPTIONS");
    String[] eleven = IntStream.range(0, 11).mapToObj(i -> "Opção " + i).toArray(String[]::new);
    assertCode(() -> draft(eleven), "INVALID_OPTIONS");
  }

  @Test
  void editarRascunho_reaproveitaLinhas_eTiraASobraSemApagar() {
    Poll p = draft("Azul", "Verde", "Branco");
    PollOption third = p.getOptions().get(2);
    p.edit("Novo", "Texto", List.of("Cinza", "Bege"), DEADLINE, NOW);
    assertThat(p.getOptions()).extracting(PollOption::getLabel).containsExactly("Cinza", "Bege");
    assertThat(third.getDeletedAt()).isEqualTo(NOW);
  }

  @Test
  void prazoNoPassado_naoSalvaNemAbre() {
    assertCode(
        () -> Poll.draft(UUID.randomUUID(), "T", null, List.of("A", "B"), NOW, NOW),
        "INVALID_DEADLINE");
    assertCode(() -> draft("A", "B").open(DEADLINE), "INVALID_DEADLINE");
  }

  @Test
  void aberta_naoEditaNemReabre() {
    Poll p = opened();
    assertCode(() -> p.edit("X", null, List.of("A", "B"), DEADLINE, NOW), "INVALID_STATE");
    assertCode(() -> p.open(NOW), "INVALID_STATE");
  }

  @Test
  void prazo_soAdia_eNuncaDepoisDeVencidoOuEncerrado() {
    Poll p = opened();
    assertCode(() -> p.extendUntil(DEADLINE, NOW), "INVALID_DEADLINE");
    p.extendUntil(DEADLINE.plusSeconds(60), NOW);
    assertThat(p.getClosesAt()).isEqualTo(DEADLINE.plusSeconds(60));

    // Vencida, o resultado já é público: reabrir viraria consulta de parcial.
    Instant later = DEADLINE.plus(Duration.ofDays(9));
    assertCode(() -> p.extendUntil(later, DEADLINE.plusSeconds(60)), "POLL_CLOSED");
    p.close(NOW);
    assertCode(() -> p.extendUntil(later, NOW), "POLL_CLOSED");
    assertCode(() -> p.close(NOW), "POLL_CLOSED");
  }

  @Test
  void votar_ateUmInstanteAntesDoPrazo_eSoEmOpcaoDaEnquete() {
    Poll p = opened();
    UUID option = p.getOptions().get(0).getId();
    assertThat(p.votableOption(option, DEADLINE.minusMillis(1)).getLabel()).isEqualTo("Azul");
    assertCode(() -> p.votableOption(option, DEADLINE), "POLL_CLOSED");
    assertCode(() -> p.votableOption(UUID.randomUUID(), NOW), "INVALID_OPTION");
  }

  @Test
  void rascunho_naoExisteParaQuemVota() {
    assertCode(() -> draft("A", "B").votableOption(UUID.randomUUID(), NOW), "NOT_FOUND");
  }

  @Test
  void entidades_temSoftDelete_eOVotoNaoExpoeNada() {
    for (Class<?> type : List.of(Poll.class, PollOption.class)) {
      assertThat(type.getAnnotation(SQLDelete.class)).as(type.getSimpleName()).isNotNull();
      assertThat(type.getAnnotation(SQLRestriction.class).value()).isEqualTo("deleted_at IS NULL");
    }
    assertThat(PollVote.class.getDeclaredMethods())
        .filteredOn(m -> !m.isSynthetic() && !m.getName().startsWith("$"))
        .isEmpty();
  }
}
