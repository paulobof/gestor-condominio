package br.com.condominio.feature.complaint;

import br.com.condominio.feature.activity.ActivityAction;
import br.com.condominio.feature.activity.ActivityNotifier;
import br.com.condominio.feature.complaint.catalog.ComplaintCatalogService;
import br.com.condominio.feature.complaint.dto.ComplaintView;
import br.com.condominio.feature.complaint.notify.ComplaintAuthorNotice;
import br.com.condominio.feature.complaint.notify.ComplaintAuthorNotifier;
import br.com.condominio.shared.time.Clock;
import br.com.condominio.shared.web.FrontendLinks;
import java.time.Duration;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.function.Predicate;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.*;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class ComplaintService {

  private final ComplaintRepository repo;
  private final ComplaintCatalogService catalog;
  private final ComplaintEventWriter events;
  private final ComplaintViewAssembler views;
  private final ComplaintPhotoRepository photos;
  private final ComplaintProperties props;
  private final Clock clock;
  private final ActivityNotifier activity;
  private final FrontendLinks links;
  private final ComplaintAuthorNotifier authorNotifier;

  /** saveAndFlush: o {@code code} vem da sequence no INSERT e precisa estar na resposta. */
  @Transactional
  public ComplaintView create(UUID userId, UUID unitId, ComplaintFields f) {
    if (unitId == null) {
      throw new ComplaintException(
          "NO_UNIT", "Só moradores com unidade podem registrar reclamações.");
    }
    requireBelowDailyLimit(userId);
    catalog.requireUsable(f.typeId(), f.subtypeId(), f.locationId(), Set.of());
    Complaint c = repo.saveAndFlush(Complaint.create(userId, unitId, f));
    events.flush(c);
    ComplaintView view = views.toView(c, userId);
    alertManagement(view);
    authorNotifier.notify(c, ComplaintAuthorNotice.Kind.RECEIVED);
    return view;
  }

  /**
   * Aviso no grupo da gestão (after-commit, via {@link ActivityNotifier}). Só código, tipo/subtipo
   * e local do catálogo: nada de descrição, complemento, autor ou unidade.
   */
  private void alertManagement(ComplaintView v) {
    String label =
        "#" + v.code() + " · " + v.typeName() + " / " + v.subtypeName() + " · " + v.locationName();
    activity.notify(
        ActivityAction.CREATED, "Reclamação", label, null, links.adminComplaint(v.id()));
  }

  /**
   * Anti-abuso: no máximo {@code app.complaints.max-per-day} aberturas em 24h por usuário. Dois
   * envios simultâneos no limite podem passar juntos (sem lock); aceitável para este fim.
   */
  private void requireBelowDailyLimit(UUID userId) {
    int max = props.getMaxPerDay();
    long recent =
        repo.countCreatedSinceIncludingCancelled(userId, clock.now().minus(Duration.ofHours(24)));
    if (recent >= max) {
      throw new ComplaintException(
          "DAILY_LIMIT",
          "Você já registrou "
              + max
              + " reclamações nas últimas 24 horas. Tente novamente mais tarde.");
    }
  }

  @Transactional(readOnly = true)
  public List<ComplaintView> mine(UUID userId) {
    return views.toViews(repo.findByAuthorUserIdOrderByCreatedAtDesc(userId), userId);
  }

  /** "Da minha unidade": reclamações de todos os moradores da unidade, qualquer status. */
  @Transactional(readOnly = true)
  public List<ComplaintView> unit(UUID userId, UUID unitId) {
    if (unitId == null) {
      throw new ComplaintException("NO_UNIT", "Só moradores com unidade veem as da unidade.");
    }
    return views.toViews(repo.findByAuthorUnitIdOrderByCreatedAtDesc(unitId), userId);
  }

  /** Só o autor reabre (resolvida, reprovada ou recusada); volta para a triagem. */
  @Transactional
  public ComplaintView reopen(UUID id, UUID userId, String reason) {
    Complaint c = load(id);
    c.reopen(userId, reason);
    events.flush(c);
    ComplaintView view = views.toView(c, userId);
    activity.notify(
        ActivityAction.UPDATED,
        "Reclamação reaberta",
        "#" + view.code(),
        null,
        links.adminComplaint(view.id()));
    return view;
  }

  /** Só o autor avalia, depois de resolvida; editável. */
  @Transactional
  public ComplaintView rate(UUID id, UUID userId, int score, String comment) {
    Complaint c = load(id);
    c.rate(userId, score, comment, clock.now());
    events.flush(c);
    return views.toView(c, userId);
  }

  /**
   * Mural: o que a gestão aceitou ({@link Complaint#BOARD_STATUSES}). Ordenar por status ASC dá
   * FORWARDED, READY, RESOLVED (resolvidas por último) porque a ordem alfabética coincide com a
   * desejada; se um status novo entrar no mural, trocar por CASE numa query explícita. As aceitas
   * ainda não têm {@code forwardedAt}: entre elas vale a mais recente.
   */
  @Transactional(readOnly = true)
  public Page<ComplaintView> board(
      UUID viewerId,
      UUID unitId,
      boolean canManage,
      UUID typeId,
      UUID locationId,
      ComplaintStatus status,
      int page,
      int size) {
    if (unitId == null && !canManage) {
      throw new ComplaintException("NO_UNIT", "O mural é exclusivo para moradores.");
    }
    if (status != null && !Complaint.BOARD_STATUSES.contains(status)) {
      throw new ComplaintException("INVALID_INPUT", "Filtro de status inválido para o mural.");
    }
    Specification<Complaint> spec =
        Specification.where(
                ComplaintSpecs.statusIn(status == null ? Complaint.BOARD_STATUSES : Set.of(status)))
            .and(ComplaintSpecs.typeShownOnBoard())
            .and(ComplaintSpecs.typeIs(typeId))
            .and(ComplaintSpecs.locationIs(locationId));
    PageRequest pr =
        PageRequest.of(
            Math.max(page, 0),
            Math.min(Math.max(size, 1), 100),
            Sort.by(
                Sort.Order.asc("status"),
                Sort.Order.desc("forwardedAt"),
                Sort.Order.desc("createdAt"),
                Sort.Order.asc("id")));
    Page<Complaint> result = repo.findAll(spec, pr);
    List<ComplaintView> content = views.toViews(result.getContent(), viewerId);
    return new PageImpl<>(content, pr, result.getTotalElements());
  }

  @Transactional(readOnly = true)
  public ComplaintView get(UUID id, UUID userId, UUID unitId, boolean canManage) {
    Complaint c =
        requireVisible(repo.findById(id), userId, unitId, canManage, catalog::isShownOnBoard);
    return views.toView(c, userId);
  }

  @Transactional
  public ComplaintView update(UUID id, UUID userId, ComplaintFields f) {
    Complaint c = load(id);
    if (!c.isAuthor(userId)) throw notFound();
    catalog.requireUsable(f.typeId(), f.subtypeId(), f.locationId(), c.usedCatalogIds());
    c.editByAuthor(userId, f);
    events.flush(c);
    return views.toView(c, userId);
  }

  /**
   * Soft delete da reclamação e das linhas de foto (mesmo padrão de classificados: o arquivo fica
   * no MinIO). Trava a reclamação para não correr com uma foto sendo anexada.
   */
  @Transactional
  public void cancel(UUID id, UUID userId) {
    Complaint c = repo.findByIdForUpdate(id).orElseThrow(ComplaintService::notFound);
    c.cancelByAuthor(userId);
    events.flush(c);
    photos.findByComplaintIdOrderByOrdering(id).forEach(photos::delete);
    repo.delete(c);
  }

  /**
   * Mesma regra do mural: sem unidade (e sem ser autor/gestor) → 403 NO_UNIT, decidido sem olhar se
   * o chamado existe, para não vazar existência; com unidade, chamado fora do mural → 404.
   */
  static Complaint requireVisible(
      Optional<Complaint> found,
      UUID userId,
      UUID unitId,
      boolean canManage,
      Predicate<UUID> typeShownOnBoard) {
    Complaint c = found.orElse(null);
    if (c != null
        && c.isVisibleTo(userId, unitId, canManage, typeShownOnBoard.test(c.getTypeId()))) {
      return c;
    }
    if (unitId == null && !canManage) {
      throw new ComplaintException("NO_UNIT", "O mural é exclusivo para moradores.");
    }
    throw notFound();
  }

  Complaint load(UUID id) {
    return repo.findById(id).orElseThrow(ComplaintService::notFound);
  }

  static ComplaintException notFound() {
    return new ComplaintException("NOT_FOUND", "Reclamação não encontrada.");
  }
}
