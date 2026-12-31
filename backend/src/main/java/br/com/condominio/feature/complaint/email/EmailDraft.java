package br.com.condominio.feature.complaint.email;

/** E-mail pronto para a gestão enviar da conta dela. O sistema não envia e-mail. */
public record EmailDraft(String subject, String body) {}
