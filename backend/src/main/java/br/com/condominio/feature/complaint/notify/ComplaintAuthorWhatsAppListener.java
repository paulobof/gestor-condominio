package br.com.condominio.feature.complaint.notify;

import br.com.condominio.feature.user.User;
import br.com.condominio.feature.user.UserRepository;
import br.com.condominio.feature.whatsapp.WhatsAppNotificationClient;
import br.com.condominio.feature.whatsapp.WhatsAppOutboxEntry;
import br.com.condominio.feature.whatsapp.WhatsAppOutboxService;
import br.com.condominio.feature.whatsapp.WhatsAppTemplate;
import br.com.condominio.shared.web.FrontendLinks;
import java.time.Instant;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.HashMap;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

/**
 * Envia ao autor, por WhatsApp (outbox + retry), as mudanças da reclamação dele. AFTER_COMMIT +
 * {@code @Async}: rollback não avisa nada e falha de envio não afeta o negócio.
 *
 * <p>Não é mensagem essencial: só vai para quem deu opt-in de WhatsApp e tem telefone; sem isso,
 * ignora sem erro. Sem {@code @Transactional}: a chamada HTTP não roda dentro de transação.
 */
@Component
@RequiredArgsConstructor
@Slf4j
public class ComplaintAuthorWhatsAppListener {

  private static final DateTimeFormatter BR_DATE = DateTimeFormatter.ofPattern("dd/MM/yyyy");

  private final UserRepository users;
  private final WhatsAppOutboxService outbox;
  private final WhatsAppNotificationClient client;
  private final FrontendLinks links;

  @Async
  @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
  public void onNotice(ComplaintAuthorNotice n) {
    User author = users.findById(n.authorUserId()).orElse(null);
    if (author == null || !author.isWhatsappOptIn() || isBlank(author.getPhone())) {
      log.info(
          "complaint.notice.skipped complaintId={} kind={} reason=no_optin_or_phone",
          n.complaintId(),
          n.kind());
      return;
    }
    WhatsAppTemplate template = templateOf(n.kind());
    Map<String, Object> data = dataOf(n, author);
    WhatsAppOutboxEntry entry = outbox.enqueue(author.getPhone(), template, data);
    Instant now = Instant.now();
    try {
      client.send(author.getPhone(), template, data);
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

  static WhatsAppTemplate templateOf(ComplaintAuthorNotice.Kind kind) {
    return switch (kind) {
      case RECEIVED -> WhatsAppTemplate.COMPLAINT_RECEIVED;
      case ACCEPTED -> WhatsAppTemplate.COMPLAINT_ACCEPTED;
      case DUE_DATE_SET -> WhatsAppTemplate.COMPLAINT_DUE_DATE;
      case RESOLVED -> WhatsAppTemplate.COMPLAINT_RESOLVED;
      case REJECTED -> WhatsAppTemplate.COMPLAINT_REJECTED;
      case DISAPPROVED -> WhatsAppTemplate.COMPLAINT_DISAPPROVED;
    };
  }

  private Map<String, Object> dataOf(ComplaintAuthorNotice n, User author) {
    Map<String, Object> data = new HashMap<>();
    data.put("greetingName", author.getGreetingName() == null ? "" : author.getGreetingName());
    data.put("code", n.code());
    data.put("link", links.complaint(n.complaintId()));
    switch (n.kind()) {
      case DUE_DATE_SET -> data.put("dueDate", LocalDate.parse(n.detail()).format(BR_DATE));
      case REJECTED, DISAPPROVED -> data.put("reason", n.detail());
      case RESOLVED -> {
        if (!isBlank(n.detail())) data.put("note", n.detail());
      }
      default -> {}
    }
    return data;
  }

  private static boolean isBlank(String s) {
    return s == null || s.isBlank();
  }
}
