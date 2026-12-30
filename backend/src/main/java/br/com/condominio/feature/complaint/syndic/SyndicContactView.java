package br.com.condominio.feature.complaint.syndic;

/**
 * Estado do destino para a tela da gestão. {@code configuredPhone}: o número salvo em "WhatsApp da
 * síndica" (a gestão o editou e pode ver). {@code maskedPhone}: o destino efetivo, mascarado.
 */
public record SyndicContactView(
    SyndicContact.Source source, boolean available, String maskedPhone, String configuredPhone) {}
