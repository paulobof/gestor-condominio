package br.com.condominio.feature.complaint;

/** Por onde a gestão levou a reclamação (ou a cobrança) à síndica. */
public enum DispatchChannel {
  /** O app preparou o e-mail e a gestão confirmou que enviou, da conta dela. */
  EMAIL,
  /** Enviada pelo app, via WhatsApp. */
  WHATSAPP,
  /** Entregue por fora do app. */
  OTHER
}
