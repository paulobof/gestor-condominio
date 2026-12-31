package br.com.condominio.feature.complaint;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.springframework.test.util.ReflectionTestUtils;

class ComplaintTest {

  private final UUID author = UUID.randomUUID();
  private final UUID admin = UUID.randomUUID();
  private final UUID unit = UUID.randomUUID();
  private final Instant now = Instant.parse("2026-10-17T15:00:00Z");
  private final LocalDate today = LocalDate.of(2026, 10, 17);

  private ComplaintFields fields(String description) {
    return new ComplaintFields(
        UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(), "hall do 5º", description);
  }

  private Complaint open() {
    Complaint c = Complaint.create(author, unit, fields("Parede descascando no hall"));
    c.drainChanges();
    return c;
  }

  private Complaint inStatus(ComplaintStatus s) {
    Complaint c = open();
    ReflectionTestUtils.setField(c, "status", s);
    return c;
  }

  @Test
  void create_startsOpen_trimsAndRecordsCreated() {
    Complaint c = Complaint.create(author, unit, fields("  Parede descascando no hall  "));
    assertThat(c.getStatus()).isEqualTo(ComplaintStatus.OPEN);
    assertThat(c.getDescription()).isEqualTo("Parede descascando no hall");
    assertThat(c.drainChanges())
        .singleElement()
        .extracting(ComplaintChange::kind)
        .isEqualTo(ComplaintEventKind.CREATED);
  }

  @Test
  void create_descriptionCountsCodePoints_notUtf16Units() {
    // 5 emojis = 10 UTF-16 units but only 5 code points (DB CHECK counts code points)
    String emojis = "😀".repeat(5);
    assertThatThrownBy(() -> Complaint.create(author, unit, fields(emojis)))
        .extracting("code")
        .isEqualTo("INVALID_INPUT");
  }

  @Test
  void create_blankOrShortDescription_isInvalidInput() {
    assertThatThrownBy(() -> Complaint.create(author, unit, fields("          ")))
        .extracting("code")
        .isEqualTo("INVALID_INPUT");
    assertThatThrownBy(() -> Complaint.create(author, unit, fields("curto")))
        .extracting("code")
        .isEqualTo("INVALID_INPUT");
  }

  @Test
  void create_tooLongDescriptionOrDetail_isInvalidInput() {
    assertThatThrownBy(() -> Complaint.create(author, unit, fields("x".repeat(2001))))
        .extracting("code")
        .isEqualTo("INVALID_INPUT");
    ComplaintFields longDetail =
        new ComplaintFields(
            UUID.randomUUID(),
            UUID.randomUUID(),
            UUID.randomUUID(),
            "y".repeat(201),
            "descrição ok");
    assertThatThrownBy(() -> Complaint.create(author, unit, longDetail))
        .extracting("code")
        .isEqualTo("INVALID_INPUT");
  }

  @Test
  void create_blankDetail_becomesNull() {
    ComplaintFields f =
        new ComplaintFields(
            UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(), "   ", "descrição ok aqui");
    assertThat(Complaint.create(author, unit, f).getLocationDetail()).isNull();
  }

  @Test
  void editByAuthor_onlyAuthorAndOnlyOpen() {
    Complaint c = open();
    c.editByAuthor(author, fields("Nova descrição do problema"));
    assertThat(c.getDescription()).isEqualTo("Nova descrição do problema");
    assertThat(c.drainChanges())
        .extracting(ComplaintChange::kind)
        .containsExactly(ComplaintEventKind.EDITED);

    assertThatThrownBy(() -> c.editByAuthor(UUID.randomUUID(), fields("outra descrição aqui")))
        .extracting("code")
        .isEqualTo("NOT_FOUND");

    Complaint reviewing = inStatus(ComplaintStatus.IN_REVIEW);
    assertThatThrownBy(() -> reviewing.editByAuthor(author, fields("outra descrição aqui")))
        .extracting("code")
        .isEqualTo("INVALID_STATE");
  }

