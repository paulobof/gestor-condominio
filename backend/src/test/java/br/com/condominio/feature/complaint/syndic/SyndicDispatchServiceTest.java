package br.com.condominio.feature.complaint.syndic;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

import br.com.condominio.feature.activity.ActivityAction;
import br.com.condominio.feature.activity.ActivityNotifier;
import br.com.condominio.feature.complaint.*;
import br.com.condominio.feature.complaint.batch.ComplaintBatchService;
import br.com.condominio.feature.complaint.batch.dto.ComplaintBatchView;
import br.com.condominio.feature.complaint.catalog.CatalogIndex;
import br.com.condominio.feature.complaint.catalog.ComplaintCatalogService;
import br.com.condominio.feature.complaint.email.ComplaintEmailRenderer;
import br.com.condominio.feature.setting.AppSetting;
import br.com.condominio.feature.setting.AppSettingRepository;
import br.com.condominio.feature.whatsapp.WhatsAppTemplate;
import br.com.condominio.shared.time.Clock;
import br.com.condominio.shared.web.FrontendLinks;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.test.util.ReflectionTestUtils;

class SyndicDispatchServiceTest {

  private ComplaintRepository repo;
  private ComplaintBatchService batches;
  private SyndicContactService contacts;
  private ComplaintEventWriter events;
  private ApplicationEventPublisher publisher;
  private ActivityNotifier activity;
  private AppSettingRepository settings;
  private SyndicEmailService emails;
  private SyndicDispatchService service;

  private final UUID admin = UUID.randomUUID();
  // 2026-12-30 09:00 em São Paulo
  private final Instant now = Instant.parse("2026-12-30T12:00:00Z");
  private final LocalDate today = LocalDate.of(2026, 12, 30);
  private final SyndicContact userContact =
      new SyndicContact(SyndicContact.Source.USER, "11988887777");

  @BeforeEach
  void setUp() {
    repo = mock(ComplaintRepository.class);
    batches = mock(ComplaintBatchService.class);
    contacts = mock(SyndicContactService.class);
    ComplaintCatalogService catalog = mock(ComplaintCatalogService.class);
    events = mock(ComplaintEventWriter.class);
    publisher = mock(ApplicationEventPublisher.class);
    activity = mock(ActivityNotifier.class);
    FrontendLinks links = mock(FrontendLinks.class);
    settings = mock(AppSettingRepository.class);
    emails = mock(SyndicEmailService.class);
    Clock clock = mock(Clock.class);
    when(clock.now()).thenReturn(now);
    when(links.syndicComplaints()).thenReturn("https://app/sindica/reclamacoes");
    when(links.adminComplaints()).thenReturn("https://app/admin/reclamacoes");
    CatalogIndex idx = mock(CatalogIndex.class);
    when(idx.typeName(any())).thenReturn("Manutenção");
    when(idx.subtypeName(any())).thenReturn("Pintura");
    when(idx.locationName(any())).thenReturn("Torre 2");
    when(catalog.index(any(), any(), any())).thenReturn(idx);
    service =
        new SyndicDispatchService(
            repo,
            batches,
            contacts,
            catalog,
            events,
            publisher,
            activity,
            links,
            settings,
            clock,
            emails,
            new ComplaintEmailRenderer());
  }

  private Complaint complaint(long code, ComplaintStatus status, LocalDate due, String response) {
    Complaint c =
        Complaint.create(
            UUID.randomUUID(),
            UUID.randomUUID(),
            new ComplaintFields(
                UUID.randomUUID(),
                UUID.randomUUID(),
                UUID.randomUUID(),
                null,
                "Parede descascando"));
    c.drainChanges();
    ReflectionTestUtils.setField(c, "id", UUID.randomUUID());
    ReflectionTestUtils.setField(c, "code", code);
    ReflectionTestUtils.setField(c, "status", status);
    ReflectionTestUtils.setField(c, "dueDate", due);
    ReflectionTestUtils.setField(c, "syndicResponse", response);
    return c;
  }

