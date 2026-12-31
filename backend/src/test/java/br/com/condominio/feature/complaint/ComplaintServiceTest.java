package br.com.condominio.feature.complaint;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

import br.com.condominio.feature.activity.ActivityAction;
import br.com.condominio.feature.activity.ActivityNotifier;
import br.com.condominio.feature.complaint.catalog.ComplaintCatalogService;
import br.com.condominio.feature.complaint.notify.ComplaintAuthorNotice;
import br.com.condominio.feature.complaint.notify.ComplaintAuthorNotifier;
import br.com.condominio.shared.time.Clock;
import br.com.condominio.shared.web.FrontendLinks;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.mockito.ArgumentCaptor;
import org.springframework.data.domain.*;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.test.util.ReflectionTestUtils;

class ComplaintServiceTest {

  private ComplaintRepository repo;
  private ComplaintCatalogService catalog;
  private ComplaintEventWriter events;
  private ComplaintViewAssembler views;
  private ComplaintPhotoRepository photos;
  private ComplaintProperties props;
  private Clock clock;
  private ActivityNotifier activity;
  private FrontendLinks links;
  private ComplaintAuthorNotifier authorNotifier;
  private final Instant now = Instant.parse("2026-12-29T15:00:00Z");
  private ComplaintService service;

  private final UUID author = UUID.randomUUID();
  private final UUID stranger = UUID.randomUUID();
  private final UUID unit = UUID.randomUUID();
  private final UUID otherUnit = UUID.randomUUID();

  @BeforeEach
  void setUp() {
    repo = mock(ComplaintRepository.class);
    catalog = mock(ComplaintCatalogService.class);
    events = mock(ComplaintEventWriter.class);
    views = mock(ComplaintViewAssembler.class);
    photos = mock(ComplaintPhotoRepository.class);
    props = new ComplaintProperties();
    clock = mock(Clock.class);
    when(clock.now()).thenReturn(now);
    activity = mock(ActivityNotifier.class);
    when(catalog.isShownOnBoard(any())).thenReturn(true);
    authorNotifier = mock(ComplaintAuthorNotifier.class);
    when(views.toView(any(Complaint.class), any()))
        .thenReturn(ComplaintControllerWebTest.view(ComplaintStatus.OPEN));
    links = mock(FrontendLinks.class);
    service =
        new ComplaintService(
            repo, catalog, events, views, photos, props, clock, activity, links, authorNotifier);
    // simula o UUID que o Hibernate atribui no persist
    when(repo.saveAndFlush(any(Complaint.class)))
        .thenAnswer(
            i -> {
              Complaint c = i.getArgument(0);
              ReflectionTestUtils.setField(c, "id", UUID.randomUUID());
              return c;
            });
  }

  private ComplaintFields fields() {
    return new ComplaintFields(
        UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(), null, "Lâmpada queimada na G1");
  }

  private Complaint persisted(ComplaintStatus status) {
    Complaint c = Complaint.create(author, unit, fields());
    c.drainChanges();
    ReflectionTestUtils.setField(c, "id", UUID.randomUUID());
    ReflectionTestUtils.setField(c, "status", status);
    when(repo.findById(c.getId())).thenReturn(Optional.of(c));
    when(repo.findByIdForUpdate(c.getId())).thenReturn(Optional.of(c));
    return c;
  }

  @Test
  void create_withoutUnit_isNoUnit() {
    assertThatThrownBy(() -> service.create(author, null, fields()))
        .extracting("code")
        .isEqualTo("NO_UNIT");
    verifyNoInteractions(repo);
  }

  @Test
  void create_dailyLimitReached_isTooManyAndNothingSaved() {
    props.setMaxPerDay(3);
    when(repo.countCreatedSinceIncludingCancelled(author, now.minus(Duration.ofHours(24))))
        .thenReturn(3L);
    assertThatThrownBy(() -> service.create(author, unit, fields()))
        .isInstanceOf(ComplaintException.class)
        .hasMessageContaining("3 reclamações nas últimas 24 horas")
        .extracting("code")
        .isEqualTo("DAILY_LIMIT");
    verify(repo, never()).saveAndFlush(any());
  }

  @Test
  void create_belowDailyLimit_saves() {
    when(repo.countCreatedSinceIncludingCancelled(eq(author), any())).thenReturn(9L);
    service.create(author, unit, fields());
    verify(repo).saveAndFlush(any(Complaint.class));
  }