  @Test
  void cancelByAuthor_untilForwarded() {
    open().cancelByAuthor(author);
    inStatus(ComplaintStatus.IN_REVIEW).cancelByAuthor(author);
    inStatus(ComplaintStatus.READY).cancelByAuthor(author);
    assertThatThrownBy(() -> inStatus(ComplaintStatus.FORWARDED).cancelByAuthor(author))
        .extracting("code")
        .isEqualTo("INVALID_STATE");
    assertThatThrownBy(() -> inStatus(ComplaintStatus.READY).cancelByAuthor(admin))
        .extracting("code")
        .isEqualTo("NOT_FOUND");
  }

  @Test
  void happyPath_openToResolved_recordsStatusChanges() {
    Complaint c = open();
    UUID batch = UUID.randomUUID();
    c.startReview(admin);
    c.markReady(admin);
    c.forward(admin, batch, now, DispatchChannel.EMAIL);
    c.setDueDate(admin, today.plusDays(10), today);
    c.resolve(admin, "Pintado", now.plusSeconds(60));

    assertThat(c.getStatus()).isEqualTo(ComplaintStatus.RESOLVED);
    assertThat(c.getBatchId()).isEqualTo(batch);
    assertThat(c.getForwardedAt()).isEqualTo(now);
    assertThat(c.getResolutionNote()).isEqualTo("Pintado");
    assertThat(c.drainChanges())
        .extracting(ComplaintChange::kind)
        .containsExactly(
            ComplaintEventKind.STATUS_CHANGED,
            ComplaintEventKind.STATUS_CHANGED,
            ComplaintEventKind.STATUS_CHANGED,
            ComplaintEventKind.DUE_DATE_SET,
            ComplaintEventKind.STATUS_CHANGED);
  }

  @Test
  void reopenReview_fromReady() {
    Complaint c = inStatus(ComplaintStatus.READY);
    c.reopenReview(admin);
    assertThat(c.getStatus()).isEqualTo(ComplaintStatus.IN_REVIEW);
  }

  @ParameterizedTest
  @EnumSource(
      value = ComplaintStatus.class,
      names = {"OPEN", "IN_REVIEW", "READY"})
  void reject_allowedBeforeForward(ComplaintStatus from) {
    Complaint c = inStatus(from);
    c.reject(admin, "  Duplicado do #12  ");
    assertThat(c.getStatus()).isEqualTo(ComplaintStatus.REJECTED);
    assertThat(c.getRejectionReason()).isEqualTo("Duplicado do #12");
  }

  @ParameterizedTest
  @EnumSource(
      value = ComplaintStatus.class,
      names = {"FORWARDED", "RESOLVED", "REJECTED"})
  void reject_notAllowedAfterForward(ComplaintStatus from) {
    assertThatThrownBy(() -> inStatus(from).reject(admin, "motivo"))
        .extracting("code")
        .isEqualTo("INVALID_STATE");
  }

  @Test
  void reject_blankReason_isInvalidInput() {
    assertThatThrownBy(() -> open().reject(admin, "   "))
        .extracting("code")
        .isEqualTo("INVALID_INPUT");
  }

  @Test
  void forward_onlyFromReady() {
    assertThatThrownBy(
            () ->
                inStatus(ComplaintStatus.IN_REVIEW)
                    .forward(admin, UUID.randomUUID(), now, DispatchChannel.OTHER))
        .extracting("code")
        .isEqualTo("INVALID_STATE");
  }

  @Test
  void editByAdmin_onlyInReviewOrReady() {
    inStatus(ComplaintStatus.IN_REVIEW).editByAdmin(admin, fields("ajustada pelo admin"));
    inStatus(ComplaintStatus.READY).editByAdmin(admin, fields("ajustada pelo admin"));
    assertThatThrownBy(() -> open().editByAdmin(admin, fields("ajustada pelo admin")))
        .extracting("code")
        .isEqualTo("INVALID_STATE");
  }

  @Test
  void setDueDate_todayAcceptedYesterdayRejected_onlyWhenForwarded() {
    Complaint c = inStatus(ComplaintStatus.FORWARDED);
    c.setDueDate(admin, today, today); // Review Focus #5
    assertThat(c.getDueDate()).isEqualTo(today);
    assertThatThrownBy(() -> c.setDueDate(admin, today.minusDays(1), today))
        .extracting("code")
        .isEqualTo("DUE_DATE_PAST");
    assertThatThrownBy(() -> inStatus(ComplaintStatus.READY).setDueDate(admin, today, today))
        .extracting("code")
        .isEqualTo("INVALID_STATE");
  }