  private SyndicMessage published() {
    ArgumentCaptor<Object> cap = ArgumentCaptor.forClass(Object.class);
    verify(publisher).publishEvent(cap.capture());
    return (SyndicMessage) cap.getValue();
  }

  // --- enviar lote ---

  @Test
  void sendBatch_confirmsBatchAndPublishesText_withLinkForAppUser() {
    when(contacts.require()).thenReturn(userContact);
    List<UUID> ids = List.of(UUID.randomUUID());
    when(batches.create(ids, "TEXTO", admin, DispatchChannel.WHATSAPP))
        .thenReturn(
            new ComplaintBatchView(
                UUID.randomUUID(), now, "Gestor", 1, "TEXTO", DispatchChannel.WHATSAPP));
    service.sendBatch(ids, "TEXTO", admin);
    SyndicMessage m = published();
    assertThat(m.phone()).isEqualTo("11988887777");
    assertThat(m.template()).isEqualTo(WhatsAppTemplate.COMPLAINT_SYNDIC_BATCH);
    assertThat(m.data())
        .containsEntry("text", "TEXTO")
        .containsEntry("link", "https://app/sindica/reclamacoes");
  }

  @Test
  void sendBatch_settingNumber_hasNoLink() {
    when(contacts.require())
        .thenReturn(new SyndicContact(SyndicContact.Source.SETTING, "11977776666"));
    when(batches.create(any(), any(), any(), any()))
        .thenReturn(
            new ComplaintBatchView(
                UUID.randomUUID(), now, "Gestor", 1, "TEXTO", DispatchChannel.WHATSAPP));
    service.sendBatch(List.of(UUID.randomUUID()), "TEXTO", admin);
    assertThat(published().data()).doesNotContainKey("link");
  }

  @Test
  void sendBatch_stale_publishesNothing() {
    when(contacts.require()).thenReturn(userContact);
    when(batches.create(any(), any(), any(), any()))
        .thenThrow(new ComplaintException("BATCH_STALE", "mudou"));
    assertThatThrownBy(() -> service.sendBatch(List.of(UUID.randomUUID()), "VELHO", admin))
        .extracting("code")
        .isEqualTo("BATCH_STALE");
    verifyNoInteractions(publisher);
  }

  @Test
  void sendBatch_withoutContact_failsBeforeConfirming() {
    when(contacts.require()).thenThrow(new ComplaintException("NO_SYNDIC_CONTACT", "x"));
    assertThatThrownBy(() -> service.sendBatch(List.of(UUID.randomUUID()), "T", admin))
        .extracting("code")
        .isEqualTo("NO_SYNDIC_CONTACT");
    verifyNoInteractions(batches, publisher);
  }

  @Test
  void sendBatch_requiresExpectedText() {
    assertThatThrownBy(() -> service.sendBatch(List.of(UUID.randomUUID()), null, admin))
        .extracting("code")
        .isEqualTo("INVALID_INPUT");
    verifyNoInteractions(batches, publisher);
  }

  // --- cobrar ---

  @Test
  void charge_noResponseOrOverdue_recordsAndSendsOneList() {
    when(contacts.require()).thenReturn(userContact);
    Complaint a = complaint(12, ComplaintStatus.FORWARDED, null, null);
    Complaint b = complaint(15, ComplaintStatus.FORWARDED, today.minusDays(1), "Vamos ver");
    when(repo.findAllById(any())).thenReturn(List.of(a, b));
    var result = service.charge(List.of(a.getId(), b.getId()), admin);
    assertThat(result.count()).isEqualTo(2);
    assertThat(a.getLastChargedAt()).isEqualTo(now);
    assertThat(b.getLastChargedAt()).isEqualTo(now);
    verify(events).flush(a);
    verify(events).flush(b);
    SyndicMessage m = published();
    assertThat(m.template()).isEqualTo(WhatsAppTemplate.COMPLAINT_SYNDIC_CHARGE);
    assertThat(m.data().get("items"))
        .isEqualTo(
            "• #12 · Manutenção / Pintura · Torre 2\n"
                + "• #15 · Manutenção / Pintura · Torre 2 · prazo 29/12/2026");
  }

