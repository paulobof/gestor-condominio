package br.com.condominio.feature.complaint;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import br.com.condominio.feature.complaint.catalog.ComplaintCatalogService;
import br.com.condominio.storage.FileStorage;
import br.com.condominio.storage.MagicBytesValidator;
import br.com.condominio.storage.MinioProperties;
import br.com.condominio.storage.StoredPhoto;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.util.ReflectionTestUtils;

class ComplaintPhotoServiceTest {

  private static final byte[] BYTES = {1, 2, 3};

  private ComplaintRepository repo;
  private ComplaintPhotoRepository photoRepo;
  private FileStorage storage;
  private MagicBytesValidator magicBytes;
  private ComplaintEventWriter events;
  private ComplaintPhotoService service;
  private ComplaintCatalogService catalog = mock(ComplaintCatalogService.class);

  private final UUID author = UUID.randomUUID();
  private Complaint complaint;

  @BeforeEach
  void setUp() {
    repo = mock(ComplaintRepository.class);
    photoRepo = mock(ComplaintPhotoRepository.class);
    storage = mock(FileStorage.class);
    magicBytes = mock(MagicBytesValidator.class);
    events = mock(ComplaintEventWriter.class);
    service =
        new ComplaintPhotoService(
            repo,
            photoRepo,
            storage,
            magicBytes,
            new MinioProperties(),
            events,
            new ComplaintPhotoPersister(repo, photoRepo, events),
            catalog);
    when(catalog.isShownOnBoard(any())).thenReturn(true);

    complaint =
        Complaint.create(
            author,
            UUID.randomUUID(),
            new ComplaintFields(
                UUID.randomUUID(),
                UUID.randomUUID(),
                UUID.randomUUID(),
                null,
                "Lâmpada queimada na G1"));
    ReflectionTestUtils.setField(complaint, "id", UUID.randomUUID());
    when(repo.findById(complaint.getId())).thenReturn(Optional.of(complaint));
    when(repo.findByIdForUpdate(complaint.getId())).thenReturn(Optional.of(complaint));
    when(magicBytes.detect(any())).thenReturn("image/jpeg");
    when(magicBytes.isAcceptedForPhoto("image/jpeg")).thenReturn(true);
    when(storage.upload(eq("complaints"), any(), anyLong(), eq("image/jpeg"))).thenReturn("k1");
    when(photoRepo.saveAndFlush(any()))
        .thenAnswer(
            i -> {
              ComplaintPhoto p = i.getArgument(0);
              ReflectionTestUtils.setField(p, "id", UUID.randomUUID());
              return p;
            });
  }

  private MockMultipartFile file(int bytes) {
    return new MockMultipartFile("file", "a.jpg", "image/jpeg", new byte[bytes]);
  }

  @Test
  void addPhoto_uploadsToComplaintsBucketAndRecordsEvent() {
    var view = service.addPhoto(complaint.getId(), author, file(1000));
    assertThat(view.contentType()).isEqualTo("image/jpeg");
    verify(storage).upload(eq("complaints"), any(), eq(1000L), eq("image/jpeg"));
    verify(events)
        .record(eq(complaint.getId()), argThat(ch -> ch.kind() == ComplaintEventKind.PHOTO_ADDED));
  }

  @Test
  void addPhoto_persistsUnderPessimisticLockOnTheComplaint() {
    service.addPhoto(complaint.getId(), author, file(1000));
    verify(repo).findByIdForUpdate(complaint.getId());
  }

  @Test
  void addPhoto_whenDatabaseSaveFails_deletesUploadedObject() {
    doThrow(new DataIntegrityViolationException("uq_complaint_photo_ordering"))
        .when(photoRepo)
        .saveAndFlush(any());
    assertThatThrownBy(() -> service.addPhoto(complaint.getId(), author, file(10)))
        .isInstanceOf(DataIntegrityViolationException.class);
    verify(storage).delete("complaints", "k1");
  }

  @Test
  void addPhoto_limitReachedByParallelUpload_isRejectedAndObjectDeleted() {
    // 1ª contagem (pré-checagem, sem lock) vê 2; a recontagem sob lock já vê 3.
    when(photoRepo.countByComplaintId(complaint.getId())).thenReturn(2L, 3L);
    assertThatThrownBy(() -> service.addPhoto(complaint.getId(), author, file(10)))
        .extracting("code")
        .isEqualTo("PHOTO_LIMIT");
    verify(storage).delete("complaints", "k1");
    verify(photoRepo, never()).saveAndFlush(any());
  }

