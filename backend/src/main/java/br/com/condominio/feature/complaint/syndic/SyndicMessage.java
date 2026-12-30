package br.com.condominio.feature.complaint.syndic;

import br.com.condominio.feature.whatsapp.WhatsAppTemplate;
import java.util.Map;

/**
 * Mensagem de WhatsApp para a síndica, publicada dentro da transação e enviada após o commit. Sem
 * autor nem unidade: o conteúdo já vem montado só com código, tipo, local e prazo.
 */
public record SyndicMessage(String phone, WhatsAppTemplate template, Map<String, Object> data) {}
