package br.com.condominio.feature.nps;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import br.com.condominio.feature.nps.dto.MyNpsView;
import br.com.condominio.feature.nps.dto.NpsCommentView;
import br.com.condominio.feature.nps.dto.NpsRatingRequest;
import br.com.condominio.feature.user.User;
import br.com.condominio.feature.user.UserRepository;
import br.com.condominio.feature.user.UserStatus;
import br.com.condominio.shared.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.IntStream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class NpsServiceTest {

  private static final Instant SENT = Instant.parse("2026-01-15T15:00:00Z");
  private static final UUID UNIT = UUID.randomUUID();
  private static final UUID ANA = UUID.randomUUID();
  private static final UUID BIA = UUID.randomUUID();

  private final NpsRatingRepository repo = mock(NpsRatingRepository.class);
  private final UserRepository users = mock(UserRepository.class);
  private final Clock clock = mock(Clock.class);
  private final NpsService service = new NpsService(repo, users, clock);

  @BeforeEach
  void setUp() {
    resident(ANA, UNIT, UserStatus.ACTIVE);
    resident(BIA, UNIT, UserStatus.ACTIVE);
    when(clock.now()).thenReturn(SENT);
    when(repo.saveAndFlush(any())).thenAnswer(i -> i.getArgument(0));
    when(repo.findByUnitIdAndAreaAndSupersededAtIsNull(any(), any())).thenReturn(Optional.empty());
  }

  private void resident(UUID id, UUID unit, UserStatus status) {
    User u = mock(User.class);
    when(u.getUnitId()).thenReturn(unit);
    when(u.getStatus()).thenReturn(status);
    when(users.findById(id)).thenReturn(Optional.of(u));
  }

  private static NpsRatingRequest request(int score) {
    return new NpsRatingRequest(NpsArea.CLEANING, score, " Bom ");
  }

  private NpsRating given(UUID author, int score) {
    NpsRating r = NpsRating.submit(NpsArea.CLEANING, UNIT, author, score, "Bom", SENT);
    when(repo.findByUnitIdAndAreaAndSupersededAtIsNull(UNIT, NpsArea.CLEANING))
        .thenReturn(Optional.of(r));
    when(repo.findByUnitIdAndSupersededAtIsNull(UNIT)).thenReturn(List.of(r));
    return r;
  }

  private static MyNpsView.AreaStatus cleaning(MyNpsView v) {
    return v.areas().stream().filter(a -> a.area() == NpsArea.CLEANING).findFirst().orElseThrow();
  }

  @Test
  void primeiraAvaliacao_eGravadaETravaPorTresMeses() {
    MyNpsView.AreaStatus s = service.submit(ANA, request(9));

    assertThat(s)
        .isEqualTo(
            new MyNpsView.AreaStatus(
                NpsArea.CLEANING,
                false,
                LocalDate.of(2026, 4, 15),
                new MyNpsView.OwnRating(9, "Bom")));
    var order = inOrder(repo);
    order.verify(repo).lockArea(NpsArea.CLEANING.ordinal());
    order.verify(repo).findByUnitIdAndAreaAndSupersededAtIsNull(UNIT, NpsArea.CLEANING);
    order.verify(repo).saveAndFlush(any());
  }

  @Test
  void antesDosTresMeses_nemOAutorNemOutroMoradorDaUnidadeAlteram() {
    given(ANA, 2);
    when(clock.now()).thenReturn(Instant.parse("2026-04-15T02:59:59Z"));

    for (UUID who : List.of(ANA, BIA)) {
      assertThatThrownBy(() -> service.submit(who, request(10)))
          .isInstanceOf(NpsException.class)
          .hasMessage(
              "Sua unidade já avaliou esta área. Será possível alterar a partir de 15/04/2026.")
          .extracting("code")
          .isEqualTo("LOCKED");
    }
    verify(repo, never()).saveAndFlush(any());
  }

  @Test
  void noDiaLiberado_aNovaAvaliacaoSubstituiSemApagar() {
    NpsRating old = given(ANA, 2);
    Instant opens = Instant.parse("2026-04-15T03:00:00Z");
    when(clock.now()).thenReturn(opens);

    MyNpsView.AreaStatus s = service.submit(BIA, request(10));

    assertThat(old.getSupersededAt()).isEqualTo(opens);
    assertThat(old.getDeletedAt()).isNull();
    assertThat(s.mine().score()).isEqualTo(10);
    assertThat(s.availableFrom()).isEqualTo("2026-07-15");
  }

  @Test
  void semUnidadeOuSemContaAtiva_naoAvalia() {
    UUID admin = UUID.randomUUID();
    UUID pending = UUID.randomUUID();
    resident(admin, null, UserStatus.ACTIVE);
    resident(pending, UNIT, UserStatus.PENDING_APPROVAL);

    for (UUID who : List.of(admin, pending, UUID.randomUUID())) {
      assertThatThrownBy(() -> service.submit(who, request(10)))
          .extracting("code")
          .isEqualTo("NO_UNIT");
      assertThat(service.mine(who)).isEqualTo(new MyNpsView(false, List.of()));
    }
    verify(repo, never()).saveAndFlush(any());
  }

  @Test
  void mine_oAutorVeASua_eOOutroMoradorSoADataLiberada() {
    given(ANA, 3);

    MyNpsView.AreaStatus bia = cleaning(service.mine(BIA));

    assertThat(cleaning(service.mine(ANA)).mine()).isEqualTo(new MyNpsView.OwnRating(3, "Bom"));
    assertThat(bia.mine()).isNull();
    assertThat(bia.canRate()).isFalse();
    assertThat(bia.availableFrom()).isEqualTo("2026-04-15");
    assertThat(service.mine(BIA).areas()).hasSize(6);
  }

  @Test
  void comments_soDosLotesDivulgados_emOrdemQueNaoContaOEnvio() {
    String[] texts = {"Zebra", null, "Abacate", "Pendente"};
    int[] scores = {10, 8, 2, 0};
    List<NpsRating> sent =
        IntStream.range(0, 4)
            .mapToObj(
                i ->
                    NpsRating.submit(
                        NpsArea.SYNDIC,
                        UUID.randomUUID(),
                        ANA,
                        scores[i],
                        texts[i],
                        SENT.plusSeconds(i)))
            .toList();
    when(repo.findAllByOrderBySubmittedAtAscIdAsc()).thenReturn(sent);

    assertThat(service.comments())
        .containsExactly(
            new NpsCommentView(NpsArea.SYNDIC, "2026-01", NpsGroup.DETRACTOR, "Abacate"),
            new NpsCommentView(NpsArea.SYNDIC, "2026-01", NpsGroup.PROMOTER, "Zebra"));
  }

  @Test
  void results_trazAsSeisAreas_eNadaSobreAsQueTemPoucasAvaliacoes() {
    when(repo.findAllByOrderBySubmittedAtAscIdAsc())
        .thenReturn(List.of(NpsRating.submit(NpsArea.SYNDIC, UNIT, ANA, 0, "Ruim", SENT)));

    assertThat(service.results())
        .hasSize(6)
        .allSatisfy(
            r -> {
              assertThat(r.result()).isNull();
              assertThat(r.quarters()).isEmpty();
            });
  }
}
