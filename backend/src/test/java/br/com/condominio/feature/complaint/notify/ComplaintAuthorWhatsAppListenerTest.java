package br.com.condominio.feature.complaint.notify;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

import br.com.condominio.feature.complaint.notify.ComplaintAuthorNotice.Kind;
import br.com.condominio.feature.user.User;
import br.com.condominio.feature.user.UserRepository;
import br.com.condominio.feature.whatsapp.WhatsAppNotificationClient;
import br.com.condominio.feature.whatsapp.WhatsAppOutboxEntry;
import br.com.condominio.feature.whatsapp.WhatsAppOutboxService;
import br.com.condominio.feature.whatsapp.WhatsAppSendException;
import br.com.condominio.feature.whatsapp.WhatsAppTemplate;
import br.com.condominio.shared.web.FrontendLinks;
import java.time.Instant;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

class ComplaintAuthorWhatsAppListenerTest {

  private static final String PHONE = "11999990000"; // fictício: os envios são mockados

  private UserRepository users;
  private WhatsAppOutboxService outbox;
  private WhatsAppNotificationClient client;
  private FrontendLinks links;
  private ComplaintAuthorWhatsAppListener listener;

  private final UUID author = UUID.randomUUID();
  private final UUID complaintId = UUID.randomUUID();
  private final UUID outboxId = UUID.randomUUID();

  @BeforeEach
  void setUp() {
    users = mock(UserRepository.class);
    outbox = mock(WhatsAppOutboxService.class);
    client = mock(WhatsAppNotificationClient.class);
    links = mock(FrontendLinks.class);
    listener = new ComplaintAuthorWhatsAppListener(users, outbox, client, links);
    when(links.complaint(complaintId)).thenReturn("https://app/reclamacoes/" + complaintId);
    WhatsAppOutboxEntry entry = mock(WhatsAppOutboxEntry.class);
    when(entry.getId()).thenReturn(outboxId);
    when(outbox.enqueue(anyString(), any(), any())).thenReturn(entry);
  }

  private void author(boolean optIn, String phone) {
    User u = mock(User.class);
    when(u.isWhatsappOptIn()).thenReturn(optIn);
    when(u.getPhone()).thenReturn(phone);
    when(u.getGreetingName()).thenReturn("Ana");
    when(users.findById(author)).thenReturn(Optional.of(u));
  }

  private ComplaintAuthorNotice notice(Kind kind, String detail) {
    return new ComplaintAuthorNotice(complaintId, 42L, author, kind, detail);
  }

  @SuppressWarnings("unchecked")
  private Map<String, Object> sent(WhatsAppTemplate template) {
    ArgumentCaptor<Map<String, Object>> data = ArgumentCaptor.forClass(Map.class);
    verify(outbox).enqueue(eq(PHONE), eq(template), data.capture());
    verify(client).send(eq(PHONE), eq(template), any());
    verify(outbox).markSent(eq(outboxId), any(Instant.class));
    return data.getValue();
  }

  @Test
  void received_sendsConfirmationWithLink() {
    author(true, PHONE);
    listener.onNotice(notice(Kind.RECEIVED, null));
    Map<String, Object> data = sent(WhatsAppTemplate.COMPLAINT_RECEIVED);
    assertThat(data)
        .containsEntry("code", 42L)
        .containsEntry("greetingName", "Ana")
        .containsEntry("link", "https://app/reclamacoes/" + complaintId);
  }

  @Test
  void accepted_usesAcceptedTemplate() {
    author(true, PHONE);
    listener.onNotice(notice(Kind.ACCEPTED, null));
    sent(WhatsAppTemplate.COMPLAINT_ACCEPTED);
  }

  @Test
  void dueDate_isFormattedInBrazilianStyle() {
    author(true, PHONE);
    listener.onNotice(notice(Kind.DUE_DATE_SET, "2027-01-15"));
    assertThat(sent(WhatsAppTemplate.COMPLAINT_DUE_DATE)).containsEntry("dueDate", "15/01/2027");
  }

  @Test
  void rejected_carriesReason() {
    author(true, PHONE);
    listener.onNotice(notice(Kind.REJECTED, "Duplicada"));
    assertThat(sent(WhatsAppTemplate.COMPLAINT_REJECTED)).containsEntry("reason", "Duplicada");
  }

  @Test
  void resolved_withoutNote_omitsNote() {
    author(true, PHONE);
    listener.onNotice(notice(Kind.RESOLVED, null));
    assertThat(sent(WhatsAppTemplate.COMPLAINT_RESOLVED)).doesNotContainKey("note");
  }

  @Test
  void withoutOptIn_sendsNothing() {
    author(false, PHONE);
    listener.onNotice(notice(Kind.RECEIVED, null));
    verifyNoInteractions(outbox, client);
  }

  @Test
  void withoutPhone_sendsNothingAndDoesNotFail() {
    author(true, " ");
    listener.onNotice(notice(Kind.RECEIVED, null));
    verifyNoInteractions(outbox, client);
  }

  @Test
  void authorGone_sendsNothing() {
    when(users.findById(author)).thenReturn(Optional.empty());
    listener.onNotice(notice(Kind.RECEIVED, null));
    verifyNoInteractions(outbox, client);
  }

  @Test
  void gatewayFailure_marksFailedForRetry() {
    author(true, PHONE);
    doThrow(new WhatsAppSendException("timeout")).when(client).send(any(), any(), any());
    listener.onNotice(notice(Kind.RECEIVED, null));
    verify(outbox).markFailed(eq(outboxId), eq("timeout"), any(Instant.class));
  }

  @Test
  void disapproved_carriesReason() {
    author(true, PHONE);
    listener.onNotice(notice(Kind.DISAPPROVED, "Área privativa"));
    assertThat(sent(WhatsAppTemplate.COMPLAINT_DISAPPROVED))
        .containsEntry("reason", "Área privativa");
  }
}
