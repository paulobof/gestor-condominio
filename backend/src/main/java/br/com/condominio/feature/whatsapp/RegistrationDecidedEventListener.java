package br.com.condominio.feature.whatsapp;

import br.com.condominio.feature.registration.event.RegistrationDecidedEvent;
import br.com.condominio.feature.user.User;
import br.com.condominio.feature.user.UserRepository;
import br.com.condominio.shared.web.FrontendLinks;
import java.time.Instant;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

/**
 * Avisa o morador, por WhatsApp (outbox + retry), que o cadastro dele foi aprovado ou recusado.
 *
 * <p>Mensagem sobre a própria conta: envia independentemente do opt-in de WhatsApp (o opt-in cobre
 * avisos de reclamações e afins). Só não envia quando não há telefone. Sem {@code @Transactional}:
 * a chamada HTTP ao Evolution não pode rodar dentro de transação (CLAUDE.md).
 */
@Component
@RequiredArgsConstructor
@Slf4j
public class RegistrationDecidedEventListener {

  private final UserRepository users;
  private final WhatsAppOutboxService outbox;
  private final WhatsAppNotificationClient client;
  private final FrontendLinks links;

  @Async
  @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
  public void onRegistrationDecided(RegistrationDecidedEvent e) {
    User user = users.findById(e.userId()).orElse(null);
    if (user == null || user.getPhone() == null || user.getPhone().isBlank()) {
      log.info(
          "registration.decided.notice.skipped userId={} decision={} reason=no_phone",
          e.userId(),
          e.decision());
      return;
    }
    String greetingName = user.getGreetingName() == null ? "" : user.getGreetingName();
    WhatsAppTemplate template;
    Map<String, Object> data;
    if (e.decision() == RegistrationDecidedEvent.Decision.APPROVED) {
      template = WhatsAppTemplate.REGISTRATION_APPROVED;
      data = Map.of("greetingName", greetingName, "link", links.base());
    } else {
      template = WhatsAppTemplate.REGISTRATION_REJECTED;
      data = Map.of("greetingName", greetingName, "reason", e.reason() == null ? "" : e.reason());
    }
    sendAndRecord(user.getPhone(), template, data);
  }

  private void sendAndRecord(String toPhone, WhatsAppTemplate template, Map<String, Object> data) {
    WhatsAppOutboxEntry entry = outbox.enqueue(toPhone, template, data);
    Instant now = Instant.now();
    try {
      client.send(toPhone, template, data);
      outbox.markSent(entry.getId(), now);
      log.info("whatsapp.send.success template={} outboxId={}", template, entry.getId());
    } catch (RuntimeException ex) {
      outbox.markFailed(entry.getId(), ex.getMessage(), now);
      log.warn(
          "whatsapp.send.failure template={} outboxId={} reason={}",
          template,
          entry.getId(),
          ex.getMessage());
    }
  }
}
