package br.com.condominio.feature.complaint.syndic;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Todo dia às 08:00 (America/Sao_Paulo): alerta de reclamações encaminhadas com prazo vencido. */
@Component
@RequiredArgsConstructor
@Slf4j
public class ComplaintOverdueScheduler {

  private final SyndicDispatchService dispatch;

  @Scheduled(cron = "0 0 8 * * *", zone = "America/Sao_Paulo")
  public void run() {
    try {
      dispatch.alertOverdue();
    } catch (RuntimeException ex) {
      log.warn("complaint.overdue.failure reason={}", ex.getMessage());
    }
  }
}
