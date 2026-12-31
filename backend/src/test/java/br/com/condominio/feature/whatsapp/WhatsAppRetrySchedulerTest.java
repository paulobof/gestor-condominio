package br.com.condominio.feature.whatsapp;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

class WhatsAppRetrySchedulerTest {

  private final WhatsAppOutboxService outbox = mock(WhatsAppOutboxService.class);
  private final WhatsAppNotificationClient client = mock(WhatsAppNotificationClient.class);
  private final WhatsAppRetryScheduler scheduler =
      new WhatsAppRetryScheduler(outbox, client, new WhatsAppProperties(), new ObjectMapper());
  private final WhatsAppOutboxEntry entry =
      WhatsAppOutboxEntry.create("5511999990000", WhatsAppTemplate.COMPLAINT_ACCEPTED, "{}");

  @BeforeEach
  void setUp() {
    ReflectionTestUtils.setField(entry, "id", UUID.randomUUID());
    when(outbox.listRetryable(anyInt(), anyInt(), any())).thenReturn(List.of(entry));
  }

  @Test
  void claimedEntry_isSentOnceAndMarked() {
    when(outbox.claim(eq(entry.getId()), any())).thenReturn(true);
    scheduler.process();
    verify(client).send(entry.getToPhone(), entry.getTemplate(), Map.of());
    verify(outbox).markSent(eq(entry.getId()), any());
  }

  @Test
  void entryTakenByAnotherInstance_isNotSent() {
    when(outbox.claim(eq(entry.getId()), any())).thenReturn(false);
    scheduler.process();
    verifyNoInteractions(client);
    verify(outbox, never()).markSent(any(), any());
    verify(outbox, never()).markFailed(any(), any(), any());
  }

  @Test
  void sendFailure_isMarkedFailed() {
    when(outbox.claim(eq(entry.getId()), any())).thenReturn(true);
    doThrow(new WhatsAppSendException("timeout")).when(client).send(any(), any(), any());
    scheduler.process();
    verify(outbox).markFailed(eq(entry.getId()), eq("timeout"), any());
  }
}
