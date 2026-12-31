package br.com.condominio.feature.complaint;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

import br.com.condominio.feature.complaint.catalog.ComplaintCatalogService;
import br.com.condominio.feature.complaint.dto.ComplaintView;
import br.com.condominio.feature.complaint.notify.ComplaintAuthorNotice.Kind;
import br.com.condominio.feature.complaint.notify.ComplaintAuthorNotifier;
import br.com.condominio.feature.unit.Unit;
import br.com.condominio.feature.unit.UnitRepository;
import br.com.condominio.feature.user.User;
import br.com.condominio.feature.user.UserRepository;
import br.com.condominio.shared.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Arrays;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.test.util.ReflectionTestUtils;

class ComplaintAdminServiceTest {

  private ComplaintRepository repo;
  private ComplaintCatalogService catalog;
  private ComplaintEventWriter events;
  private ComplaintEventRepository eventRepo;
  private ComplaintViewAssembler views;
  private UserRepository users;
  private UnitRepository units;
  private Clock clock;
  private ComplaintAuthorNotifier authorNotifier;
  private ComplaintAdminService service;

  private final UUID admin = UUID.randomUUID();
  private final UUID author = UUID.randomUUID();

  @BeforeEach
  void setUp() {
    repo = mock(ComplaintRepository.class);
    catalog = mock(ComplaintCatalogService.class);
    events = mock(ComplaintEventWriter.class);
    eventRepo = mock(ComplaintEventRepository.class);
    views = mock(ComplaintViewAssembler.class);
    users = mock(UserRepository.class);
    units = mock(UnitRepository.class);
    clock = mock(Clock.class);
    authorNotifier = mock(ComplaintAuthorNotifier.class);
    service =
        new ComplaintAdminService(
            repo, catalog, events, eventRepo, views, users, units, clock, authorNotifier);
    when(views.toView(any(), any())).thenReturn(mock(ComplaintView.class));
    when(views.toViews(any(), any())).thenReturn(List.of());
    when(users.findAllById(any())).thenReturn(List.of());
    when(units.findAllById(any())).thenReturn(List.of());
    when(eventRepo.findByComplaintIdOrderByCreatedAtAsc(any())).thenReturn(List.of());
  }

  private Complaint persisted(ComplaintStatus status) {
    Complaint c =
        Complaint.create(
            author,
            UUID.randomUUID(),
            new ComplaintFields(
                UUID.randomUUID(),
                UUID.randomUUID(),
                UUID.randomUUID(),
                null,
                "Lâmpada queimada na G1"));
    c.drainChanges();
    ReflectionTestUtils.setField(c, "id", UUID.randomUUID());
    ReflectionTestUtils.setField(c, "status", status);
    when(repo.findById(c.getId())).thenReturn(Optional.of(c));
    return c;
  }

  @Test
  @SuppressWarnings("unchecked")
  void queue_emptyStatuses_defaultsToPending() {
    when(repo.findAll(any(Specification.class), any(Pageable.class)))
        .thenReturn(new PageImpl<>(List.of()));
    service.queue(Set.of(), 0, 20, true);
    verify(repo).findAll(any(Specification.class), any(Pageable.class));
  }

  @Test
  @SuppressWarnings("unchecked")
  void queue_pendingFilter_sortsOldestFirst_withIdTiebreak() {
    Sort sort = captureQueueSort(Set.of());
    assertThat(sort.getOrderFor("createdAt").getDirection()).isEqualTo(Sort.Direction.ASC);
    assertThat(sort.getOrderFor("id")).isNotNull();
  }

  @Test
  @SuppressWarnings("unchecked")
  void queue_closedFilter_sortsNewestFirst_withIdTiebreak() {
    Sort sort = captureQueueSort(Set.of(ComplaintStatus.FORWARDED));
    assertThat(sort.getOrderFor("createdAt").getDirection()).isEqualTo(Sort.Direction.DESC);
    assertThat(sort.getOrderFor("id")).isNotNull();
  }

  @SuppressWarnings("unchecked")
  private Sort captureQueueSort(Set<ComplaintStatus> statuses) {
    when(repo.findAll(any(Specification.class), any(Pageable.class)))
        .thenReturn(new PageImpl<>(List.of()));
    service.queue(statuses, 0, 20, true);
    ArgumentCaptor<Pageable> pageable = ArgumentCaptor.forClass(Pageable.class);
    verify(repo).findAll(any(Specification.class), pageable.capture());
    return pageable.getValue().getSort();
  }