  @Test
  void create_alertsManagementGroup_withCodeTypeAndPlaceOnly() {
    when(views.toView(any(Complaint.class), eq(author)))
        .thenReturn(ComplaintControllerWebTest.view(ComplaintStatus.OPEN));
    when(links.adminComplaint(any())).thenReturn("https://app/admin/reclamacoes/x");

    service.create(author, unit, fields());

    // Sem descrição, sem complemento do local, sem autor (actor nulo = nem o papel aparece).
    verify(activity)
        .notify(
            ActivityAction.CREATED,
            "Reclamação",
            "#123 · Manutenção / Pintura · Torre 2",
            null,
            "https://app/admin/reclamacoes/x");
  }

  @Test
  void create_rejected_doesNotAlert() {
    assertThatThrownBy(() -> service.create(author, null, fields()));
    verifyNoInteractions(activity, authorNotifier);
  }

  @Test
  void create_confirmsReceiptToAuthor() {
    service.create(author, unit, fields());
    verify(authorNotifier).notify(any(Complaint.class), eq(ComplaintAuthorNotice.Kind.RECEIVED));
  }

  @Test
  void dailyLimit_defaultsToTen() {
    assertThat(new ComplaintProperties().getMaxPerDay()).isEqualTo(10);
  }

  @Test
  void create_validatesCatalogSavesAndFlushesEvents() {
    ComplaintFields f = fields();
    service.create(author, unit, f);

    verify(catalog).requireUsable(f.typeId(), f.subtypeId(), f.locationId(), Set.of());
    verify(repo).saveAndFlush(any(Complaint.class));
    verify(events).flush(any(Complaint.class));
    verify(views).toView(any(Complaint.class), eq(author));
  }

  @Test
  void get_strangerNotOnBoard_isNotFound() {
    Complaint c = persisted(ComplaintStatus.IN_REVIEW);
    assertThatThrownBy(() -> service.get(c.getId(), stranger, otherUnit, false))
        .extracting("code")
        .isEqualTo("NOT_FOUND");
  }

  @Test
  void get_typeHiddenFromBoard_strangerWithUnit_isNotFound() {
    Complaint c = persisted(ComplaintStatus.FORWARDED);
    when(catalog.isShownOnBoard(c.getTypeId())).thenReturn(false);
    assertThatThrownBy(() -> service.get(c.getId(), stranger, otherUnit, false))
        .extracting("code")
        .isEqualTo("NOT_FOUND");
  }

  @Test
  void get_sameUnitNeighbor_seesEvenOutsideBoard() {
    Complaint c = persisted(ComplaintStatus.IN_REVIEW);
    service.get(c.getId(), stranger, unit, false);
    verify(views).toView(c, stranger);
  }

  @Test
  void get_otherUnit_outsideBoard_isNotFound_IDOR() {
    Complaint c = persisted(ComplaintStatus.OPEN);
    when(catalog.isShownOnBoard(c.getTypeId())).thenReturn(false);
    assertThatThrownBy(() -> service.get(c.getId(), stranger, otherUnit, false))
        .extracting("code")
        .isEqualTo("NOT_FOUND");
  }

  @Test
  void unit_listsComplaintsOfTheWholeUnit() {
    Complaint c = persisted(ComplaintStatus.IN_REVIEW);
    when(repo.findByAuthorUnitIdOrderByCreatedAtDesc(unit)).thenReturn(List.of(c));
    service.unit(stranger, unit);
    verify(views).toViews(List.of(c), stranger);
  }

  @Test
  void unit_withoutUnit_isNoUnit() {
    assertThatThrownBy(() -> service.unit(stranger, null)).extracting("code").isEqualTo("NO_UNIT");
  }

  @Test
  void reopen_byAuthor_flushesAndAlertsManagement() {
    Complaint c = persisted(ComplaintStatus.RESOLVED);
    when(links.adminComplaint(any())).thenReturn("https://app/admin/reclamacoes/x");
    service.reopen(c.getId(), author, "Voltou a vazar");
    assertThat(c.getStatus()).isEqualTo(ComplaintStatus.OPEN);
    verify(events).flush(c);
    verify(activity)
        .notify(
            ActivityAction.UPDATED,
            "Reclamação reaberta",
            "#123",
            null,
            "https://app/admin/reclamacoes/x");
  }

  @Test
  void reopen_byNeighbor_isNotFound() {
    Complaint c = persisted(ComplaintStatus.RESOLVED);
    assertThatThrownBy(() -> service.reopen(c.getId(), stranger, "x"))
        .extracting("code")
        .isEqualTo("NOT_FOUND");
    verifyNoInteractions(activity);
  }

