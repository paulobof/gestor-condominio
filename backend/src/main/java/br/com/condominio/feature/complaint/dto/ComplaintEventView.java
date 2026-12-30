package br.com.condominio.feature.complaint.dto;

import br.com.condominio.feature.complaint.ComplaintEventKind;
import java.time.Instant;

/**
 * Item do histórico na gestão. {@code byAuthor}: ação do próprio autor; nesse caso {@code
 * actorName} só vem para quem tem COMPLAINT_AUTHOR_VIEW.
 */
public record ComplaintEventView(
    ComplaintEventKind kind,
    String actorName,
    boolean byAuthor,
    boolean onBehalfOfSyndic,
    String fromValue,
    String toValue,
    Instant createdAt) {}
