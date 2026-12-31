package br.com.condominio.feature.poll;

import br.com.condominio.feature.poll.PollVoteRepository.UnitParticipation;
import br.com.condominio.feature.poll.dto.ParticipationView;
import br.com.condominio.feature.poll.dto.PollSummaryView;
import br.com.condominio.feature.poll.dto.PollView;
import br.com.condominio.feature.user.User;
import br.com.condominio.feature.user.UserRepository;
import br.com.condominio.feature.user.UserStatus;
import br.com.condominio.shared.time.Clock;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Enquetes para o morador: listar, ver e votar. O voto é da unidade e é secreto: nada aqui registra
 * log, evento ou auditoria do voto, e a unidade vem do banco (não do token, que pode estar velho).
 */
@Service
@RequiredArgsConstructor
public class PollService {

  private final PollRepository polls;
  private final PollVoteRepository votes;
  private final PollResults results;
  private final UserRepository users;
  private final Clock clock;

  @Transactional
  public Page<PollSummaryView> list(UUID userId, Pageable pageable) {
    polls.closeExpired(clock.now());
    UUID unitId = votingUnit(userId);
    Page<Poll> page = polls.findPublished(pageable);
    Map<UUID, UUID> voterByPoll =
        voterByPoll(unitId, page.getContent().stream().map(Poll::getId).toList());
    return page.map(
        p ->
            new PollSummaryView(
                p.getId(),
                p.getTitle(),
                p.getDescription(),
                p.getStatus(),
                p.getClosesAt(),
                p.getClosedAt(),
                participation(unitId, userId, voterByPoll.get(p.getId()))));
  }

  @Transactional
  public PollView get(UUID userId, UUID pollId) {
    polls.closeExpired(clock.now());
    Poll poll = polls.findById(pollId).orElseThrow(PollException::notFound);
    if (poll.getStatus() == PollStatus.DRAFT) {
      throw PollException.notFound();
    }
    return view(poll, userId, votingUnit(userId));
  }

  /**
   * Registra ou troca o voto da unidade. O prazo é conferido depois de obter a trava da enquete,
   * que impede encerrar no meio; a repetição é barrada pelo índice único (enquete, unidade).
   */
  @Transactional
  public PollView vote(UUID userId, UUID pollId, UUID optionId, boolean replace) {
    UUID unitId = votingUnit(userId);
    Poll poll = polls.findForVoting(pollId).orElseThrow(PollException::notFound);
    UUID chosen = poll.votableOption(optionId, clock.now()).getId();
    if (unitId == null) {
      throw new PollException(
          "NOT_ELIGIBLE", "Só moradores com cadastro ligado a uma unidade podem votar.");
    }
    boolean first = votes.insertIfAbsent(pollId, unitId, chosen, userId) == 1;
    if (!first) {
      if (!replace) {
        throw new PollException(
            "UNIT_ALREADY_VOTED",
            "Sua unidade já votou nesta enquete. Se quiser, você pode trocar o voto.");
      }
      votes.replace(pollId, unitId, chosen, userId);
    }
    return view(poll, userId, unitId);
  }

  private PollView view(Poll poll, UUID userId, UUID unitId) {
    UUID voter = voterByPoll(unitId, List.of(poll.getId())).get(poll.getId());
    ParticipationView participation = participation(unitId, userId, voter);
    return new PollView(
        poll.getId(),
        poll.getTitle(),
        poll.getDescription(),
        poll.getStatus(),
        poll.getClosesAt(),
        poll.getClosedAt(),
        results.options(poll),
        poll.getStatus() == PollStatus.CLOSED ? results.turnout(poll.getId()) : null,
        participation,
        participation.votedByMe()
            ? votes.ownChoice(poll.getId(), unitId, userId).orElse(null)
            : null);
  }

  /** Unidade pela qual a pessoa vota; {@code null} se a conta não está ativa ou não tem unidade. */
  private UUID votingUnit(UUID userId) {
    return users
        .findById(userId)
        .filter(u -> u.getStatus() == UserStatus.ACTIVE)
        .map(User::getUnitId)
        .orElse(null);
  }

  private Map<UUID, UUID> voterByPoll(UUID unitId, List<UUID> pollIds) {
    if (unitId == null || pollIds.isEmpty()) {
      return Map.of();
    }
    return votes.participation(unitId, pollIds).stream()
        .collect(Collectors.toMap(UnitParticipation::getPollId, UnitParticipation::getVoterUserId));
  }

  private static ParticipationView participation(UUID unitId, UUID userId, UUID voter) {
    return new ParticipationView(unitId != null, voter != null, userId.equals(voter));
  }
}
