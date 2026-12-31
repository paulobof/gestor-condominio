package br.com.condominio.feature.complaint;

import static br.com.condominio.feature.complaint.ComplaintEventKind.REOPENED;
import static br.com.condominio.feature.complaint.ComplaintEventKind.STATUS_CHANGED;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import br.com.condominio.feature.complaint.catalog.CatalogIndex;
import br.com.condominio.feature.complaint.catalog.ComplaintCatalogService;
import br.com.condominio.feature.complaint.dto.ComplaintProgress;
import br.com.condominio.feature.complaint.dto.ComplaintView;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

/** Datas do andamento por reclamação e o que cada leitor recebe (JSON de verdade). */
class ComplaintViewAssemblerTest {

  private static final Instant T0 = Instant.parse("2026-12-01T12:00:00Z");

  private ComplaintPhotoRepository photos;
  private ComplaintEventRepository events;
  private ComplaintViewAssembler assembler;
  private final UUID author = UUID.randomUUID();
  private final UUID neighbor = UUID.randomUUID();
  private final List<ComplaintStageEvent> stages = new ArrayList<>();

  @BeforeEach
  void setUp() {
    ComplaintCatalogService catalog = mock(ComplaintCatalogService.class);
    when(catalog.index(any(), any(), any()))
        .thenReturn(new CatalogIndex(Map.of(), Map.of(), Map.of()));
    photos = mock(ComplaintPhotoRepository.class);
    events = mock(ComplaintEventRepository.class);
    when(events.findStages(anyCollection())).thenReturn(stages);
    assembler = new ComplaintViewAssembler(catalog, photos, events);
  }

  private Complaint complaint(ComplaintStatus status) {
    Complaint c =
        Complaint.create(
            author,
            UUID.randomUUID(),
            new ComplaintFields(
                UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(), null, "Lâmpada queimada"));
    ReflectionTestUtils.setField(c, "id", UUID.randomUUID());
    ReflectionTestUtils.setField(c, "status", status);
    return c;
  }

  private static Instant day(int n) {
    return T0.plusSeconds(86_400L * n);
  }

  private void moved(Complaint c, ComplaintStatus to, int day) {
    stages.add(new ComplaintStageEvent(c.getId(), STATUS_CHANGED, to.name(), day(day)));
  }

  @Test
  void progress_hasTheDateOfEachStage() {
    Complaint c = complaint(ComplaintStatus.RESOLVED);
    moved(c, ComplaintStatus.IN_REVIEW, 1);
    moved(c, ComplaintStatus.READY, 2);
    moved(c, ComplaintStatus.FORWARDED, 3);
    moved(c, ComplaintStatus.RESOLVED, 9);
    assertThat(assembler.toView(c, author).progress())
        .isEqualTo(new ComplaintProgress(null, day(1), day(2), day(3), day(9)));
  }

  @Test
  void progress_backToReview_dropsTheAcceptanceButKeepsWhenItWasReceived() {
    Complaint c = complaint(ComplaintStatus.IN_REVIEW);
    moved(c, ComplaintStatus.IN_REVIEW, 1);
    moved(c, ComplaintStatus.READY, 2);
    moved(c, ComplaintStatus.IN_REVIEW, 3);
    assertThat(assembler.toView(c, author).progress())
        .isEqualTo(new ComplaintProgress(null, day(1), null, null, null));
  }

  @Test
  void progress_reopened_onlyHasTheCurrentCycle() {
    Complaint c = complaint(ComplaintStatus.IN_REVIEW);
    moved(c, ComplaintStatus.IN_REVIEW, 1);
    moved(c, ComplaintStatus.READY, 2);
    moved(c, ComplaintStatus.FORWARDED, 3);
    moved(c, ComplaintStatus.DISAPPROVED, 4);
    stages.add(new ComplaintStageEvent(c.getId(), REOPENED, "OPEN", day(5)));
    moved(c, ComplaintStatus.IN_REVIEW, 6);
    assertThat(assembler.toView(c, author).progress())
        .isEqualTo(new ComplaintProgress(day(5), day(6), null, null, null));
  }

  @Test
  void list_readsTheStagesOfAllComplaintsInOneQuery() {
    List<Complaint> list =
        List.of(complaint(ComplaintStatus.READY), complaint(ComplaintStatus.OPEN));
    moved(list.get(0), ComplaintStatus.READY, 2);
    List<ComplaintView> views = assembler.toViews(list, neighbor);
    assertThat(views.get(0).progress().acceptedAt()).isEqualTo(day(2));
    assertThat(views.get(1).progress().acceptedAt()).isNull();
    verify(events, times(1)).findStages(anyCollection());
    verify(photos, times(1)).findByComplaintIdInOrderByOrdering(anyCollection());
  }

  private Complaint withInternalHistory(ComplaintStatus status) {
    Complaint c = complaint(status);
    ReflectionTestUtils.setField(c, "reopenReason", "Voltou a queimar");
    ReflectionTestUtils.setField(c, "lastChargedAt", day(7));
    ReflectionTestUtils.setField(c, "ratingScore", (short) 2);
    moved(c, ComplaintStatus.IN_REVIEW, 1);
    return c;
  }

  private static JsonNode json(ComplaintView v) {
    return new ObjectMapper().registerModule(new JavaTimeModule()).valueToTree(v);
  }

  private void assertOnlyDates(JsonNode v, Complaint c) {
    assertThat(v.get("progress").fieldNames())
        .toIterable()
        .containsExactlyInAnyOrder(
            "reopenedAt", "receivedAt", "acceptedAt", "forwardedAt", "closedAt");
    assertThat(v.get("reopenReason").isNull()).isTrue();
    assertThat(v.get("lastChargedAt").isNull()).isTrue();
    assertThat(v.fieldNames())
        .toIterable()
        .noneMatch(f -> f.matches("(?i).*(author|unit|actor|user|event).*"));
    assertThat(v.toString())
        .doesNotContain(c.getAuthorUserId().toString(), c.getAuthorUnitId().toString());
  }

  @Test
  void neighbor_getsOnlyTheDates_whateverTheStatus() {
    // Fora do mural quem lê é o morador da mesma unidade: vale a mesma regra.
    for (ComplaintStatus s : ComplaintStatus.values()) {
      stages.clear();
      Complaint c = withInternalHistory(s);
      JsonNode v = json(assembler.toView(c, neighbor));
      assertOnlyDates(v, c);
      assertThat(v.get("ratingScore").isNull()).isTrue();
      assertThat(v.get("progress").get("receivedAt").isNull()).isFalse();
    }
  }

  @Test
  void syndic_getsOnlyTheDates() {
    Complaint c = withInternalHistory(ComplaintStatus.FORWARDED);
    JsonNode v = json(assembler.toSyndicView(c));
    assertOnlyDates(v, c);
    assertThat(v.get("mine").asBoolean()).isFalse();
  }

  @Test
  void authorAndManagement_keepReopenReasonAndLastCharge() {
    Complaint c = withInternalHistory(ComplaintStatus.FORWARDED);
    for (UUID viewer : new UUID[] {author, null}) {
      ComplaintView v = assembler.toView(c, viewer);
      assertThat(v.reopenReason()).isEqualTo("Voltou a queimar");
      assertThat(v.lastChargedAt()).isEqualTo(day(7));
    }
  }
}
