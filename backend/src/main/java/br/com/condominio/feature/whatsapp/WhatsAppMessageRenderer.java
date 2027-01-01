package br.com.condominio.feature.whatsapp;

import java.util.Map;
import org.springframework.stereotype.Component;

/**
 * Renderiza o texto final (PT-BR) das mensagens WhatsApp a partir do {@link WhatsAppTemplate} e do
 * mapa de {@code data}. Antes a renderização era responsabilidade do bot intermediário; com a
 * integração direta no Evolution API (que só recebe texto pronto) ela passou para o backend.
 *
 * <p>Campo obrigatório ausente/nulo lança {@link WhatsAppSendException} — nunca envia texto com
 * {@code null} ou placeholder cru.
 */
@Component
public class WhatsAppMessageRenderer {

  private static final String CONDO = "HELBOR TRILOGY HOME";

  public String render(WhatsAppTemplate template, Map<String, Object> data) {
    Map<String, Object> d = data == null ? Map.of() : data;
    return switch (template) {
      case PASSWORD_RESET ->
          "Olá, "
              + req(d, "greetingName", template)
              + "! 👋\n\n"
              + "Você pediu a redefinição da sua senha no "
              + CONDO
              + ".\n\n"
              + "Crie uma nova senha pelo link (válido por "
              + req(d, "ttlMinutes", template)
              + " min):\n"
              + req(d, "link", template)
              + "\n\n"
              + "Não foi você? Pode ignorar esta mensagem.";
      case PASSWORD_CHANGED ->
          "Olá, "
              + req(d, "greetingName", template)
              + "! ✅\n\n"
              + "Sua senha do "
              + CONDO
              + " foi alterada com sucesso.\n\n"
              + "Não reconhece? Fale com a administração imediatamente.";
      case INACTIVITY_WARNING ->
          "Olá, "
              + req(d, "greetingName", template)
              + ".\n\n"
              + "Sua conta no "
              + CONDO
              + " será anonimizada em "
              + req(d, "daysLeft", template)
              + " dias por inatividade (LGPD). Faça login para mantê-la ativa.";
      case MEMBER_EMAIL_CHANGED ->
          "Olá, "
              + req(d, "greetingName", template)
              + "! ℹ️\n\n"
              + "O e-mail de acesso da sua conta no "
              + CONDO
              + " foi atualizado pelo responsável da sua unidade.\n\n"
              + "Não reconhece esta alteração? Fale com a administração imediatamente.";
      case UNIT_JOIN_REQUEST ->
          "Olá, "
              + req(d, "greetingName", template)
              + "! 🔔\n\n"
              + req(d, "requesterName", template)
              + " se cadastrou no "
              + CONDO
              + " informando a unidade "
              + req(d, "unitCode", template)
              + ", que é a sua.\n\n"
              + "Só entra depois que você aprovar. Abra o app em *Moradores* para aprovar ou "
              + "recusar.\n\n"
              + "Não conhece essa pessoa? Recuse — nada acontece sem você.";
      case ACTIVITY_ALERT -> req(d, "text", template);
      case ACCOUNT_INVITE ->
          greeting(d)
              + " 👋\n\n"
              + "Seu acesso ao app de moradores do "
              + CONDO
              + " foi criado.\n\n"
              + "Crie a sua senha pelo link (válido por "
              + req(d, "ttlHours", template)
              + " horas):\n"
              + req(d, "link", template)
              + "\n\n"
              + "Se o link expirar, peça um novo a quem fez o seu cadastro.";
      case COMPLAINT_RECEIVED ->
          greeting(d)
              + " 📝\n\n"
              + "Recebemos a sua reclamação #"
              + req(d, "code", template)
              + ". A gestão vai analisar e avisamos você por aqui.\n\n"
              + "Acompanhe: "
              + req(d, "link", template);
      case COMPLAINT_ACCEPTED ->
          greeting(d)
              + " 👍\n\n"
              + "A sua reclamação #"
              + req(d, "code", template)
              + " foi aceita e será levada à síndica.\n\n"
              + "Acompanhe: "
              + req(d, "link", template);
      case COMPLAINT_DUE_DATE ->
          greeting(d)
              + " 📅\n\n"
              + "A sua reclamação #"
              + req(d, "code", template)
              + " tem prazo previsto para "
              + req(d, "dueDate", template)
              + ".\n\n"
              + "Acompanhe: "
              + req(d, "link", template);
      case COMPLAINT_RESOLVED ->
          greeting(d)
              + " ✅\n\n"
              + "A sua reclamação #"
              + req(d, "code", template)
              + " foi resolvida."
              + optional(d, "note", "\n\nObservação: ")
              + "\n\nVeja os detalhes: "
              + req(d, "link", template);
      case COMPLAINT_REJECTED ->
          greeting(d)
              + "\n\n"
              + "A sua reclamação #"
              + req(d, "code", template)
              + " foi recusada na análise.\n\n"
              + "Motivo: "
              + req(d, "reason", template)
              + "\n\nVeja os detalhes: "
              + req(d, "link", template);
      case COMPLAINT_DISAPPROVED ->
          greeting(d)
              + "\n\n"
              + "A síndica reprovou a sua reclamação #"
              + req(d, "code", template)
              + ".\n\n"
              + "Motivo: "
              + req(d, "reason", template)
              + "\n\nSe o problema continuar, você pode reabrir a reclamação pelo app: "
              + req(d, "link", template);
      case COMPLAINT_SYNDIC_BATCH -> req(d, "text", template) + syndicTail(d, false);
      case COMPLAINT_SYNDIC_CHARGE ->
          "Olá! 🔔\n\n"
              + "A gestão do condomínio lembra que estas reclamações aguardam o seu retorno:\n\n"
              + req(d, "items", template)
              + syndicTail(d, true);
      case COMPLAINT_SYNDIC_OVERDUE ->
          "Olá! ⏰\n\n"
              + "Estas reclamações estão com o prazo vencido e ainda não foram resolvidas:\n\n"
              + req(d, "items", template)
              + syndicTail(d, true);
      case REGISTRATION_APPROVED ->
          greeting(d)
              + " 🎉\n\n"
              + "Seu cadastro no "
              + CONDO
              + " foi aprovado. Você já pode entrar no app:\n"
              + req(d, "link", template);
      case REGISTRATION_REJECTED ->
          greeting(d)
              + "\n\n"
              + "Seu cadastro no "
              + CONDO
              + " não foi aprovado."
              + optional(d, "reason", "\n\nMotivo: ")
              + "\n\nSe você acha que houve um engano, procure a administração do condomínio.";
    };
  }