  @Test
  void charge_answeredAndWithinDeadline_isInvalid_andNothingChanges() {
    when(contacts.require()).thenReturn(userContact);
    Complaint ok = complaint(12, ComplaintStatus.FORWARDED, null, null);
    Complaint answered = complaint(15, ComplaintStatus.FORWARDED, today, "Pintor amanhã");
    when(repo.findAllById(any())).thenReturn(List.of(ok, answered));
    assertThatThrownBy(() -> service.charge(List.of(ok.getId(), answered.getId()), admin))
        .extracting("code")
        .isEqualTo("INVALID_STATE");
    assertThat(ok.getLastChargedAt()).isNull();
    verifyNoInteractions(publisher, events);
  }

  @Test
  void charge_notForwarded_isInvalid() {
    when(contacts.require()).thenReturn(userContact);
    Complaint c = complaint(12, ComplaintStatus.RESOLVED, null, null);
    when(repo.findAllById(any())).thenReturn(List.of(c));
    assertThatThrownBy(() -> service.charge(List.of(c.getId()), admin))
        .extracting("code")
        .isEqualTo("INVALID_STATE");
  }

  // --- prazo vencido ---

  @Test
  void alertOverdue_firstRunOfDay_alertsGroupAndSyndic_andMarksDay() {
    AppSetting mark = AppSetting.of(SyndicDispatchService.OVERDUE_MARK, "2026-12-29", null);
    when(settings.findByKeyForUpdate(SyndicDispatchService.OVERDUE_MARK))
        .thenReturn(Optional.of(mark));
    Complaint c = complaint(12, ComplaintStatus.FORWARDED, today.minusDays(2), null);
    when(repo.findByStatusAndDueDateBeforeOrderByDueDateAsc(ComplaintStatus.FORWARDED, today))
        .thenReturn(List.of(c));
    when(contacts.resolve()).thenReturn(userContact);

    assertThat(service.alertOverdue()).isEqualTo(1);

    assertThat(mark.getValue()).isEqualTo("2026-12-30");
    verify(activity)
        .notify(
            ActivityAction.ALERT,
            "Reclamações com prazo vencido",
            "#12",
            null,
            "https://app/admin/reclamacoes");
    SyndicMessage m = published();
    assertThat(m.template()).isEqualTo(WhatsAppTemplate.COMPLAINT_SYNDIC_OVERDUE);
    assertThat((String) m.data().get("items")).contains("#12").contains("prazo 28/12/2026");
  }

  @Test
  void alertOverdue_secondRunSameDay_sendsNothing() {
    when(settings.findByKeyForUpdate(SyndicDispatchService.OVERDUE_MARK))
        .thenReturn(
            Optional.of(AppSetting.of(SyndicDispatchService.OVERDUE_MARK, "2026-12-30", null)));
    assertThat(service.alertOverdue()).isZero();
    verifyNoInteractions(activity, publisher);
    verify(repo, never()).findByStatusAndDueDateBeforeOrderByDueDateAsc(any(), any());
  }

  @Test
  void alertOverdue_noMarkYet_createsIt_andWithoutContactOnlyAlertsGroup() {
    when(settings.findByKeyForUpdate(SyndicDispatchService.OVERDUE_MARK))
        .thenReturn(Optional.empty());
    when(settings.saveAndFlush(any())).thenAnswer(i -> i.getArgument(0));
    Complaint c = complaint(7, ComplaintStatus.FORWARDED, today.minusDays(1), null);
    when(repo.findByStatusAndDueDateBeforeOrderByDueDateAsc(ComplaintStatus.FORWARDED, today))
        .thenReturn(List.of(c));
    when(contacts.resolve()).thenReturn(SyndicContact.none());
    assertThat(service.alertOverdue()).isEqualTo(1);
    verify(settings).saveAndFlush(any());
    verify(activity).notify(eq(ActivityAction.ALERT), any(), eq("#7"), eq(null), any());
    verifyNoInteractions(publisher);
  }

