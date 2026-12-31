package br.com.condominio.feature.complaint;

import br.com.condominio.feature.complaint.catalog.CatalogIndex;
import br.com.condominio.feature.complaint.catalog.ComplaintCatalogService;
import br.com.condominio.feature.complaint.dto.ComplaintPhotoView;
import br.com.condominio.feature.complaint.dto.ComplaintProgress;
import br.com.condominio.feature.complaint.dto.ComplaintView;
import java.util.*;
import java.util.function.Function;
import java.util.function.Predicate;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

/**
 * Monta {@link ComplaintView} em lote: por página, as queries do catálogo, 1 de fotos e 1 de
 * etapas.
 */
@Component
@RequiredArgsConstructor
public class ComplaintViewAssembler {

  private final ComplaintCatalogService catalog;
  private final ComplaintPhotoRepository photos;
  private final ComplaintEventRepository events;

  /** {@code viewerId} nulo = gestão (vê a avaliação e o histórico; nunca é "minha"). */
  public ComplaintView toView(Complaint c, UUID viewerId) {
    return toViews(List.of(c), viewerId).get(0);
  }

  public List<ComplaintView> toViews(List<Complaint> list, UUID viewerId) {
    return assemble(
        list,
        c -> viewerId != null && c.isAuthor(viewerId),
        c -> viewerId == null || c.isAuthor(viewerId),
        c -> viewerId == null || c.isAuthor(viewerId));
  }

  /** Síndica: sem motivo de reabertura nem data da última cobrança. */
  public ComplaintView toSyndicView(Complaint c) {
    return toSyndicViews(List.of(c)).get(0);
  }

  public List<ComplaintView> toSyndicViews(List<Complaint> list) {
    return assemble(list, c -> false, c -> true, c -> false);
  }

  private List<ComplaintView> assemble(
      List<Complaint> list,
      Predicate<Complaint> mine,
      Predicate<Complaint> includeRating,
      Predicate<Complaint> includeHistory) {
    if (list.isEmpty()) return List.of();
    CatalogIndex idx =
        catalog.index(
            collect(list, Complaint::getTypeId),
            collect(list, Complaint::getSubtypeId),
            collect(list, Complaint::getLocationId));
    Set<UUID> ids = collect(list, Complaint::getId);
    Map<UUID, List<ComplaintPhotoView>> photosById =
        photos.findByComplaintIdInOrderByOrdering(ids).stream()
            .collect(
                Collectors.groupingBy(
                    ComplaintPhoto::getComplaintId,
                    Collectors.mapping(ComplaintPhotoView::of, Collectors.toList())));
    Map<UUID, List<ComplaintStageEvent>> stagesById =
        events.findStages(ids).stream()
            .collect(Collectors.groupingBy(ComplaintStageEvent::complaintId));
    return list.stream()
        .map(
            c ->
                ComplaintView.of(
                    c,
                    idx,
                    photosById.getOrDefault(c.getId(), List.of()),
                    ComplaintProgress.of(stagesById.getOrDefault(c.getId(), List.of())),
                    mine.test(c),
                    includeRating.test(c),
                    includeHistory.test(c)))
        .toList();
  }

  private static Set<UUID> collect(List<Complaint> list, Function<Complaint, UUID> f) {
    return list.stream().map(f).collect(Collectors.toSet());
  }
}