  /** "Olá, Nome!" ou só "Olá!" quando não há nome de tratamento. */
  private static String greeting(Map<String, Object> data) {
    Object name = data.get("greetingName");
    String n = name == null ? "" : String.valueOf(name).trim();
    return n.isEmpty() ? "Olá!" : "Olá, " + n + "!";
  }

  /** Trecho opcional: {@code prefix + valor}, ou vazio quando o campo falta ou está em branco. */
  /** Fim das mensagens à síndica: link da tela dela, se usa o app; senão pede retorno por aqui. */
  private static String syndicTail(Map<String, Object> d, boolean askReplyWithoutLink) {
    String link = optional(d, "link", "");
    if (!link.isEmpty()) return "\n\nResponda pelo app: " + link;
    return askReplyWithoutLink ? "\n\nPor favor, responda à gestão por aqui." : "";
  }

  private static String optional(Map<String, Object> data, String key, String prefix) {
    Object v = data.get(key);
    String s = v == null ? "" : String.valueOf(v).strip();
    return s.isEmpty() ? "" : prefix + s;
  }

  private static String req(Map<String, Object> data, String key, WhatsAppTemplate template) {
    Object value = data.get(key);
    if (value == null) {
      throw new WhatsAppSendException(
          "Campo '" + key + "' ausente no data do template " + template);
    }
    return String.valueOf(value);
  }
}
