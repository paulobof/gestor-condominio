package br.com.condominio.feature.complaint;

import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface ComplaintEventRepository extends JpaRepository<ComplaintEvent, UUID> {
  List<ComplaintEvent> findByComplaintIdOrderByCreatedAtAsc(UUID complaintId);

  /** Mudanças de etapa de várias reclamações numa consulta só, sem trazer quem agiu. */
  @Query(
      "select new br.com.condominio.feature.complaint.ComplaintStageEvent("
          + "e.complaintId, e.kind, e.toValue, e.createdAt) from ComplaintEvent e "
          + "where e.complaintId in :ids and e.kind in ("
          + "br.com.condominio.feature.complaint.ComplaintEventKind.STATUS_CHANGED, "
          + "br.com.condominio.feature.complaint.ComplaintEventKind.REOPENED) "
          + "order by e.createdAt")
  List<ComplaintStageEvent> findStages(Collection<UUID> ids);
}