  @Test
  void addPhoto_compensationFailure_keepsOriginalError() {
    doThrow(new IllegalStateException("db down")).when(photoRepo).saveAndFlush(any());
    doThrow(new RuntimeException("minio down")).when(storage).delete(any(), any());
    assertThatThrownBy(() -> service.addPhoto(complaint.getId(), author, file(10)))
        .isInstanceOf(IllegalStateException.class)
        .hasMessage("db down");
  }

  @Test
  void addPhoto_fourth_isRejected() {
    when(photoRepo.countByComplaintId(complaint.getId())).thenReturn(3L);
    assertThatThrownBy(() -> service.addPhoto(complaint.getId(), author, file(10)))
        .extracting("code")
        .isEqualTo("PHOTO_LIMIT");
    verifyNoInteractions(storage);
  }

  @Test
  void addPhoto_overOneMegabyte_isRejected() {
    assertThatThrownBy(() -> service.addPhoto(complaint.getId(), author, file(1_048_577)))
        .extracting("code")
        .isEqualTo("PHOTO_TOO_LARGE");
    verifyNoInteractions(storage);
  }

  @Test
  void addPhoto_notAnImage_isRejected() {
    when(magicBytes.detect(any())).thenReturn("application/pdf");
    when(magicBytes.isAcceptedForPhoto("application/pdf")).thenReturn(false);
    assertThatThrownBy(() -> service.addPhoto(complaint.getId(), author, file(10)))
        .extracting("code")
        .isEqualTo("PHOTO_TYPE_INVALID");
  }

  @Test
  void addPhoto_byStranger_isNotFound() {
    assertThatThrownBy(() -> service.addPhoto(complaint.getId(), UUID.randomUUID(), file(10)))
        .extracting("code")
        .isEqualTo("NOT_FOUND");
  }

  @Test
  void addPhoto_afterReviewStarted_isInvalidState() {
    ReflectionTestUtils.setField(complaint, "status", ComplaintStatus.IN_REVIEW);
    assertThatThrownBy(() -> service.addPhoto(complaint.getId(), author, file(10)))
        .extracting("code")
        .isEqualTo("INVALID_STATE");
  }

  @Test
  void photo_strangerNotOnBoard_isNotFound() {
    UUID photoId = UUID.randomUUID();
    assertThatThrownBy(
            () ->
                service.photo(
                    complaint.getId(), photoId, UUID.randomUUID(), UUID.randomUUID(), false))
        .extracting("code")
        .isEqualTo("NOT_FOUND");
    verifyNoInteractions(storage);
  }

  @Test
  void photo_manager_getsContent() {
    UUID photoId = UUID.randomUUID();
    ComplaintPhoto p = ComplaintPhoto.create(complaint.getId(), "k1", "image/jpeg", 10, 0);
    when(photoRepo.findByIdAndComplaintId(photoId, complaint.getId())).thenReturn(Optional.of(p));
    when(storage.getObject("complaints", "k1")).thenReturn(BYTES);

    assertThat(service.photo(complaint.getId(), photoId, UUID.randomUUID(), null, true))
        .isEqualTo(new StoredPhoto(BYTES, "image/jpeg"));
  }

  @Test
  void photo_boardComplaint_strangerWithoutUnit_isNoUnit() {
    ReflectionTestUtils.setField(complaint, "status", ComplaintStatus.FORWARDED);
    UUID photoId = UUID.randomUUID();
    assertThatThrownBy(
            () -> service.photo(complaint.getId(), photoId, UUID.randomUUID(), null, false))
        .extracting("code")
        .isEqualTo("NO_UNIT");
    verifyNoInteractions(storage);
  }

  @Test
  void photo_boardComplaint_strangerWithUnit_getsContent() {
    ReflectionTestUtils.setField(complaint, "status", ComplaintStatus.FORWARDED);
    UUID photoId = UUID.randomUUID();
    ComplaintPhoto p = ComplaintPhoto.create(complaint.getId(), "k1", "image/jpeg", 10, 0);
    when(photoRepo.findByIdAndComplaintId(photoId, complaint.getId())).thenReturn(Optional.of(p));
    when(storage.getObject("complaints", "k1")).thenReturn(BYTES);

    assertThat(
            service.photo(complaint.getId(), photoId, UUID.randomUUID(), UUID.randomUUID(), false))
        .isEqualTo(new StoredPhoto(BYTES, "image/jpeg"));
  }

