package br.com.condominio.feature.complaint.batch.dto;

import br.com.condominio.feature.complaint.email.EmailDraft;

/**
 * {@code text}: o texto do lote (o que é conferido e gravado); {@code email}: o mesmo, como e-mail.
 */
public record BatchPreview(String text, int count, EmailDraft email) {}