  @Test
  void effectiveStatuses_emptyOrNull_defaultsToPending() {
    Set<ComplaintStatus> pending =
        Set.of(ComplaintStatus.OPEN, ComplaintStatus.IN_REVIEW, ComplaintStatus.READY);
    assertThat(ComplaintAdminService.effectiveStatuses(Set.of())).isEqualTo(pending);
    assertThat(ComplaintAdminService.effectiveStatuses(null)).isEqualTo(pending);
  }

  @Test
  void effectiveStatuses_requested_isKept() {
    assertThat(ComplaintAdminService.effectiveStatuses(Set.of(ComplaintStatus.FORWARDED)))
        .isEqualTo(Set.of(ComplaintStatus.FORWARDED));
  }

  @Test
  void startReview_movesToInReviewAndFlushesEvents() {
    Complaint c = persisted(ComplaintStatus.OPEN);
    service.startReview(c.getId(), admin, true);
    assertThat(c.getStatus()).isEqualTo(ComplaintStatus.IN_REVIEW);
    verify(events).flush(c);
  }

  @Test
  void edit_grandfathersCurrentCatalogIds() {
    Complaint c = persisted(ComplaintStatus.IN_REVIEW);
    Set<UUID> current = c.usedCatalogIds();
    ComplaintFields sameIdsNewText =
        new ComplaintFields(
            c.getTypeId(), c.getSubtypeId(), c.getLocationId(), null, "Descrição padronizada");

    service.edit(c.getId(), admin, sameIdsNewText, true);

    verify(catalog).requireUsable(c.getTypeId(), c.getSubtypeId(), c.getLocationId(), current);
    assertThat(c.getDescription()).isEqualTo("Descrição padronizada");
  }

  @Test
  void edit_toInactiveItem_propagatesCatalogInvalid() {
    Complaint c = persisted(ComplaintStatus.IN_REVIEW);
    ComplaintFields f =
        new ComplaintFields(
            UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(), null, "Descrição nova ok");
    doThrow(new ComplaintException("CATALOG_INVALID", "x"))
        .when(catalog)
        .requireUsable(any(), any(), any(), any());
    assertThatThrownBy(() -> service.edit(c.getId(), admin, f, true))
        .extracting("code")
        .isEqualTo("CATALOG_INVALID");
  }

  @Test
  void setDueDate_usesSaoPauloToday() {
    // 02:30Z do dia 18 = 23:30 do dia 17 em São Paulo (Review Focus #5)
    when(clock.now()).thenReturn(Instant.parse("2026-10-18T02:30:00Z"));
    Complaint c = persisted(ComplaintStatus.FORWARDED);

    service.setDueDate(c.getId(), admin, LocalDate.of(2026, 10, 17), true);

    assertThat(c.getDueDate()).isEqualTo(LocalDate.of(2026, 10, 17));
  }

  @Test
  void resolve_stampsResolvedAt() {
    Instant now = Instant.parse("2026-10-20T12:00:00Z");
    when(clock.now()).thenReturn(now);
    Complaint c = persisted(ComplaintStatus.FORWARDED);
    service.resolve(c.getId(), admin, "Pintado", true);
    assertThat(c.getResolvedAt()).isEqualTo(now);
  }

  @Test
  void reject_unknownComplaint_isNotFound() {
    UUID id = UUID.randomUUID();
    when(repo.findById(id)).thenReturn(Optional.empty());
    assertThatThrownBy(() -> service.reject(id, admin, "motivo", true))
        .extracting("code")
        .isEqualTo("NOT_FOUND");
  }

  @Test
  void setSyndicResponse_stampsWithClock() {
    Instant now = Instant.parse("2026-10-24T12:00:00Z");
    when(clock.now()).thenReturn(now);
    Complaint c = persisted(ComplaintStatus.FORWARDED);

    service.setSyndicResponse(c.getId(), admin, "Pintor vem dia 30.", true);

    assertThat(c.getSyndicResponse()).isEqualTo("Pintor vem dia 30.");
    assertThat(c.getSyndicResponseAt()).isEqualTo(now);
    verify(events).flush(c);
  }

  @Test
  void markReady_tellsAuthorItWasAccepted() {
    Complaint c = persisted(ComplaintStatus.IN_REVIEW);
    service.markReady(c.getId(), admin, true);
    verify(authorNotifier).notify(c, Kind.ACCEPTED);
  }

  private void history(Complaint c, ComplaintChange... changes) {
    when(eventRepo.findByComplaintIdOrderByCreatedAtAsc(c.getId()))
        .thenReturn(Arrays.stream(changes).map(ch -> ComplaintEvent.of(c.getId(), ch)).toList());
  }

