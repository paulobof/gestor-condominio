package br.com.condominio.feature.complaint.notify;

import java.util.UUID;

/**
 * Aviso ao autor de uma reclamação, publicado pelos services e enviado por WhatsApp em AFTER_COMMIT
 * pelo {@link ComplaintAuthorWhatsAppListener}. {@code detail} depende do tipo: data do prazo
 * (ISO), motivo da recusa ou nota da resolução (pode ser nula).
 */
public record ComplaintAuthorNotice(
    UUID complaintId, Long code, UUID authorUserId, Kind kind, String detail) {

  public enum Kind {
    /** Reclamação aberta: confirmação de recebimento. */
    RECEIVED,
    /** Aceita na triagem (READY): será levada à síndica. */
    ACCEPTED,
    /** Prazo definido ou alterado. {@code detail} = data ISO. */
    DUE_DATE_SET,
    /** Resolvida. {@code detail} = nota (opcional). */
    RESOLVED,
    /** Recusada na triagem. {@code detail} = motivo. */
    REJECTED,
    /** Reprovada pela síndica. {@code detail} = motivo. */
    DISAPPROVED
  }
}
