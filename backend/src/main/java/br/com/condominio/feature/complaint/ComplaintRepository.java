package br.com.condominio.feature.complaint;

import jakarta.persistence.LockModeType;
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

  /**
   * SELECT ... FOR UPDATE na reclamação: serializa quem mexe nas fotos dela (limite de 3 fotos sob
   * uploads paralelos; cancelamento x foto chegando). Exige transação ativa.
   */
  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select c from Complaint c where c.id = :id")
  Optional<Complaint> findByIdForUpdate(UUID id);
}
