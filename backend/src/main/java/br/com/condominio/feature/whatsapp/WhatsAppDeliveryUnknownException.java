package br.com.condominio.feature.whatsapp;

/**
 * O pedido saiu, mas não veio resposta (timeout ou conexão cortada): o gateway pode já ter
 * entregado. Não entra no {@code @Retry} imediato, que repetiria a mensagem em segundos; a outbox
 * tenta de novo no ciclo seguinte.
 */
public class WhatsAppDeliveryUnknownException extends WhatsAppSendException {
  public WhatsAppDeliveryUnknownException(String message, Throwable cause) {
    super(message, cause);
  }
}
