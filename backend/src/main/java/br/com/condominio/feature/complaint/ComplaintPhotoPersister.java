package br.com.condominio.feature.complaint;

import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Parte transacional de "adicionar foto", separada do {@link ComplaintPhotoService} para que o
 * upload no MinIO fique fora da transação (CLAUDE.md) e o proxy do {@code @Transactional} valha.
 *
 * <p>Trava a reclamação ({@code FOR UPDATE}) e só então reconfere autor/status e o limite de fotos:
 * dois uploads paralelos não passam juntos da 3ª foto.
 */
@Component
@RequiredArgsConstructor
public class ComplaintPhotoPersister {

  private final ComplaintRepository repo;
  private final ComplaintPhotoRepository photoRepo;
  private final ComplaintEventWriter events;

  @Transactional
  public ComplaintPhoto attach(
      UUID complaintId, UUID actor, String objectKey, String contentType, long sizeBytes) {
    Complaint c = repo.findByIdForUpdate(complaintId).orElseThrow(ComplaintService::notFound);
    c.requirePhotoEditableBy(actor);
    if (photoRepo.countByComplaintId(complaintId) >= ComplaintPhotoService.MAX_PHOTOS) {
      throw ComplaintPhotoService.photoLimit();
    }
    int ordering = photoRepo.maxOrdering(complaintId) + 1;
    ComplaintPhoto saved =
        photoRepo.saveAndFlush(
            ComplaintPhoto.create(complaintId, objectKey, contentType, sizeBytes, ordering));
    events.record(
        complaintId,
        new ComplaintChange(ComplaintEventKind.PHOTO_ADDED, actor, null, saved.getId().toString()));
    return saved;
  }
}
