package br.com.condominio.feature.whatsapp;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import br.com.condominio.feature.registration.event.RegistrationDecidedEvent;
import br.com.condominio.feature.user.User;
import br.com.condominio.feature.user.UserRepository;
import br.com.condominio.shared.web.FrontendLinks;
import java.time.Instant;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

class RegistrationDecidedEventListenerTest {

  private static final String PHONE = "11999990000"; // fictício: os envios são mockados

  private UserRepository users;
  private WhatsAppOutboxService outbox;
  private WhatsAppNotificationClient client;
  private RegistrationDecidedEventListener listener;

  private final UUID userId = UUID.randomUUID();
  private final UUID outboxId = UUID.randomUUID();

  @BeforeEach
  void setUp() {
    users = mock(UserRepository.class);
    outbox = mock(WhatsAppOutboxService.class);
    client = mock(WhatsAppNotificationClient.class);
    FrontendLinks links = mock(FrontendLinks.class);
    when(links.base()).thenReturn("https://app");
    listener = new RegistrationDecidedEventListener(users, outbox, client, links);
    WhatsAppOutboxEntry entry = mock(WhatsAppOutboxEntry.class);
    when(entry.getId()).thenReturn(outboxId);
    when(outbox.enqueue(anyString(), any(), any())).thenReturn(entry);
  }

  private void resident(String phone, boolean optIn) {
    User u = mock(User.class);
    when(u.getPhone()).thenReturn(phone);
    when(u.getGreetingName()).thenReturn("Maria");
    when(u.isWhatsappOptIn()).thenReturn(optIn);
    when(users.findById(userId)).thenReturn(Optional.of(u));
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
  void aprovado_enviaAvisoComLinkDoApp_mesmoSemOptIn() {
    resident(PHONE, false);

    listener.onRegistrationDecided(RegistrationDecidedEvent.approved(userId));

    assertThat(sent(WhatsAppTemplate.REGISTRATION_APPROVED))
        .containsEntry("greetingName", "Maria")
        .containsEntry("link", "https://app");
  }

  @Test
  void recusado_enviaAvisoComMotivo_mesmoSemOptIn() {
    resident(PHONE, false);

    listener.onRegistrationDecided(
        RegistrationDecidedEvent.rejected(userId, "não é morador da unidade"));

    assertThat(sent(WhatsAppTemplate.REGISTRATION_REJECTED))
        .containsEntry("greetingName", "Maria")
        .containsEntry("reason", "não é morador da unidade");
  }

  @Test
  void recusadoSemMotivo_enviaComMotivoVazio() {
    resident(PHONE, true);

    listener.onRegistrationDecided(RegistrationDecidedEvent.rejected(userId, null));

    assertThat(sent(WhatsAppTemplate.REGISTRATION_REJECTED)).containsEntry("reason", "");
  }

  @Test
  void semTelefone_ignora() {
    resident("  ", true);

    listener.onRegistrationDecided(RegistrationDecidedEvent.approved(userId));

    verifyNoInteractions(outbox, client);
  }

  @Test
  void usuarioInexistente_ignora() {
    when(users.findById(userId)).thenReturn(Optional.empty());

    listener.onRegistrationDecided(RegistrationDecidedEvent.approved(userId));

    verifyNoInteractions(outbox, client);
  }

  @Test
  void falhaNoEnvio_marcaFailedParaORetry() {
    resident(PHONE, true);
    doThrow(new WhatsAppSendException("down")).when(client).send(anyString(), any(), any());

    listener.onRegistrationDecided(RegistrationDecidedEvent.approved(userId));

    verify(outbox).markFailed(eq(outboxId), eq("down"), any(Instant.class));
  }
}
