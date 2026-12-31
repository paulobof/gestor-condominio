package br.com.condominio.feature.complaint;

import br.com.condominio.feature.complaint.dto.ComplaintView;
import br.com.condominio.feature.complaint.notify.ComplaintAuthorNotice.Kind;
import br.com.condominio.feature.complaint.notify.ComplaintAuthorNotifier;
import br.com.condominio.shared.time.Clock;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.function.Consumer;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * A síndica no app ({@code COMPLAINT_RESPOND}): vê só as reclamações ENCAMINHADAS a ela, sem autor
 * (o {@link ComplaintView} não tem autor por construção), e aceita com prazo, reprova, responde e
 * resolve. As ações ficam registradas como dela (não "em nome da síndica").
 */
@Service
@RequiredArgsConstructor
public class SyndicComplaintService {

  private final ComplaintRepository repo;
  private final ComplaintEventWriter events;
  private final ComplaintViewAssembler views;
  private final ComplaintAuthorNotifier authorNotifier;
  private final Clock clock;

  @Transactional(readOnly = true)
  public Page<ComplaintView> forwarded(int page, int size) {
    PageRequest pr =
        PageRequest.of(
            Math.max(page, 0),
            Math.min(Math.max(size, 1), 100),
            Sort.by(Sort.Order.asc("forwardedAt"), Sort.Order.asc("id")));
    Page<Complaint> result =
        repo.findAll(ComplaintSpecs.statusIn(Set.of(ComplaintStatus.FORWARDED)), pr);
    List<ComplaintView> content = views.toViews(result.getContent(), null);
    return new PageImpl<>(content, pr, result.getTotalElements());
  }

  @Transactional(readOnly = true)
  public ComplaintView detail(UUID id) {
    return views.toView(loadForwarded(id), null);
  }

  @Transactional
  public ComplaintView acceptWithDueDate(UUID id, UUID actor, LocalDate due) {
    LocalDate today = LocalDate.ofInstant(clock.now(), ComplaintAdminService.ZONE);
    return act(
        id,
        c -> {
          if (c.setDueDate(actor, due, today, false))
            authorNotifier.notify(c, Kind.DUE_DATE_SET, due.toString());
        });
  }

  @Transactional
  public ComplaintView disapprove(UUID id, UUID actor, String reason) {
    return act(
        id,
        c -> {
          c.disapprove(actor, reason, false);
          authorNotifier.notify(c, Kind.DISAPPROVED, c.getDisapprovalReason());
        });
  }

  @Transactional
  public ComplaintView respond(UUID id, UUID actor, String text) {
    return act(id, c -> c.updateSyndicResponse(actor, text, clock.now(), false));
  }

  @Transactional
  public ComplaintView resolve(UUID id, UUID actor, String note) {
    return act(
        id,
        c -> {
          c.resolve(actor, note, clock.now(), false);
          authorNotifier.notify(c, Kind.RESOLVED, c.getResolutionNote());
        });
  }

  private ComplaintView act(UUID id, Consumer<Complaint> action) {
    Complaint c = loadForwarded(id);
    action.accept(c);
    events.flush(c);
    return views.toView(c, null);
  }

  private Complaint loadForwarded(UUID id) {
    return requireForwarded(repo.findById(id));
  }

  /** Fora de ENCAMINHADA a síndica não enxerga: 404, sem revelar que existe. */
  static Complaint requireForwarded(Optional<Complaint> found) {
    return found
        .filter(c -> c.getStatus() == ComplaintStatus.FORWARDED)
        .orElseThrow(ComplaintService::notFound);
  }
}
