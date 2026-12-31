package br.com.condominio.feature.complaint;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

import br.com.condominio.feature.complaint.dto.ComplaintView;
import br.com.condominio.feature.complaint.notify.ComplaintAuthorNotice.Kind;
import br.com.condominio.feature.complaint.notify.ComplaintAuthorNotifier;
import br.com.condominio.shared.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.test.util.ReflectionTestUtils;

class SyndicComplaintServiceTest {

  private ComplaintRepository repo;
  private ComplaintEventWriter events;
  private ComplaintViewAssembler views;
  private ComplaintAuthorNotifier notifier;
  private SyndicComplaintService service;
  private final UUID syndic = UUID.randomUUID();
  private final List<ComplaintChange> flushed = new ArrayList<>();

  @BeforeEach
  void setUp() {
    repo = mock(ComplaintRepository.class);
    events = mock(ComplaintEventWriter.class);
    views = mock(ComplaintViewAssembler.class);
    notifier = mock(ComplaintAuthorNotifier.class);
    Clock clock = mock(Clock.class);
    when(clock.now()).thenReturn(Instant.parse("2026-12-29T12:00:00Z"));
    service = new SyndicComplaintService(repo, events, views, notifier, clock);
    when(views.toView(any(), any())).thenReturn(mock(ComplaintView.class));
    doAnswer(i -> flushed.addAll(((Complaint) i.getArgument(0)).drainChanges()))
        .when(events)
        .flush(any());
  }

  private Complaint persisted(ComplaintStatus status) {
    Complaint c =
        Complaint.create(
            UUID.randomUUID(),
            UUID.randomUUID(),
            new ComplaintFields(
                UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(), null, "Lâmpada queimada"));
    c.drainChanges();
    ReflectionTestUtils.setField(c, "id", UUID.randomUUID());
    ReflectionTestUtils.setField(c, "status", status);
    when(repo.findById(c.getId())).thenReturn(Optional.of(c));
    return c;
  }

  @Test
  void detail_notForwarded_isNotFound() {
    for (ComplaintStatus s :
        List.of(ComplaintStatus.OPEN, ComplaintStatus.READY, ComplaintStatus.RESOLVED)) {
      Complaint c = persisted(s);
      assertThatThrownBy(() -> service.detail(c.getId())).extracting("code").isEqualTo("NOT_FOUND");
    }
  }

  @Test
  @SuppressWarnings("unchecked")
  void forwarded_listsOnlyForwarded_withoutViewer() {
    when(repo.findAll(any(Specification.class), any(Pageable.class)))
        .thenReturn(new PageImpl<>(List.of()));
    service.forwarded(0, 20);
    verify(views).toViews(List.of(), null);
  }

  @Test
  void acceptWithDueDate_isRecordedAsTheSyndicAndNotifiesAuthor() {
    Complaint c = persisted(ComplaintStatus.FORWARDED);
    service.acceptWithDueDate(c.getId(), syndic, LocalDate.of(2027, 1, 10));
    assertThat(c.getDueDate()).isEqualTo(LocalDate.of(2027, 1, 10));
    assertThat(flushed)
        .singleElement()
        .satisfies(
            ch -> {
              assertThat(ch.actorId()).isEqualTo(syndic);
              assertThat(ch.onBehalfOfSyndic()).isFalse();
            });
    verify(notifier).notify(c, Kind.DUE_DATE_SET, "2027-01-10");
  }

  @Test
  void acceptWithDueDate_sameDate_doesNotNotifyAgain() {
    Complaint c = persisted(ComplaintStatus.FORWARDED);
    service.acceptWithDueDate(c.getId(), syndic, LocalDate.of(2027, 1, 10));
    service.acceptWithDueDate(c.getId(), syndic, LocalDate.of(2027, 1, 10));
    verify(notifier, times(1)).notify(c, Kind.DUE_DATE_SET, "2027-01-10");
  }

  @Test
  void disapprove_respond_resolve() {
    Complaint a = persisted(ComplaintStatus.FORWARDED);
    service.disapprove(a.getId(), syndic, "Área privativa");
    assertThat(a.getStatus()).isEqualTo(ComplaintStatus.DISAPPROVED);
    verify(notifier).notify(a, Kind.DISAPPROVED, "Área privativa");

    Complaint b = persisted(ComplaintStatus.FORWARDED);
    service.respond(b.getId(), syndic, "Pintor vem dia 30");
    service.resolve(b.getId(), syndic, "Pintado");
    assertThat(b.getSyndicResponse()).isEqualTo("Pintor vem dia 30");
    assertThat(b.getStatus()).isEqualTo(ComplaintStatus.RESOLVED);
    verify(notifier).notify(b, Kind.RESOLVED, "Pintado");
  }

  @Test
  void actOnNonForwarded_isNotFound() {
    Complaint c = persisted(ComplaintStatus.READY);
    assertThatThrownBy(() -> service.disapprove(c.getId(), syndic, "x"))
        .extracting("code")
        .isEqualTo("NOT_FOUND");
    verifyNoInteractions(notifier);
  }
}
