package br.com.condominio.feature.complaint.syndic;

import br.com.condominio.feature.whatsapp.WhatsAppNotificationClient;
import br.com.condominio.feature.whatsapp.WhatsAppOutboxEntry;
import br.com.condominio.feature.whatsapp.WhatsAppOutboxService;
import java.time.Instant;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

/**
 * Envia à síndica (outbox + retry). AFTER_COMMIT + {@code @Async}: se a transação voltar (ex.: lote
 * desatualizado), nada é enviado. É mensagem de trabalho, não promocional: não depende de opt-in.
 */
@Component
@RequiredArgsConstructor
@Slf4j
public class SyndicWhatsAppListener {

  private final WhatsAppOutboxService outbox;
  private final WhatsAppNotificationClient client;

  @Async
  @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
  public void onMessage(SyndicMessage m) {
    WhatsAppOutboxEntry entry = outbox.enqueue(m.phone(), m.template(), m.data());
    Instant now = Instant.now();
    try {
      client.send(m.phone(), m.template(), m.data());
      outbox.markSent(entry.getId(), now);
      log.info("whatsapp.send.success template={} outboxId={}", m.template(), entry.getId());
    } catch (RuntimeException ex) {
      outbox.markFailed(entry.getId(), ex.getMessage(), now);
      log.warn(
          "whatsapp.send.failure template={} outboxId={} reason={}",
          m.template(),
          entry.getId(),
          ex.getMessage());
    }
  }
}
