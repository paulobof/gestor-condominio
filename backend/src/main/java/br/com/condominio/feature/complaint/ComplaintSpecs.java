package br.com.condominio.feature.complaint;

import br.com.condominio.feature.complaint.catalog.ComplaintType;
import jakarta.persistence.criteria.Root;
import jakarta.persistence.criteria.Subquery;
import java.util.Collection;
import java.util.UUID;
import org.springframework.data.jpa.domain.Specification;

/** Filtros combináveis da fila admin e do mural. Spec nula = filtro ausente. */
final class ComplaintSpecs {

  private ComplaintSpecs() {}

  static Specification<Complaint> statusIn(Collection<ComplaintStatus> statuses) {
    return (root, q, cb) -> root.get("status").in(statuses);
  }

  /**
   * Exclui reclamações de tipo com {@code show_on_board = false} (ex.: Convivência). NOT IN dos
   * ocultos (e não IN dos visíveis) para um tipo apagado não sumir com as reclamações do mural.
   * Criteria/JPQL: o {@code @SQLRestriction} vale aqui (não é query nativa).
   */
  static Specification<Complaint> typeShownOnBoard() {
    return (root, q, cb) -> {
      Subquery<UUID> hidden = q.subquery(UUID.class);
      Root<ComplaintType> t = hidden.from(ComplaintType.class);
      hidden.select(t.get("id")).where(cb.isFalse(t.get("showOnBoard")));
      return cb.not(root.get("typeId").in(hidden));
    };
  }

  static Specification<Complaint> typeIs(UUID typeId) {
    return typeId == null ? null : (root, q, cb) -> cb.equal(root.get("typeId"), typeId);
  }

  static Specification<Complaint> locationIs(UUID locationId) {
    return locationId == null
        ? null
        : (root, q, cb) -> cb.equal(root.get("locationId"), locationId);
  }
}