  @Test
  void rate_byAuthor_storesScore() {
    Complaint c = persisted(ComplaintStatus.RESOLVED);
    service.rate(c.getId(), author, 4, "Bom");
    assertThat(c.getRatingScore()).isEqualTo((short) 4);
    assertThat(c.getRatedAt()).isEqualTo(now);
    verify(events).flush(c);
  }

  @Test
  void get_typeHiddenFromBoard_authorStillSees() {
    Complaint c = persisted(ComplaintStatus.FORWARDED);
    when(catalog.isShownOnBoard(c.getTypeId())).thenReturn(false);
    service.get(c.getId(), author, unit, false);
    verify(views).toView(c, author);
  }

  @Test
  void get_strangerWithUnitOnBoard_isVisible() {
    Complaint c = persisted(ComplaintStatus.FORWARDED);
    service.get(c.getId(), stranger, otherUnit, false);
    verify(views).toView(c, stranger);
  }

  @Test
  void get_accepted_strangerWithUnit_isVisible() {
    Complaint c = persisted(ComplaintStatus.READY);
    service.get(c.getId(), stranger, otherUnit, false);
    verify(views).toView(c, stranger);
  }

  @Test
  void get_acceptedOfHiddenType_strangerWithUnit_isNotFound() {
    Complaint c = persisted(ComplaintStatus.READY);
    when(catalog.isShownOnBoard(c.getTypeId())).thenReturn(false);
    assertThatThrownBy(() -> service.get(c.getId(), stranger, otherUnit, false))
        .extracting("code")
        .isEqualTo("NOT_FOUND");
  }

  @Test
  void get_accepted_strangerWithoutUnit_isNoUnit() {
    Complaint c = persisted(ComplaintStatus.READY);
    assertThatThrownBy(() -> service.get(c.getId(), stranger, null, false))
        .extracting("code")
        .isEqualTo("NO_UNIT");
    verifyNoInteractions(views);
  }

  @Test
  void get_strangerWithoutUnitOnBoard_isNoUnit() {
    Complaint c = persisted(ComplaintStatus.RESOLVED);
    assertThatThrownBy(() -> service.get(c.getId(), stranger, null, false))
        .extracting("code")
        .isEqualTo("NO_UNIT");
    verifyNoInteractions(views);
  }

  @Test
  void get_withoutUnit_unknownId_isNoUnit_soExistenceIsNotRevealed() {
    UUID id = UUID.randomUUID();
    when(repo.findById(id)).thenReturn(Optional.empty());
    assertThatThrownBy(() -> service.get(id, stranger, null, false))
        .extracting("code")
        .isEqualTo("NO_UNIT");
  }

  @Test
  void get_authorWithoutUnit_seesOwnComplaint() {
    Complaint c = persisted(ComplaintStatus.IN_REVIEW);
    service.get(c.getId(), author, null, false);
    verify(views).toView(c, author);
  }

  @Test
  void get_managerWithoutUnit_seesAnyComplaint() {
    Complaint c = persisted(ComplaintStatus.OPEN);
    service.get(c.getId(), stranger, null, true);
    verify(views).toView(c, stranger);
  }

  @Test
  void get_unknownId_isNotFound() {
    UUID id = UUID.randomUUID();
    when(repo.findById(id)).thenReturn(Optional.empty());
    assertThatThrownBy(() -> service.get(id, author, unit, false))
        .extracting("code")
        .isEqualTo("NOT_FOUND");
  }

  @Test
  void update_byStranger_isNotFound_withoutTouchingCatalog() {
    Complaint c = persisted(ComplaintStatus.OPEN);
    assertThatThrownBy(() -> service.update(c.getId(), stranger, fields()))
        .extracting("code")
        .isEqualTo("NOT_FOUND");
    verifyNoInteractions(catalog);
  }

  @Test
  void update_byAuthor_grandfathersCurrentCatalogIds() {
    Complaint c = persisted(ComplaintStatus.OPEN);
    Set<UUID> current = c.usedCatalogIds();
    ComplaintFields f = fields();

    service.update(c.getId(), author, f);

    verify(catalog).requireUsable(f.typeId(), f.subtypeId(), f.locationId(), current);
    verify(events).flush(c);
    assertThat(c.getTypeId()).isEqualTo(f.typeId());
  }