  @Test
  void photo_accepted_strangerWithUnit_getsContent_untilItGoesBackToReview() {
    ReflectionTestUtils.setField(complaint, "status", ComplaintStatus.READY);
    UUID photoId = UUID.randomUUID();
    UUID stranger = UUID.randomUUID();
    ComplaintPhoto p = ComplaintPhoto.create(complaint.getId(), "k1", "image/jpeg", 10, 0);
    when(photoRepo.findByIdAndComplaintId(photoId, complaint.getId())).thenReturn(Optional.of(p));
    when(storage.getObject("complaints", "k1")).thenReturn(BYTES);

    assertThat(service.photo(complaint.getId(), photoId, stranger, UUID.randomUUID(), false))
        .isEqualTo(new StoredPhoto(BYTES, "image/jpeg"));
    assertThatThrownBy(() -> service.photo(complaint.getId(), photoId, stranger, null, false))
        .extracting("code")
        .isEqualTo("NO_UNIT");

    complaint.reopenReview(UUID.randomUUID());
    assertThatThrownBy(
            () -> service.photo(complaint.getId(), photoId, stranger, UUID.randomUUID(), false))
        .extracting("code")
        .isEqualTo("NOT_FOUND");
  }

  @Test
  void photo_acceptedOfHiddenType_strangerWithUnit_isNotFound() {
    ReflectionTestUtils.setField(complaint, "status", ComplaintStatus.READY);
    when(catalog.isShownOnBoard(complaint.getTypeId())).thenReturn(false);
    assertThatThrownBy(
            () ->
                service.photo(
                    complaint.getId(),
                    UUID.randomUUID(),
                    UUID.randomUUID(),
                    UUID.randomUUID(),
                    false))
        .extracting("code")
        .isEqualTo("NOT_FOUND");
    verifyNoInteractions(storage);
  }

  @Test
  void photoForSyndic_accepted_isNotFound() {
    ReflectionTestUtils.setField(complaint, "status", ComplaintStatus.READY);
    assertThatThrownBy(() -> service.photoForSyndic(complaint.getId(), UUID.randomUUID()))
        .extracting("code")
        .isEqualTo("NOT_FOUND");
    verifyNoInteractions(storage);
  }

  @Test
  void photo_typeHiddenFromBoard_strangerWithUnit_isNotFound() {
    ReflectionTestUtils.setField(complaint, "status", ComplaintStatus.FORWARDED);
    when(catalog.isShownOnBoard(complaint.getTypeId())).thenReturn(false);
    UUID photoId = UUID.randomUUID();
    assertThatThrownBy(
            () ->
                service.photo(
                    complaint.getId(), photoId, UUID.randomUUID(), UUID.randomUUID(), false))
        .extracting("code")
        .isEqualTo("NOT_FOUND");
    verifyNoInteractions(storage);
  }

  @Test
  void photoForSyndic_forwarded_getsContent_evenHiddenFromBoard() {
    ReflectionTestUtils.setField(complaint, "status", ComplaintStatus.FORWARDED);
    when(catalog.isShownOnBoard(complaint.getTypeId())).thenReturn(false);
    UUID photoId = UUID.randomUUID();
    ComplaintPhoto p = ComplaintPhoto.create(complaint.getId(), "k1", "image/jpeg", 10, 0);
    when(photoRepo.findByIdAndComplaintId(photoId, complaint.getId())).thenReturn(Optional.of(p));
    when(storage.getObject("complaints", "k1")).thenReturn(BYTES);

    assertThat(service.photoForSyndic(complaint.getId(), photoId))
        .isEqualTo(new StoredPhoto(BYTES, "image/jpeg"));
  }

  @Test
  void photoForSyndic_notForwarded_isNotFound() {
    assertThatThrownBy(() -> service.photoForSyndic(complaint.getId(), UUID.randomUUID()))
        .extracting("code")
        .isEqualTo("NOT_FOUND");
    verifyNoInteractions(storage);
  }
}