  // --- e-mail (a gestão envia da conta dela; o app só prepara e registra) ---

  @Test
  void confirmBatchByEmail_recordsEmailChannel_andSendsNothing() {
    List<UUID> ids = List.of(UUID.randomUUID());
    ComplaintBatchView view =
        new ComplaintBatchView(UUID.randomUUID(), now, "Gestor", 1, "TEXTO", DispatchChannel.EMAIL);
    when(batches.create(ids, "TEXTO", admin, DispatchChannel.EMAIL)).thenReturn(view);
    assertThat(service.confirmBatchByEmail(ids, "TEXTO", admin)).isEqualTo(view);
    verifyNoInteractions(publisher, contacts, activity);
  }

  @Test
  void confirmBatchByEmail_withoutTextOrRecipient_recordsNothing() {
    List<UUID> ids = List.of(UUID.randomUUID());
    assertThatThrownBy(() -> service.confirmBatchByEmail(ids, " ", admin))
        .extracting("code")
        .isEqualTo("INVALID_INPUT");
    doThrow(new ComplaintException("NO_SYNDIC_EMAIL", "x")).when(emails).require();
    assertThatThrownBy(() -> service.confirmBatchByEmail(ids, "TEXTO", admin))
        .extracting("code")
        .isEqualTo("NO_SYNDIC_EMAIL");
    verifyNoInteractions(batches);
  }

  @Test
  void chargeEmail_previewRecordsNothing_confirmRecordsDateAndChannel() {
    Complaint a = complaint(12, ComplaintStatus.FORWARDED, null, null);
    when(repo.findAllById(any())).thenReturn(List.of(a));
    List<UUID> ids = List.of(a.getId());

    String body = service.previewChargeEmail(ids).body();
    assertThat(body).contains("#12").contains("Parede descascando");
    assertThat(a.getLastChargedAt()).isNull();
    verifyNoInteractions(events);

    assertThat(service.confirmChargeByEmail(ids, body, admin).count()).isEqualTo(1);
    assertThat(a.getLastChargedAt()).isEqualTo(now);
    assertThat(a.drainChanges())
        .extracting(ComplaintChange::channel)
        .containsExactly(DispatchChannel.EMAIL);
    verifyNoInteractions(publisher, contacts);
  }

  @Test
  void confirmChargeByEmail_changedSincePreview_isStale_andRecordsNothing() {
    Complaint a = complaint(12, ComplaintStatus.FORWARDED, null, null);
    when(repo.findAllById(any())).thenReturn(List.of(a));
    List<UUID> ids = List.of(a.getId());
    String body = service.previewChargeEmail(ids).body();
    ReflectionTestUtils.setField(a, "dueDate", today.plusDays(3));
    assertThatThrownBy(() -> service.confirmChargeByEmail(ids, body, admin))
        .extracting("code")
        .isEqualTo("CHARGE_STALE");
    assertThat(a.getLastChargedAt()).isNull();
    verifyNoInteractions(events);
  }

  @Test
  void chargeEmail_answeredWithinDeadlineOrResolved_isInvalid() {
    Complaint answered = complaint(15, ComplaintStatus.FORWARDED, today, "Pintor amanhã");
    when(repo.findAllById(any())).thenReturn(List.of(answered));
    assertThatThrownBy(() -> service.previewChargeEmail(List.of(answered.getId())))
        .extracting("code")
        .isEqualTo("INVALID_STATE");
  }
}