  @Test
  void setDueDate_recordsOldAndNewValue() {
    Complaint c = inStatus(ComplaintStatus.FORWARDED);
    c.setDueDate(admin, today.plusDays(1), today);
    c.drainChanges();
    c.setDueDate(admin, today.plusDays(5), today);
    ComplaintChange ch = c.drainChanges().get(0);
    assertThat(ch.fromValue()).isEqualTo(today.plusDays(1).toString());
    assertThat(ch.toValue()).isEqualTo(today.plusDays(5).toString());
  }

  @Test
  void visibility_authorManagerOrBoardForUsersWithUnit() {
    Complaint c = open();
    UUID stranger = UUID.randomUUID();
    UUID unit = UUID.randomUUID();
    assertThat(c.isVisibleTo(author, null, false, true)).isTrue();
    assertThat(c.isVisibleTo(stranger, null, true, true)).isTrue();
    assertThat(c.isVisibleTo(stranger, unit, false, true)).isFalse();
    assertThat(inStatus(ComplaintStatus.FORWARDED).isVisibleTo(stranger, unit, false, true))
        .isTrue();
    assertThat(inStatus(ComplaintStatus.RESOLVED).isVisibleTo(stranger, unit, false, true))
        .isTrue();
    assertThat(inStatus(ComplaintStatus.REJECTED).isVisibleTo(stranger, unit, false, true))
        .isFalse();
    // mural é só para quem tem unidade
    assertThat(inStatus(ComplaintStatus.FORWARDED).isVisibleTo(stranger, null, false, true))
        .isFalse();
  }

  @Test
  void visibility_acceptedIsOnBoard_andLeavesItWhenStatusChangesBack() {
    UUID stranger = UUID.randomUUID();
    UUID otherUnit = UUID.randomUUID();
    Complaint c = inStatus(ComplaintStatus.READY);
    assertThat(c.isVisibleTo(stranger, otherUnit, false, true)).isTrue();
    assertThat(c.isVisibleTo(stranger, otherUnit, false, false)).isFalse(); // ex.: Convivência
    assertThat(c.isVisibleTo(stranger, null, false, true)).isFalse();

    c.reopenReview(admin);
    assertThat(c.isVisibleTo(stranger, otherUnit, false, true)).isFalse();

    Complaint rejected = inStatus(ComplaintStatus.READY);
    rejected.reject(admin, "Duplicada");
    assertThat(rejected.isVisibleTo(stranger, otherUnit, false, true)).isFalse();
  }

  @Test
  void onBoard_isExactlyAcceptedForwardedAndResolved() {
    for (ComplaintStatus s : ComplaintStatus.values()) {
      boolean expected =
          s == ComplaintStatus.READY
              || s == ComplaintStatus.FORWARDED
              || s == ComplaintStatus.RESOLVED;
      assertThat(inStatus(s).isOnBoard()).as(s.name()).isEqualTo(expected);
    }
  }

  @Test
  void visibility_typeHiddenFromBoard_onlyAuthorAndManager() {
    UUID stranger = UUID.randomUUID();
    UUID unit = UUID.randomUUID();
    Complaint c = inStatus(ComplaintStatus.FORWARDED);
    assertThat(c.isVisibleTo(stranger, unit, false, false)).isFalse();
    assertThat(c.isVisibleTo(author, null, false, false)).isTrue();
    assertThat(c.isVisibleTo(stranger, null, true, false)).isTrue();
  }

  @Test
  void requirePhotoEditableBy_authorAndOpen() {
    open().requirePhotoEditableBy(author);
    assertThatThrownBy(() -> open().requirePhotoEditableBy(UUID.randomUUID()))
        .extracting("code")
        .isEqualTo("NOT_FOUND");
    assertThatThrownBy(() -> inStatus(ComplaintStatus.IN_REVIEW).requirePhotoEditableBy(author))
        .extracting("code")
        .isEqualTo("INVALID_STATE");
  }

