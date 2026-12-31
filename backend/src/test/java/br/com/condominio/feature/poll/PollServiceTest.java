package br.com.condominio.feature.poll;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import br.com.condominio.feature.poll.PollVoteRepository.OptionTally;
import br.com.condominio.feature.poll.PollVoteRepository.UnitParticipation;
import br.com.condominio.feature.poll.dto.PollOptionView;
import br.com.condominio.feature.poll.dto.PollView;
import br.com.condominio.feature.user.User;
import br.com.condominio.feature.user.UserRepository;
import br.com.condominio.shared.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

/** Regras do voto sem banco. As corridas de verdade estão em {@link PollPostgresTest}. */
class PollServiceTest {

  private static final Instant NOW = Instant.parse("2027-01-10T12:00:00Z");

  private final PollRepository polls = mock(PollRepository.class);
  private final PollVoteRepository votes = mock(PollVoteRepository.class);
  private final UserRepository users = mock(UserRepository.class);
  private final Clock clock = mock(Clock.class);
  private final PollService service =
      new PollService(polls, votes, new PollResults(votes), users, clock);

  private final UUID pollId = UUID.randomUUID();
  private final UUID unit = UUID.randomUUID();
  private final UUID me = UUID.randomUUID();
  private final UUID neighbor = UUID.randomUUID();
  private Poll poll;
  private UUID option;

  @BeforeEach
  void setUp() {
    poll =
        Poll.draft(
            UUID.randomUUID(), "T", null, List.of("A", "B"), NOW.plus(Duration.ofDays(1)), NOW);
    ReflectionTestUtils.setField(poll, "id", pollId);
    poll.getOptions().forEach(o -> ReflectionTestUtils.setField(o, "id", UUID.randomUUID()));
    poll.open(NOW);
    option = poll.getOptions().get(0).getId();
    when(clock.now()).thenReturn(NOW);
    when(polls.findForVoting(pollId)).thenReturn(Optional.of(poll));
    when(polls.findById(pollId)).thenReturn(Optional.of(poll));
    resident(unit);
  }

  private User resident(UUID unitId) {
    User u = User.newActiveByAdmin(unitId, "Pessoa Fictícia", null, "x", (short) 1);
    when(users.findById(me)).thenReturn(Optional.of(u));
    return u;
  }

  private void votedBy(UUID voter) {
    UnitParticipation p = mock(UnitParticipation.class);
    when(p.getPollId()).thenReturn(pollId);
    when(p.getVoterUserId()).thenReturn(voter);
    when(votes.participation(unit, List.of(pollId))).thenReturn(List.of(p));
  }

  private void assertRefused(String code, boolean replace) {
    assertThatThrownBy(() -> service.vote(me, pollId, option, replace))
        .isInstanceOf(PollException.class)
        .hasFieldOrPropertyWithValue("code", code);
  }

  @Test
  void semUnidade_ouContaInativa_naoVota_masVe() {
    resident(null);
    assertRefused("NOT_ELIGIBLE", false);
    resident(unit).disable();
    assertRefused("NOT_ELIGIBLE", false);
    verify(votes, never()).insertIfAbsent(any(), any(), any(), any());

    assertThat(service.get(me, pollId).participation().canVote()).isFalse();
  }

  @Test
  void unidadeJaVotou_semPedirTroca_eRecusado_eOVotoFica() {
    when(votes.insertIfAbsent(pollId, unit, option, me)).thenReturn(0);
    assertRefused("UNIT_ALREADY_VOTED", false);
    verify(votes, never()).replace(any(), any(), any(), any());
  }

  @Test
  void troca_atualizaOVoto() {
    when(votes.insertIfAbsent(pollId, unit, option, me)).thenReturn(0);
    votedBy(me);
    when(votes.ownChoice(pollId, unit, me)).thenReturn(Optional.of(option));
    PollView v = service.vote(me, pollId, option, true);
    verify(votes).replace(pollId, unit, option, me);
    assertThat(v.myOptionId()).isEqualTo(option);
  }

  @Test
  void votoAposOPrazo_eRecusado() {
    when(clock.now()).thenReturn(poll.getClosesAt());
    assertRefused("POLL_CLOSED", false);
    verify(votes, never()).insertIfAbsent(any(), any(), any(), any());
  }

  @Test
  void outroMoradorDaUnidade_sabeQueJaVotou_masNaoAEscolha() {
    votedBy(neighbor);
    PollView v = service.get(me, pollId);
    assertThat(v.participation().unitVoted()).isTrue();
    assertThat(v.participation().votedByMe()).isFalse();
    assertThat(v.myOptionId()).isNull();
    verify(votes, never()).ownChoice(any(), any(), any());
  }

  @Test
  void aberta_naoTrazTotais_nemConsulta() {
    PollView v = service.get(me, pollId);
    assertThat(v.participatingUnits()).isNull();
    assertThat(v.options()).allMatch(o -> o.votes() == null && o.percent() == null);
    verify(votes, never()).tallyOfClosed(any());
    verify(votes, never()).turnout(any());
  }

  @Test
  void encerrada_trazVotosEPercentual() {
    poll.close(NOW);
    OptionTally t = mock(OptionTally.class);
    when(t.getOptionId()).thenReturn(option);
    when(t.getVotes()).thenReturn(3L);
    when(votes.tallyOfClosed(pollId)).thenReturn(List.of(t));
    assertThat(service.get(me, pollId).options())
        .extracting(PollOptionView::votes, PollOptionView::percent)
        .containsExactly(
            org.assertj.core.groups.Tuple.tuple(3L, 100.0),
            org.assertj.core.groups.Tuple.tuple(0L, 0.0));
  }

  @Test
  void percentual_umaCasa_eSemVotosEhZero() {
    assertThat(PollResults.percent(1, 3)).isEqualTo(33.3);
    assertThat(PollResults.percent(0, 0)).isZero();
  }

  @Test
  void rascunho_eInvisivelParaMorador() {
    when(polls.findById(pollId))
        .thenReturn(
            Optional.of(Poll.draft(me, "T", null, List.of("A", "B"), NOW.plusSeconds(60), NOW)));
    assertThatThrownBy(() -> service.get(me, pollId))
        .hasFieldOrPropertyWithValue("code", "NOT_FOUND");
  }
}
