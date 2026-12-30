package br.com.condominio.feature.complaint.syndic;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

import br.com.condominio.feature.whatsapp.WhatsAppNotificationClient;
import br.com.condominio.feature.whatsapp.WhatsAppOutboxEntry;
import br.com.condominio.feature.whatsapp.WhatsAppOutboxService;
import br.com.condominio.feature.whatsapp.WhatsAppTemplate;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class SyndicWhatsAppListenerTest {

  private final WhatsAppOutboxService outbox = mock(WhatsAppOutboxService.class);
  private final WhatsAppNotificationClient client = mock(WhatsAppNotificationClient.class);
  private final SyndicWhatsAppListener listener = new SyndicWhatsAppListener(outbox, client);
  private final SyndicMessage msg =
      new SyndicMessage(
          "11988887777", WhatsAppTemplate.COMPLAINT_SYNDIC_BATCH, Map.of("text", "T"));

  private WhatsAppOutboxEntry entry() {
    WhatsAppOutboxEntry e = mock(WhatsAppOutboxEntry.class);
    when(e.getId()).thenReturn(UUID.randomUUID());
    return e;
  }

  @Test
  void enqueuesThenSendsAndMarksSent() {
    WhatsAppOutboxEntry e = entry();
    when(outbox.enqueue(any(), any(), any())).thenReturn(e);
    listener.onMessage(msg);
    verify(outbox).enqueue("11988887777", WhatsAppTemplate.COMPLAINT_SYNDIC_BATCH, msg.data());
    verify(client).send("11988887777", WhatsAppTemplate.COMPLAINT_SYNDIC_BATCH, msg.data());
    verify(outbox).markSent(eq(e.getId()), any());
  }

  @Test
  void sendFailure_marksFailedForRetry() {
    WhatsAppOutboxEntry e = entry();
    when(outbox.enqueue(any(), any(), any())).thenReturn(e);
    doThrow(new RuntimeException("boom")).when(client).send(any(), any(), any());
    listener.onMessage(msg);
    verify(outbox).markFailed(eq(e.getId()), anyString(), any());
  }
}