  @Test
  void syndicResponse_setEditClear_onlyAfterForward() {
    Complaint c = inStatus(ComplaintStatus.FORWARDED);
    c.updateSyndicResponse(admin, "  Orçamento aprovado, pintor vem dia 30.  ", now);
    assertThat(c.getSyndicResponse()).isEqualTo("Orçamento aprovado, pintor vem dia 30.");
    assertThat(c.getSyndicResponseAt()).isEqualTo(now);
    assertThat(c.drainChanges())
        .singleElement()
        .satisfies(
            ch -> {
              assertThat(ch.kind()).isEqualTo(ComplaintEventKind.RESPONSE_SET);
              assertThat(ch.toValue()).isNull(); // conteúdo não vai para o log
            });

    c.updateSyndicResponse(admin, "Orçamento aprovado, pintor vem dia 30.", now.plusSeconds(5));
    assertThat(c.drainChanges()).isEmpty(); // igual ao atual: nada muda
    assertThat(c.getSyndicResponseAt()).isEqualTo(now);

    c.updateSyndicResponse(admin, "   ", now.plusSeconds(10));
    assertThat(c.getSyndicResponse()).isNull();
    assertThat(c.getSyndicResponseAt()).isNull();

    Complaint resolved = inStatus(ComplaintStatus.RESOLVED);
    resolved.updateSyndicResponse(admin, "Concluído.", now);
    assertThat(resolved.getSyndicResponse()).isEqualTo("Concluído.");
  }

  @Test
  void syndicResponse_beforeForward_isInvalidState() {
    assertThatThrownBy(() -> inStatus(ComplaintStatus.READY).updateSyndicResponse(admin, "x", now))
        .extracting("code")
        .isEqualTo("INVALID_STATE");
  }

  @Test
  void syndicResponse_tooLong_isInvalidInput() {
    assertThatThrownBy(
            () ->
                inStatus(ComplaintStatus.FORWARDED)
                    .updateSyndicResponse(admin, "x".repeat(2001), now))
        .extracting("code")
        .isEqualTo("INVALID_INPUT");
  }

  // --- fase 2 -------------------------------------------------------------------------------

  @Test
  void disapprove_fromForwarded_withReason_isTerminal() {
    Complaint c = inStatus(ComplaintStatus.FORWARDED);
    c.disapprove(admin, "  Fora da alçada do condomínio ", true);
    assertThat(c.getStatus()).isEqualTo(ComplaintStatus.DISAPPROVED);
    assertThat(c.getDisapprovalReason()).isEqualTo("Fora da alçada do condomínio");
    ComplaintChange ch = c.drainChanges().get(0);
    assertThat(ch.kind()).isEqualTo(ComplaintEventKind.STATUS_CHANGED);
    assertThat(ch.toValue()).isEqualTo("DISAPPROVED");
    assertThat(ch.onBehalfOfSyndic()).isTrue();
  }

  @Test
  void disapprove_requiresReasonAndForwarded() {
    assertThatThrownBy(() -> inStatus(ComplaintStatus.FORWARDED).disapprove(admin, " ", false))
        .extracting("code")
        .isEqualTo("INVALID_INPUT");
    assertThatThrownBy(() -> inStatus(ComplaintStatus.READY).disapprove(admin, "x", false))
        .extracting("code")
        .isEqualTo("INVALID_STATE");
  }

  @Test
  void syndicActions_recordWhoRegistered() {
    Complaint c = inStatus(ComplaintStatus.FORWARDED);
    c.setDueDate(admin, today.plusDays(3), today, true);
    c.updateSyndicResponse(author, "Vamos pintar", now, false);
    c.resolve(admin, null, now, true);
    var changes = c.drainChanges();
    assertThat(changes)
        .extracting(ComplaintChange::onBehalfOfSyndic)
        .containsExactly(true, false, true);
  }