  private ComplaintChange moved(ComplaintStatus from, ComplaintStatus to) {
    return new ComplaintChange(
        ComplaintEventKind.STATUS_CHANGED, admin, from.name(), to.name(), false, null);
  }

  private ComplaintChange reopened() {
    return new ComplaintChange(
        ComplaintEventKind.REOPENED,
        author,
        ComplaintStatus.RESOLVED.name(),
        ComplaintStatus.OPEN.name(),
        false,
        null);
  }

  @Test
  void markReady_againAfterBackToReview_doesNotTellAuthorTwice() {
    Complaint c = persisted(ComplaintStatus.IN_REVIEW);
    history(
        c,
        moved(ComplaintStatus.OPEN, ComplaintStatus.IN_REVIEW),
        moved(ComplaintStatus.IN_REVIEW, ComplaintStatus.READY),
        moved(ComplaintStatus.READY, ComplaintStatus.IN_REVIEW));
    service.markReady(c.getId(), admin, true);
    assertThat(c.getStatus()).isEqualTo(ComplaintStatus.READY);
    verify(events).flush(c);
    verifyNoInteractions(authorNotifier);
  }

  @Test
  void markReady_afterReopen_startsNewCycleAndTellsAuthorOnce() {
    Complaint c = persisted(ComplaintStatus.IN_REVIEW);
    history(
        c,
        moved(ComplaintStatus.IN_REVIEW, ComplaintStatus.READY),
        moved(ComplaintStatus.FORWARDED, ComplaintStatus.RESOLVED),
        reopened(),
        moved(ComplaintStatus.OPEN, ComplaintStatus.IN_REVIEW));
    service.markReady(c.getId(), admin, true);
    verify(authorNotifier).notify(c, Kind.ACCEPTED);

    Complaint again = persisted(ComplaintStatus.IN_REVIEW);
    history(
        again,
        moved(ComplaintStatus.IN_REVIEW, ComplaintStatus.READY),
        reopened(),
        moved(ComplaintStatus.IN_REVIEW, ComplaintStatus.READY),
        moved(ComplaintStatus.READY, ComplaintStatus.IN_REVIEW));
    service.markReady(again.getId(), admin, true);
    verify(authorNotifier, never()).notify(again, Kind.ACCEPTED);
  }

  @Test
  void setDueDate_sameDate_doesNotTellAuthorAgain_butDifferentDateDoes() {
    when(clock.now()).thenReturn(Instant.parse("2026-12-29T12:00:00Z"));
    Complaint c = persisted(ComplaintStatus.FORWARDED);
    service.setDueDate(c.getId(), admin, LocalDate.of(2027, 1, 15), true);
    service.setDueDate(c.getId(), admin, LocalDate.of(2027, 1, 15), true);
    verify(authorNotifier, times(1)).notify(c, Kind.DUE_DATE_SET, "2027-01-15");
    service.setDueDate(c.getId(), admin, LocalDate.of(2027, 1, 20), true);
    verify(authorNotifier).notify(c, Kind.DUE_DATE_SET, "2027-01-20");
  }

  @Test
  void reject_tellsAuthorWithReason() {
    Complaint c = persisted(ComplaintStatus.IN_REVIEW);
    service.reject(c.getId(), admin, "  Duplicada da #40 ", true);
    verify(authorNotifier).notify(c, Kind.REJECTED, "Duplicada da #40");
  }

  @Test
  void setDueDate_tellsAuthorWithDate() {
    when(clock.now()).thenReturn(Instant.parse("2026-12-29T12:00:00Z"));
    Complaint c = persisted(ComplaintStatus.FORWARDED);
    service.setDueDate(c.getId(), admin, LocalDate.of(2027, 1, 15), true);
    verify(authorNotifier).notify(c, Kind.DUE_DATE_SET, "2027-01-15");
  }

  @Test
  void resolve_tellsAuthorWithNote() {
    when(clock.now()).thenReturn(Instant.parse("2026-12-29T12:00:00Z"));
    Complaint c = persisted(ComplaintStatus.FORWARDED);
    service.resolve(c.getId(), admin, "Trocada", true);
    verify(authorNotifier).notify(c, Kind.RESOLVED, "Trocada");
  }

  @Test
  void invalidTransition_doesNotNotify() {
    Complaint c = persisted(ComplaintStatus.OPEN);
    assertThatThrownBy(() -> service.resolve(c.getId(), admin, null, true));
    verifyNoInteractions(authorNotifier);
  }

