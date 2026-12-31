package br.com.condominio.feature.poll;

import br.com.condominio.feature.poll.PollVoteRepository.OptionTally;
import br.com.condominio.feature.poll.PollVoteRepository.Turnout;
import br.com.condominio.feature.poll.dto.PollOptionView;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

/** Único lugar que lê totais. Enquete não encerrada sai sem voto nenhum por opção. */
@Component
@RequiredArgsConstructor
class PollResults {

  private final PollVoteRepository votes;

  /** Usa a situação gravada (e não o relógio): é ela que garante que os votos já terminaram. */
  List<PollOptionView> options(Poll poll) {
    if (poll.getStatus() != PollStatus.CLOSED) {
      return poll.getOptions().stream()
          .map(o -> new PollOptionView(o.getId(), o.getLabel(), null, null))
          .toList();
    }
    Map<UUID, Long> tally =
        votes.tallyOfClosed(poll.getId()).stream()
            .collect(Collectors.toMap(OptionTally::getOptionId, OptionTally::getVotes));
    long total = tally.values().stream().mapToLong(Long::longValue).sum();
    return poll.getOptions().stream()
        .map(
            o -> {
              long n = tally.getOrDefault(o.getId(), 0L);
              return new PollOptionView(o.getId(), o.getLabel(), n, percent(n, total));
            })
        .toList();
  }

  /** Unidades que votaram, por enquete (ausente = nenhuma). */
  Map<UUID, Long> turnout(Collection<UUID> pollIds) {
    if (pollIds.isEmpty()) {
      return Map.of();
    }
    return votes.turnout(pollIds).stream()
        .collect(Collectors.toMap(Turnout::getPollId, Turnout::getUnits));
  }

  long turnout(UUID pollId) {
    return turnout(List.of(pollId)).getOrDefault(pollId, 0L);
  }

  /** Uma casa decimal. */
  static double percent(long votes, long total) {
    return total == 0 ? 0 : Math.round(votes * 1000.0 / total) / 10.0;
  }
}
