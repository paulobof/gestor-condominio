package br.com.condominio.feature.complaint.dto;

import br.com.condominio.feature.complaint.ComplaintEventKind;
import br.com.condominio.feature.complaint.ComplaintStageEvent;
import br.com.condominio.feature.complaint.ComplaintStatus;
import java.time.Instant;
import java.util.List;

/**
 * Datas das etapas do ciclo atual (o que vem depois da última reabertura). Só datas, por
 * construção: vai igual para o autor, os vizinhos, a gestão e a síndica. O envio original é o
 * {@code createdAt} da reclamação e o prazo é o {@code dueDate}.
 *
 * @param reopenedAt última reabertura; nulo se nunca foi reaberta
 * @param receivedAt início da análise pela gestão
 * @param acceptedAt aceite pela gestão (some se ela voltar para análise)
 * @param forwardedAt envio para a síndica
 * @param closedAt resolvida, reprovada ou recusada
 */
public record ComplaintProgress(
    Instant reopenedAt,
    Instant receivedAt,
    Instant acceptedAt,
    Instant forwardedAt,
    Instant closedAt) {

  /** {@code events}: histórico da reclamação em ordem cronológica. */
  public static ComplaintProgress of(List<ComplaintStageEvent> events) {
    Instant reopened = null;
    Instant received = null;
    Instant accepted = null;
    Instant forwarded = null;
    Instant closed = null;
    for (ComplaintStageEvent e : events) {
      if (e.kind() == ComplaintEventKind.REOPENED) {
        reopened = e.createdAt();
        received = null;
        accepted = null;
        forwarded = null;
        closed = null;
      } else if (e.kind() == ComplaintEventKind.STATUS_CHANGED) {
        switch (ComplaintStatus.valueOf(e.toValue())) {
          case IN_REVIEW -> {
            // Voltar de "aceita" para análise desfaz o aceite, mas não muda quando foi recebida.
            if (received == null) received = e.createdAt();
            accepted = null;
          }
          case READY -> accepted = e.createdAt();
          case FORWARDED -> forwarded = e.createdAt();
          case RESOLVED, REJECTED, DISAPPROVED -> closed = e.createdAt();
          case OPEN -> {}
        }
      }
    }
    return new ComplaintProgress(reopened, received, accepted, forwarded, closed);
  }
}