  @ParameterizedTest
  @EnumSource(
      value = ComplaintStatus.class,
      names = {"RESOLVED", "DISAPPROVED", "REJECTED"})
  void reopen_byAuthor_fromFinalStatuses_goesBackToOpen(ComplaintStatus from) {
    Complaint c = inStatus(from);
    ReflectionTestUtils.setField(c, "dueDate", today);
    ReflectionTestUtils.setField(c, "resolutionNote", "nota");
    ReflectionTestUtils.setField(c, "ratingScore", (short) 2);
    c.reopen(author, "  Voltou a vazar  ");
    assertThat(c.getStatus()).isEqualTo(ComplaintStatus.OPEN);
    assertThat(c.getReopenReason()).isEqualTo("Voltou a vazar");
    assertThat(c.getDueDate()).isNull();
    assertThat(c.getResolutionNote()).isNull();
    assertThat(c.getRatingScore()).isNull();
    ComplaintChange ch = c.drainChanges().get(0);
    assertThat(ch.kind()).isEqualTo(ComplaintEventKind.REOPENED);
    assertThat(ch.fromValue()).isEqualTo(from.name());
    assertThat(ch.toValue()).isEqualTo("OPEN");
  }

  @Test
  void reopen_rules() {
    assertThatThrownBy(() -> inStatus(ComplaintStatus.RESOLVED).reopen(admin, "x"))
        .extracting("code")
        .isEqualTo("NOT_FOUND");
    assertThatThrownBy(() -> inStatus(ComplaintStatus.FORWARDED).reopen(author, "x"))
        .extracting("code")
        .isEqualTo("INVALID_STATE");
    assertThatThrownBy(() -> inStatus(ComplaintStatus.RESOLVED).reopen(author, ""))
        .extracting("code")
        .isEqualTo("INVALID_INPUT");
  }

  @Test
  void rate_byAuthorAfterResolved_isEditable() {
    Complaint c = inStatus(ComplaintStatus.RESOLVED);
    c.rate(author, 4, " Rápido ", now);
    c.rate(author, 5, null, now);
    assertThat(c.getRatingScore()).isEqualTo((short) 5);
    assertThat(c.getRatingComment()).isNull();
    assertThat(c.getRatedAt()).isEqualTo(now);
    assertThat(c.drainChanges())
        .extracting(ComplaintChange::kind)
        .containsOnly(ComplaintEventKind.RATED);
  }

  @Test
  void rate_rules() {
    assertThatThrownBy(() -> inStatus(ComplaintStatus.FORWARDED).rate(author, 3, null, now))
        .extracting("code")
        .isEqualTo("INVALID_STATE");
    assertThatThrownBy(() -> inStatus(ComplaintStatus.RESOLVED).rate(author, 6, null, now))
        .extracting("code")
        .isEqualTo("INVALID_INPUT");
    assertThatThrownBy(() -> inStatus(ComplaintStatus.RESOLVED).rate(admin, 3, null, now))
        .extracting("code")
        .isEqualTo("NOT_FOUND");
  }

  @Test
  void charge_onlyForwarded_recordsEventAndDate() {
    Complaint c = inStatus(ComplaintStatus.FORWARDED);
    c.charge(admin, now, DispatchChannel.EMAIL);
    assertThat(c.getLastChargedAt()).isEqualTo(now);
    assertThat(c.drainChanges())
        .extracting(ComplaintChange::kind)
        .containsExactly(ComplaintEventKind.CHARGED);
    assertThatThrownBy(
            () -> inStatus(ComplaintStatus.RESOLVED).charge(admin, now, DispatchChannel.EMAIL))
        .extracting("code")
        .isEqualTo("INVALID_STATE");
  }

  @Test
  void visibility_sameUnitResidentsSeeEachOther_otherUnitDoesNot() {
    UUID neighbor = UUID.randomUUID();
    Complaint c = inStatus(ComplaintStatus.IN_REVIEW);
    assertThat(c.isVisibleTo(neighbor, unit, false, false)).isTrue();
    assertThat(c.isVisibleTo(neighbor, UUID.randomUUID(), false, true)).isFalse();
    assertThat(c.isSameUnit(unit)).isTrue();
  }

  @Test
  void forwardAndCharge_recordTheChannel_otherChangesDoNot() {
    Complaint c = inStatus(ComplaintStatus.READY);
    c.forward(admin, UUID.randomUUID(), now, DispatchChannel.EMAIL);
    c.charge(admin, now, DispatchChannel.WHATSAPP);
    c.setDueDate(admin, today, today);
    assertThat(c.drainChanges())
        .extracting(ComplaintChange::channel)
        .containsExactly(DispatchChannel.EMAIL, DispatchChannel.WHATSAPP, null);
  }
}