  @Test
  void cancel_softDeletesOpenComplaint() {
    Complaint c = persisted(ComplaintStatus.OPEN);
    service.cancel(c.getId(), author);
    verify(events).flush(c);
    verify(repo).delete(c);
  }

  @Test
  void cancel_softDeletesPhotosTooUnderLock() {
    Complaint c = persisted(ComplaintStatus.OPEN);
    ComplaintPhoto p1 = ComplaintPhoto.create(c.getId(), "k1", "image/jpeg", 10, 0);
    ComplaintPhoto p2 = ComplaintPhoto.create(c.getId(), "k2", "image/png", 10, 1);
    ReflectionTestUtils.setField(p1, "id", UUID.randomUUID());
    ReflectionTestUtils.setField(p2, "id", UUID.randomUUID());
    when(photos.findByComplaintIdOrderByOrdering(c.getId())).thenReturn(List.of(p1, p2));

    service.cancel(c.getId(), author);

    verify(repo).findByIdForUpdate(c.getId());
    verify(photos).delete(p1);
    verify(photos).delete(p2);
  }

  @Test
  void cancel_byStranger_keepsPhotos() {
    Complaint c = persisted(ComplaintStatus.OPEN);
    assertThatThrownBy(() -> service.cancel(c.getId(), stranger))
        .extracting("code")
        .isEqualTo("NOT_FOUND");
    verify(photos, never()).delete(any());
  }

  @Test
  void mine_listsAuthorComplaints() {
    Complaint c = persisted(ComplaintStatus.REJECTED);
    when(repo.findByAuthorUserIdOrderByCreatedAtDesc(author)).thenReturn(List.of(c));
    service.mine(author);
    verify(views).toViews(List.of(c), author);
  }

  @Test
  void board_withoutUnitAndWithoutManage_isNoUnit() {
    assertThatThrownBy(() -> service.board(author, null, false, null, null, null, 0, 20))
        .extracting("code")
        .isEqualTo("NO_UNIT");
  }

  @Test
  @SuppressWarnings("unchecked")
  void board_managerWithoutUnit_isAllowed() {
    when(repo.findAll(any(Specification.class), any(Pageable.class)))
        .thenReturn(new PageImpl<>(List.of()));
    service.board(author, null, true, null, null, null, 0, 20);
    verify(repo).findAll(any(Specification.class), any(Pageable.class));
  }

  @ParameterizedTest
  @EnumSource(
      value = ComplaintStatus.class,
      names = {"OPEN", "IN_REVIEW", "REJECTED", "DISAPPROVED"})
  void board_statusOutsideBoard_isInvalidInput(ComplaintStatus status) {
    assertThatThrownBy(() -> service.board(author, unit, false, null, null, status, 0, 20))
        .extracting("code")
        .isEqualTo("INVALID_INPUT");
    verify(repo, never()).findAll(any(Specification.class), any(Pageable.class));
  }

  @Test
  @SuppressWarnings("unchecked")
  void board_acceptedFilter_isAllowed() {
    when(repo.findAll(any(Specification.class), any(Pageable.class)))
        .thenReturn(new PageImpl<>(List.of()));
    service.board(author, unit, false, null, null, ComplaintStatus.READY, 0, 20);
    verify(repo).findAll(any(Specification.class), any(Pageable.class));
  }

  @Test
  @SuppressWarnings("unchecked")
  void board_sortsForwardedBeforeResolved_thenMostRecent() {
    when(repo.findAll(any(Specification.class), any(Pageable.class)))
        .thenReturn(new PageImpl<>(List.of()));
    ArgumentCaptor<Pageable> pageable = ArgumentCaptor.forClass(Pageable.class);

    service.board(author, unit, false, null, null, null, 2, 500);

    verify(repo).findAll(any(Specification.class), pageable.capture());
    Pageable p = pageable.getValue();
    assertThat(p.getPageNumber()).isEqualTo(2);
    assertThat(p.getPageSize()).isEqualTo(100);
    assertThat(p.getSort().getOrderFor("status").getDirection()).isEqualTo(Sort.Direction.ASC);
    assertThat(p.getSort().getOrderFor("forwardedAt").getDirection())
        .isEqualTo(Sort.Direction.DESC);
    assertThat(p.getSort().getOrderFor("createdAt").getDirection()).isEqualTo(Sort.Direction.DESC);
    assertThat(p.getSort().getOrderFor("id").getDirection()).isEqualTo(Sort.Direction.ASC);
  }
}
