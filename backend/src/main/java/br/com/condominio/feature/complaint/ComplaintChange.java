package br.com.condominio.feature.complaint;

import java.util.UUID;

/**
 * Mudança registrada pelo agregado; vira {@link ComplaintEvent} após o save. Sem PII. {@code
 * onBehalfOfSyndic}: ação da síndica registrada pela gestão em nome dela.
 */
public record ComplaintChange(
    ComplaintEventKind kind,
    UUID actorId,
    String fromValue,
    String toValue,
    boolean onBehalfOfSyndic) {

  public ComplaintChange(ComplaintEventKind kind, UUID actorId, String fromValue, String toValue) {
    this(kind, actorId, fromValue, toValue, false);
  }
}
