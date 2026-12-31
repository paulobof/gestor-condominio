package br.com.condominio.feature.complaint;

import br.com.condominio.feature.complaint.catalog.ComplaintCatalogService;
import br.com.condominio.feature.complaint.dto.ComplaintPhotoView;
import br.com.condominio.storage.FileStorage;
import br.com.condominio.storage.MagicBytesValidator;
import br.com.condominio.storage.MinioProperties;
import br.com.condominio.storage.StoredPhoto;
import java.io.IOException;
import java.io.InputStream;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

@Service
@RequiredArgsConstructor
@Slf4j
public class ComplaintPhotoService {

  static final long MAX_PHOTO_BYTES = 1_048_576L;
  static final int MAX_PHOTOS = 3;

  private final ComplaintRepository repo;
  private final ComplaintPhotoRepository photoRepo;
  private final FileStorage storage;
  private final MagicBytesValidator magicBytes;
  private final MinioProperties props;
  private final ComplaintEventWriter events;
  private final ComplaintPhotoPersister persister;
  private final ComplaintCatalogService catalog;

  /**
   * NÃO transacional: o upload pro MinIO acontece fora de transação (CLAUDE.md). A checagem aqui é
   * só para falhar cedo (sem subir arquivo à toa); a regra vale de verdade no {@link
   * ComplaintPhotoPersister}, que reconfere o limite com a reclamação travada. Se a gravação no
   * banco falhar depois do upload, o objeto é apagado do MinIO (compensação) para não ficar órfão.
   */
  public ComplaintPhotoView addPhoto(UUID id, UUID actor, MultipartFile file) {
    Complaint c = load(id);
    c.requirePhotoEditableBy(actor);
    if (photoRepo.countByComplaintId(id) >= MAX_PHOTOS) {
      throw photoLimit();
    }
    if (file.getSize() > MAX_PHOTO_BYTES) {
      throw new ComplaintException("PHOTO_TOO_LARGE", "Foto deve ter no máximo 1MB.");
    }
    String mime;
    try (InputStream in = file.getInputStream()) {
      mime = magicBytes.detect(in);
    } catch (IOException e) {
      throw new ComplaintException("PHOTO_READ_FAILED", "Falha ao ler a imagem.");
    }
    if (!magicBytes.isAcceptedForPhoto(mime)) {
      throw new ComplaintException("PHOTO_TYPE_INVALID", "Aceitamos JPG, PNG ou WEBP.");
    }
    String objectKey;
    try (InputStream in = file.getInputStream()) {
      objectKey = storage.upload(props.getBucketComplaints(), in, file.getSize(), mime);
    } catch (IOException e) {
      throw new ComplaintException("PHOTO_UPLOAD_FAILED", "Falha ao enviar a imagem.");
    }
    try {
      return ComplaintPhotoView.of(persister.attach(id, actor, objectKey, mime, file.getSize()));
    } catch (RuntimeException e) {
      deleteOrphan(objectKey);
      throw e;
    }
  }

  static ComplaintException photoLimit() {
    return new ComplaintException("PHOTO_LIMIT", "Máximo de 3 fotos por reclamação.");
  }

  /** Best-effort: falha ao apagar não mascara o erro original. */
  private void deleteOrphan(String objectKey) {
    try {
      storage.delete(props.getBucketComplaints(), objectKey);
    } catch (RuntimeException ex) {
      log.warn("complaint.photo.orphan_delete_failed key={} reason={}", objectKey, ex.getMessage());
    }
  }

  @Transactional
  public void removePhoto(UUID id, UUID photoId, UUID actor) {
    Complaint c = load(id);
    c.requirePhotoEditableBy(actor);
    ComplaintPhoto p =
        photoRepo.findByIdAndComplaintId(photoId, id).orElseThrow(this::photoNotFound);
    photoRepo.delete(p);
    events.record(
        id, new ComplaintChange(ComplaintEventKind.PHOTO_REMOVED, actor, photoId.toString(), null));
  }

  /** Fora de transação: não segura conexão do banco enquanto lê o arquivo do MinIO. */
  public StoredPhoto photo(UUID id, UUID photoId, UUID actor, UUID unitId, boolean canManage) {
    ComplaintService.requireVisible(
        repo.findById(id), actor, unitId, canManage, catalog::isShownOnBoard);
    return read(id, photoId);
  }

  /** Foto na tela da síndica: mesma regra da reclamação lá (só enquanto encaminhada). */
  public StoredPhoto photoForSyndic(UUID id, UUID photoId) {
    SyndicComplaintService.requireForwarded(repo.findById(id));
    return read(id, photoId);
  }

  private StoredPhoto read(UUID id, UUID photoId) {
    ComplaintPhoto p =
        photoRepo.findByIdAndComplaintId(photoId, id).orElseThrow(this::photoNotFound);
    return new StoredPhoto(
        storage.getObject(props.getBucketComplaints(), p.getObjectKey()), p.getContentType());
  }

  private Complaint load(UUID id) {
    return repo.findById(id).orElseThrow(ComplaintService::notFound);
  }

  private ComplaintException photoNotFound() {
    return new ComplaintException("NOT_FOUND", "Foto não encontrada.");
  }
}