  @Test
  void startReviewAndResponse_doNotNotify() {
    when(clock.now()).thenReturn(Instant.parse("2026-12-29T12:00:00Z"));
    service.startReview(persisted(ComplaintStatus.OPEN).getId(), admin, true);
    service.setSyndicResponse(persisted(ComplaintStatus.FORWARDED).getId(), admin, "Ok", true);
    verifyNoInteractions(authorNotifier);
  }

  // --- autor oculto sem COMPLAINT_AUTHOR_VIEW -------------------------------------------------

  private User user(UUID id, String name) {
    User u = mock(User.class);
    when(u.getId()).thenReturn(id);
    when(u.getFullName()).thenReturn(name);
    return u;
  }

  private Complaint withHistory() {
    Complaint c = persisted(ComplaintStatus.IN_REVIEW);
    ComplaintEvent created =
        ComplaintEvent.of(
            c.getId(), new ComplaintChange(ComplaintEventKind.CREATED, author, null, "OPEN"));
    ComplaintEvent review =
        ComplaintEvent.of(
            c.getId(),
            new ComplaintChange(ComplaintEventKind.STATUS_CHANGED, admin, "OPEN", "IN_REVIEW"));
    when(eventRepo.findByComplaintIdOrderByCreatedAtAsc(c.getId()))
        .thenReturn(List.of(created, review));
    User authorUser = user(author, "Maria Autora");
    User adminUser = user(admin, "Gestor");
    when(users.findAllById(any())).thenReturn(List.of(authorUser, adminUser));
    return c;
  }

  @Test
  void detail_withoutAuthorView_hidesAuthorUnitAndAuthorNameInHistory() {
    Complaint c = withHistory();

    var d = service.detail(c.getId(), false);

    assertThat(d.authorName()).isNull();
    assertThat(d.unitCode()).isNull();
    assertThat(d.events().get(0).byAuthor()).isTrue();
    assertThat(d.events().get(0).actorName()).isNull();
    assertThat(d.events().get(1).byAuthor()).isFalse();
    assertThat(d.events().get(1).actorName()).isEqualTo("Gestor");
    verifyNoInteractions(units);
  }

  @Test
  void detail_withAuthorView_showsAuthorEverywhere() {
    Unit u = mock(Unit.class);
    when(u.getCode()).thenReturn("T2-51");
    Complaint c = withHistory();
    when(units.findAllById(any())).thenReturn(List.of(u));

    var d = service.detail(c.getId(), true);

    assertThat(d.authorName()).isEqualTo("Maria Autora");
    assertThat(d.unitCode()).isEqualTo("T2-51");
    assertThat(d.events().get(0).actorName()).isEqualTo("Maria Autora");
  }

  @Test
  @SuppressWarnings("unchecked")
  void queue_withoutAuthorView_returnsRowsWithoutAuthorOrUnit() {
    Complaint c = persisted(ComplaintStatus.OPEN);
    when(repo.findAll(any(Specification.class), any(Pageable.class)))
        .thenReturn(new PageImpl<>(List.of(c)));
    when(views.toViews(any(), any())).thenReturn(List.of(mock(ComplaintView.class)));

    var page = service.queue(Set.of(), 0, 20, false);

    assertThat(page.getContent()).hasSize(1);
    assertThat(page.getContent().get(0).authorName()).isNull();
    assertThat(page.getContent().get(0).unitCode()).isNull();
    verifyNoInteractions(units);
    verify(users, never()).findAllById(any());
  }

  @Test
  void disapprove_onBehalfOfSyndic_notifiesAuthor() {
    Complaint c = persisted(ComplaintStatus.FORWARDED);
    service.disapprove(c.getId(), admin, "Área privativa", true);
    assertThat(c.getStatus()).isEqualTo(ComplaintStatus.DISAPPROVED);
    verify(authorNotifier).notify(c, Kind.DISAPPROVED, "Área privativa");
    verify(events).flush(c);
  }

  @Test
  void syndicActionsByManagement_areMarkedOnBehalf() {
    when(clock.now()).thenReturn(Instant.parse("2026-12-29T12:00:00Z"));
    Complaint c = persisted(ComplaintStatus.FORWARDED);
    List<ComplaintChange> flushed = new java.util.ArrayList<>();
    doAnswer(i -> flushed.addAll(((Complaint) i.getArgument(0)).drainChanges()))
        .when(events)
        .flush(any());
    service.setDueDate(c.getId(), admin, LocalDate.of(2027, 1, 15), true);
    service.setSyndicResponse(c.getId(), admin, "Ok", true);
    service.resolve(c.getId(), admin, null, true);
    assertThat(flushed).hasSize(3).allMatch(ComplaintChange::onBehalfOfSyndic);
  }
}
