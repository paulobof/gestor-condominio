package br.com.condominio.feature.complaint.dto;

import br.com.condominio.feature.complaint.Complaint;
import br.com.condominio.feature.complaint.ComplaintStatus;
import br.com.condominio.feature.complaint.catalog.CatalogIndex;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Reclamação como o morador vê (própria, da unidade ou no mural), e também a base das views da
 * gestão e da síndica. Não tem autor nem unidade por construção: nenhum campo aqui pode identificar
 * quem abriu. {@code mine}: o leitor é o autor (só ele edita, cancela, reabre e avalia). A
 * avaliação ({@code rating*}) só vem para o autor e para a gestão/síndica, nunca para vizinhos. O
 * motivo da reabertura e a última cobrança (histórico interno) só vão para o autor e a gestão. As
 * datas das etapas ({@code progress}) vão para todos.
 */
public record ComplaintView(
    UUID id,
    Long code,
    UUID typeId,
    String typeName,
    UUID subtypeId,
    String subtypeName,
    UUID locationId,
    String locationName,
    String locationDetail,
    String description,
    ComplaintStatus status,
    LocalDate dueDate,
    String rejectionReason,
    String disapprovalReason,
    String reopenReason,
    String resolutionNote,
    String syndicResponse,
    Instant syndicResponseAt,
    Instant createdAt,
    Instant forwardedAt,
    Instant resolvedAt,
    Instant lastChargedAt,
    Integer ratingScore,
    String ratingComment,
    boolean editable,
    boolean mine,
    List<ComplaintPhotoView> photos,
    ComplaintProgress progress) {

  public static ComplaintView of(
      Complaint c,
      CatalogIndex idx,
      List<ComplaintPhotoView> photos,
      ComplaintProgress progress,
      boolean mine,
      boolean includeRating,
      boolean includeHistory) {
    return new ComplaintView(
        c.getId(),
        c.getCode(),
        c.getTypeId(),
        idx.typeName(c.getTypeId()),
        c.getSubtypeId(),
        idx.subtypeName(c.getSubtypeId()),
        c.getLocationId(),
        idx.locationName(c.getLocationId()),
        c.getLocationDetail(),
        c.getDescription(),
        c.getStatus(),
        c.getDueDate(),
        c.getRejectionReason(),
        c.getDisapprovalReason(),
        includeHistory ? c.getReopenReason() : null,
        c.getResolutionNote(),
        c.getSyndicResponse(),
        c.getSyndicResponseAt(),
        c.getCreatedAt(),
        c.getForwardedAt(),
        c.getResolvedAt(),
        includeHistory ? c.getLastChargedAt() : null,
        includeRating && c.getRatingScore() != null ? c.getRatingScore().intValue() : null,
        includeRating ? c.getRatingComment() : null,
        mine && c.getStatus() == ComplaintStatus.OPEN,
        mine,
        photos,
        progress);
  }
}
