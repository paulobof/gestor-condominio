package br.com.condominio.feature.complaint.notify;

import br.com.condominio.feature.complaint.Complaint;
import br.com.condominio.feature.complaint.notify.ComplaintAuthorNotice.Kind;
import lombok.RequiredArgsConstructor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Component;

/** Ponto único para os services avisarem o autor; o envio acontece só depois do commit. */
@Component
@RequiredArgsConstructor
public class ComplaintAuthorNotifier {

  private final ApplicationEventPublisher publisher;

  public void notify(Complaint c, Kind kind, String detail) {
    publisher.publishEvent(
        new ComplaintAuthorNotice(c.getId(), c.getCode(), c.getAuthorUserId(), kind, detail));
  }

  public void notify(Complaint c, Kind kind) {
    notify(c, kind, null);
  }
}
