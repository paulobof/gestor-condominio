package br.com.condominio.feature.complaint;

import jakarta.persistence.LockModeType;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

public interface ComplaintRepository
    extends JpaRepository<Complaint, UUID>, JpaSpecificationExecutor<Complaint> {
  List<Complaint> findByAuthorUserIdOrderByCreatedAtDesc(UUID authorUserId);

  List<Complaint> findByAuthorUnitIdOrderByCreatedAtDesc(UUID authorUnitId);

  List<Complaint> findByStatusAndDueDateBeforeOrderByDueDateAsc(
      ComplaintStatus status, java.time.LocalDate date);

  /**
   * SELECT ... FOR UPDATE na reclamação: serializa quem mexe nas fotos dela (limite de 3 fotos sob
   * uploads paralelos; cancelamento x foto chegando). Exige transação ativa.
   */
  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select c from Complaint c where c.id = :id")
  Optional<Complaint> findByIdForUpdate(UUID id);

  /**
   * Quantas reclamações o usuário abriu desde {@code since}, INCLUINDO as canceladas (soft delete):
   * de propósito, para abrir-e-cancelar não driblar o limite diário. Por isso query nativa sem
   * {@code deleted_at IS NULL}.
   */
  @Query(
      value =
          "SELECT count(*) FROM complaint WHERE author_user_id = :authorId AND created_at > :since",
      nativeQuery = true)
  long countCreatedSinceIncludingCancelled(UUID authorId, Instant since);
}
