package br.com.condominio.feature.poll;

import br.com.condominio.feature.poll.dto.PollAdminRow;
import br.com.condominio.feature.poll.dto.PollAdminView;
import br.com.condominio.feature.poll.dto.PollRequest;
import br.com.condominio.shared.time.Clock;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Gestão das enquetes (permission {@code POLL_MANAGE}, checada no controller). Enquanto a votação
 * corre, a gestão só sabe quantas unidades votaram; os totais aparecem no encerramento, junto com
 * os moradores. Não avisa ninguém por WhatsApp ou e-mail (por isso não usa o ActivityNotifier).
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class PollAdminService {

  private final PollRepository polls;
  private final PollResults results;
  private final Clock clock;

  @Transactional
  public Page<PollAdminRow> list(Pageable pageable) {
    polls.closeExpired(clock.now());
    Page<Poll> page = polls.findAllByOrderByCreatedAtDescIdAsc(pageable);
    Map<UUID, Long> turnout = results.turnout(page.getContent().stream().map(Poll::getId).toList());
    return page.map(
        p ->
            new PollAdminRow(
                p.getId(),
                p.getTitle(),
                p.getStatus(),
                p.getCreatedAt(),
                p.getClosesAt(),
                p.getClosedAt(),
                turnout.getOrDefault(p.getId(), 0L)));
  }

  @Transactional
  public PollAdminView get(UUID id) {
    polls.closeExpired(clock.now());
    return view(polls.findById(id).orElseThrow(PollException::notFound));
  }

  @Transactional
  public PollAdminView create(UUID actorId, PollRequest r) {
    Poll poll =
        polls.save(
            Poll.draft(
                actorId, r.title(), r.description(), r.options(), r.closesAt(), clock.now()));
    log.info("poll.created pollId={} actor={}", poll.getId(), actorId);
    return view(poll);
  }

  @Transactional
  public PollAdminView update(UUID actorId, UUID id, PollRequest r) {
    Poll poll = lock(id);
    poll.edit(r.title(), r.description(), r.options(), r.closesAt(), clock.now());
    polls.flush(); // grava as opções novas para a resposta já trazer os ids
    log.info("poll.updated pollId={} actor={}", id, actorId);
    return view(poll);
  }

  @Transactional
  public PollAdminView open(UUID actorId, UUID id) {
    Poll poll = lock(id);
    poll.open(clock.now());
    log.info("poll.opened pollId={} actor={}", id, actorId);
    return view(poll);
  }

  @Transactional
  public PollAdminView extend(UUID actorId, UUID id, Instant closesAt) {
    Poll poll = lock(id);
    poll.extendUntil(closesAt, clock.now());
    log.info("poll.extended pollId={} actor={}", id, actorId);
    return view(poll);
  }

  @Transactional
  public PollAdminView close(UUID actorId, UUID id) {
    Poll poll = lock(id);
    poll.close(clock.now());
    polls.flush(); // a consulta de totais só responde por enquete já gravada como encerrada
    log.info("poll.closed pollId={} actor={}", id, actorId);
    return view(poll);
  }

  @Transactional
  public void delete(UUID actorId, UUID id) {
    polls.delete(lock(id));
    log.info("poll.deleted pollId={} actor={}", id, actorId);
  }

  private Poll lock(UUID id) {
    return polls.findForManagement(id).orElseThrow(PollException::notFound);
  }

  private PollAdminView view(Poll p) {
    return new PollAdminView(
        p.getId(),
        p.getTitle(),
        p.getDescription(),
        p.getStatus(),
        p.getCreatedAt(),
        p.getClosesAt(),
        p.getOpenedAt(),
        p.getClosedAt(),
        results.options(p),
        results.turnout(p.getId()));
  }
}
