package br.com.condominio.feature.complaint;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;

import br.com.condominio.feature.complaint.catalog.CatalogIndex;
import br.com.condominio.feature.complaint.dto.ComplaintView;
import java.time.Instant;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.springframework.test.util.ReflectionTestUtils;

/** O que a visão do morador entrega a cada leitor. */
class ComplaintViewTest {

  private static Complaint reopenedOnce(ComplaintStatus status) {
    Complaint c =
        Complaint.create(
            UUID.randomUUID(),
            UUID.randomUUID(),
            new ComplaintFields(
                UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(), null, "Vazamento na G1"));
    ReflectionTestUtils.setField(c, "status", status);
    ReflectionTestUtils.setField(c, "reopenReason", "Voltou a vazar");
    ReflectionTestUtils.setField(c, "lastChargedAt", Instant.now());
    return c;
  }

  private static ComplaintView viewFor(Complaint c, boolean mine, boolean includePrivate) {
    return ComplaintView.of(
        c, mock(CatalogIndex.class), List.of(), null, mine, includePrivate, includePrivate);
  }

  @ParameterizedTest
  @EnumSource(
      value = ComplaintStatus.class,
      names = {"READY", "FORWARDED", "RESOLVED"})
  void onBoard_otherResidentsDoNotGetInternalHistory(ComplaintStatus status) {
    ComplaintView v = viewFor(reopenedOnce(status), false, false);
    assertThat(v.reopenReason()).isNull();
    assertThat(v.lastChargedAt()).isNull();
  }

  @Test
  void authorAndManagement_keepReopenReasonAndLastCharge() {
    ComplaintView author = viewFor(reopenedOnce(ComplaintStatus.READY), true, true);
    ComplaintView management = viewFor(reopenedOnce(ComplaintStatus.READY), false, true);
    assertThat(List.of(author, management))
        .allSatisfy(
            v -> {
              assertThat(v.reopenReason()).isEqualTo("Voltou a vazar");
              assertThat(v.lastChargedAt()).isNotNull();
            });
  }

  @Test
  void neverCarriesAuthorOrUnit() {
    assertThat(Arrays.stream(ComplaintView.class.getRecordComponents()).map(r -> r.getName()))
        .noneMatch(n -> n.toLowerCase().matches(".*(author|unit|phone|event).*"));
  }
}
