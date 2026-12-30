package br.com.condominio.feature.complaint;

import static org.assertj.core.api.Assertions.assertThat;

import br.com.condominio.feature.complaint.batch.ComplaintBatch;
import org.hibernate.annotations.SQLDelete;
import org.hibernate.annotations.SQLRestriction;
import org.junit.jupiter.api.Test;

/** Soft delete exige o par @SQLDelete + @SQLRestriction (CLAUDE.md). */
class ComplaintBatchAnnotationsTest {

  @Test
  void complaintEntities_haveSoftDeleteAndRestriction() {
    for (Class<?> type :
        new Class<?>[] {ComplaintBatch.class, Complaint.class, ComplaintPhoto.class}) {
      assertThat(type.getAnnotation(SQLDelete.class)).as(type.getSimpleName()).isNotNull();
      assertThat(type.getAnnotation(SQLRestriction.class).value())
          .as(type.getSimpleName())
          .isEqualTo("deleted_at IS NULL");
    }
  }
}
