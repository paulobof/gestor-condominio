package br.com.condominio.feature.whatsapp;

/**
 * Templates de mensagem WhatsApp suportados pelo bot do Paulo. O bot renderiza o texto final a
 * partir do template + data; a app só envia esse enum + os campos esperados.
 */
public enum WhatsAppTemplate {
  /** Reset de senha. Espera data: {@code {greetingName, link, ttlMinutes}}. */
  PASSWORD_RESET,
  /** Senha alterada com sucesso (informativo). Espera data: {@code {greetingName}}. */
  PASSWORD_CHANGED,
  /** Aviso de inatividade prestes a anonimizar conta. Espera: {@code {greetingName, daysLeft}}. */
  INACTIVITY_WARNING,
  /**
   * E-mail de acesso do morador alterado pelo master da unidade. Espera data: {@code
   * {greetingName}}.
   */
  MEMBER_EMAIL_CHANGED,
  /**
   * Pedido de acesso a uma unidade que já tem master — vai para o master. Espera data: {@code
   * {greetingName, requesterName, unitCode}}.
   */
  UNIT_JOIN_REQUEST,
  /** Aviso de atividade pro grupo de admins. Espera data: {@code {text}} (texto já pronto). */
  ACTIVITY_ALERT,
  /**
   * Convite de primeiro acesso (cadastro feito pelo master/admin): link para a pessoa criar a
   * própria senha. Espera data: {@code {greetingName (pode ser vazio), link, ttlHours}}.
   */
  ACCOUNT_INVITE,
  /** Reclamação recebida. Espera: {@code {greetingName?, code, link}}. */
  COMPLAINT_RECEIVED,
  /**
   * Reclamação aceita na triagem, será levada à síndica. Espera: {@code {greetingName?, code,
   * link}}.
   */
  COMPLAINT_ACCEPTED,
  /** Prazo definido/alterado. Espera: {@code {greetingName?, code, dueDate (dd/MM/yyyy), link}}. */
  COMPLAINT_DUE_DATE,
  /** Reclamação resolvida. Espera: {@code {greetingName?, code, note?, link}}. */
  COMPLAINT_RESOLVED,
  /** Reclamação recusada na triagem. Espera: {@code {greetingName?, code, reason, link}}. */
  COMPLAINT_REJECTED,
  /** Reclamação reprovada pela síndica. Espera: {@code {greetingName?, code, reason, link}}. */
  COMPLAINT_DISAPPROVED,
  /** Lote de reclamações enviado à síndica. Espera: {@code {text, link?}}. */
  COMPLAINT_SYNDIC_BATCH,
  /** Cobrança à síndica. Espera: {@code {items, link?}} ({@code items}: linhas já montadas). */
  COMPLAINT_SYNDIC_CHARGE,
  /** Prazo vencido, aviso diário à síndica. Espera: {@code {items, link?}}. */
  COMPLAINT_SYNDIC_OVERDUE,
  /** Cadastro do morador aprovado. Espera: {@code {greetingName?, link}} (link do app). */
  REGISTRATION_APPROVED,
  /** Cadastro do morador recusado. Espera: {@code {greetingName?, reason?}}. */
  REGISTRATION_REJECTED
}
