package br.com.condominio.feature.whatsapp;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.Map;
import org.junit.jupiter.api.Test;

class WhatsAppMessageRendererTest {

  private final WhatsAppMessageRenderer renderer = new WhatsAppMessageRenderer();

  @Test
  void renderizaPasswordResetComVariaveis() {
    String msg =
        renderer.render(
            WhatsAppTemplate.PASSWORD_RESET,
            Map.of(
                "greetingName", "Paulo",
                "link", "https://app/reset?token=abc",
                "ttlMinutes", 30));
    assertThat(msg)
        .contains("Paulo")
        .contains("https://app/reset?token=abc")
        .contains("30 min")
        .contains("HELBOR TRILOGY HOME");
  }

  @Test
  void renderizaUnitJoinRequestParaOMaster() {
    String msg =
        renderer.render(
            WhatsAppTemplate.UNIT_JOIN_REQUEST,
            Map.of("greetingName", "Ana", "requesterName", "Maria", "unitCode", "702C"));
    assertThat(msg)
        .contains("Ana")
        .contains("Maria")
        .contains("702C")
        .contains("Moradores")
        .contains("HELBOR TRILOGY HOME");
  }

  @Test
  void unitJoinRequestSemUnitCodeFalha() {
    assertThatThrownBy(
            () ->
                renderer.render(
                    WhatsAppTemplate.UNIT_JOIN_REQUEST,
                    Map.of("greetingName", "Ana", "requesterName", "Maria")))
        .isInstanceOf(WhatsAppSendException.class);
  }

  @Test
  void renderizaPasswordChanged() {
    String msg =
        renderer.render(WhatsAppTemplate.PASSWORD_CHANGED, Map.of("greetingName", "Maria"));
    assertThat(msg)
        .contains("Maria")
        .contains("alterada com sucesso")
        .contains("HELBOR TRILOGY HOME");
  }

  @Test
  void renderizaInactivityWarning() {
    String msg =
        renderer.render(
            WhatsAppTemplate.INACTIVITY_WARNING, Map.of("greetingName", "João", "daysLeft", 7));
    assertThat(msg).contains("João").contains("7 dias").contains("anonimizada");
  }

  @Test
  void aceitaGreetingNameVazio() {
    String msg =
        renderer.render(
            WhatsAppTemplate.PASSWORD_RESET,
            Map.of("greetingName", "", "link", "https://x", "ttlMinutes", 15));
    assertThat(msg).contains("https://x").contains("15 min");
  }

  @Test
  void lancaQuandoCampoObrigatorioAusente() {
    assertThatThrownBy(
            () ->
                renderer.render(
                    WhatsAppTemplate.PASSWORD_RESET,
                    Map.of("greetingName", "Paulo", "ttlMinutes", 30)))
        .isInstanceOf(WhatsAppSendException.class)
        .hasMessageContaining("link");
  }

  @Test
  void lancaQuandoDataNula() {
    assertThatThrownBy(() -> renderer.render(WhatsAppTemplate.PASSWORD_CHANGED, null))
        .isInstanceOf(WhatsAppSendException.class);
  }

  @Test
  void renderizaMemberEmailChanged() {
    String msg =
        renderer.render(WhatsAppTemplate.MEMBER_EMAIL_CHANGED, Map.of("greetingName", "Carlos"));
    assertThat(msg).contains("Carlos").contains("e-mail de acesso").contains("HELBOR TRILOGY HOME");
  }

  @Test
  void memberEmailChanged_aceitaGreetingNameVazio() {
    String msg = renderer.render(WhatsAppTemplate.MEMBER_EMAIL_CHANGED, Map.of("greetingName", ""));
    assertThat(msg).contains("e-mail de acesso").contains("HELBOR TRILOGY HOME");
  }

  @Test
  void renderizaConviteDeAcesso() {
    String msg =
        renderer.render(
            WhatsAppTemplate.ACCOUNT_INVITE,
            Map.of(
                "greetingName", "Ana",
                "link", "https://app/reset?token=abc&primeiro=1",
                "ttlHours", 72));
    assertThat(msg)
        .startsWith("Olá, Ana!")
        .contains("app de moradores do HELBOR TRILOGY HOME")
        .contains("https://app/reset?token=abc&primeiro=1")
        .contains("72 horas")
        .endsWith("Se o link expirar, peça um novo a quem fez o seu cadastro.")
        .doesNotContain("Esqueci minha senha");
  }

  @Test
  void conviteSemNomeCumprimentaSemNome() {
    String msg =
        renderer.render(
            WhatsAppTemplate.ACCOUNT_INVITE,
            Map.of("greetingName", "", "link", "https://x", "ttlHours", 72));
    assertThat(msg).startsWith("Olá!").doesNotContain("Olá, !").contains("https://x");
  }

  @Test
  void conviteSemLinkFalha() {
    assertThatThrownBy(
            () ->
                renderer.render(
                    WhatsAppTemplate.ACCOUNT_INVITE, Map.of("greetingName", "Ana", "ttlHours", 72)))
        .isInstanceOf(WhatsAppSendException.class)
        .hasMessageContaining("link");
  }

  @Test
  void complaintReceived_textoExato() {
    String msg =
        renderer.render(
            WhatsAppTemplate.COMPLAINT_RECEIVED,
            Map.of("greetingName", "Ana", "code", 42, "link", "https://app/reclamacoes/x"));
    assertThat(msg)
        .isEqualTo(
            "Olá, Ana! 📝\n\nRecebemos a sua reclamação #42. A gestão vai analisar e avisamos"
                + " você por aqui.\n\nAcompanhe: https://app/reclamacoes/x");
  }

  @Test
  void complaintAccepted_semNome() {
    String msg =
        renderer.render(
            WhatsAppTemplate.COMPLAINT_ACCEPTED, Map.of("code", 42, "link", "https://app/r/x"));
    assertThat(msg)
        .isEqualTo(
            "Olá! 👍\n\nA sua reclamação #42 foi aceita e será levada à síndica.\n\n"
                + "Acompanhe: https://app/r/x");
  }

  @Test
  void complaintDueDate_comData() {
    String msg =
        renderer.render(
            WhatsAppTemplate.COMPLAINT_DUE_DATE,
            Map.of("code", 42, "dueDate", "15/01/2027", "link", "https://app/r/x"));
    assertThat(msg)
        .isEqualTo(
            "Olá! 📅\n\nA sua reclamação #42 tem prazo previsto para 15/01/2027.\n\n"
                + "Acompanhe: https://app/r/x");
  }

  @Test
  void complaintResolved_comESemNota() {
    assertThat(
            renderer.render(
                WhatsAppTemplate.COMPLAINT_RESOLVED,
                Map.of("code", 42, "note", "Lâmpada trocada", "link", "https://app/r/x")))
        .isEqualTo(
            "Olá! ✅\n\nA sua reclamação #42 foi resolvida.\n\nObservação: Lâmpada trocada"
                + "\n\nVeja os detalhes: https://app/r/x");
    assertThat(
            renderer.render(
                WhatsAppTemplate.COMPLAINT_RESOLVED, Map.of("code", 42, "link", "https://app/r/x")))
        .isEqualTo(
            "Olá! ✅\n\nA sua reclamação #42 foi resolvida.\n\nVeja os detalhes: https://app/r/x");
  }

  @Test
  void complaintRejected_comMotivo_eSemMotivoFalha() {
    assertThat(
            renderer.render(
                WhatsAppTemplate.COMPLAINT_REJECTED,
                Map.of("code", 42, "reason", "Duplicada da #40", "link", "https://app/r/x")))
        .isEqualTo(
            "Olá!\n\nA sua reclamação #42 foi recusada na análise.\n\nMotivo: Duplicada da #40"
                + "\n\nVeja os detalhes: https://app/r/x");
    assertThatThrownBy(
            () ->
                renderer.render(
                    WhatsAppTemplate.COMPLAINT_REJECTED,
                    Map.of("code", 42, "link", "https://app/r/x")))
        .isInstanceOf(WhatsAppSendException.class);
  }

  @Test
  void complaintDisapproved_comMotivo() {
    assertThat(
            renderer.render(
                WhatsAppTemplate.COMPLAINT_DISAPPROVED,
                Map.of("code", 42, "reason", "Área privativa", "link", "https://app/r/x")))
        .isEqualTo(
            "Olá!\n\nA síndica reprovou a sua reclamação #42.\n\nMotivo: Área privativa"
                + "\n\nSe o problema continuar, você pode reabrir a reclamação pelo app:"
                + " https://app/r/x");
  }

  @Test
  void syndicCharge_withLink_andWithout() {
    String items =
        "• #12 · Manutenção / Pintura · Torre 2\n• #15 · Limpeza / Hall · Térreo · prazo 10/01/2027";
    assertThat(
            renderer.render(
                WhatsAppTemplate.COMPLAINT_SYNDIC_CHARGE,
                Map.of("items", items, "link", "https://app/sindica/reclamacoes")))
        .isEqualTo(
            "Olá! 🔔\n\nA gestão do condomínio lembra que estas reclamações aguardam o seu"
                + " retorno:\n\n"
                + items
                + "\n\nResponda pelo app: https://app/sindica/reclamacoes");
    assertThat(renderer.render(WhatsAppTemplate.COMPLAINT_SYNDIC_CHARGE, Map.of("items", items)))
        .endsWith(items + "\n\nPor favor, responda à gestão por aqui.");
  }

  @Test
  void syndicOverdue_andBatch() {
    assertThat(
            renderer.render(
                WhatsAppTemplate.COMPLAINT_SYNDIC_OVERDUE, Map.of("items", "• #1 · A / B · C")))
        .isEqualTo(
            "Olá! ⏰\n\nEstas reclamações estão com o prazo vencido e ainda não foram"
                + " resolvidas:\n\n• #1 · A / B · C\n\nPor favor, responda à gestão por aqui.");
    assertThat(renderer.render(WhatsAppTemplate.COMPLAINT_SYNDIC_BATCH, Map.of("text", "LOTE")))
        .isEqualTo("LOTE");
    assertThat(
            renderer.render(
                WhatsAppTemplate.COMPLAINT_SYNDIC_BATCH,
                Map.of("text", "LOTE", "link", "https://x")))
        .isEqualTo("LOTE\n\nResponda pelo app: https://x");
  }

  @Test
  void registrationApproved_comLinkDoApp() {
    assertThat(
            renderer.render(
                WhatsAppTemplate.REGISTRATION_APPROVED,
                Map.of("greetingName", "Maria", "link", "https://app")))
        .isEqualTo(
            "Olá, Maria! 🎉\n\nSeu cadastro no HELBOR TRILOGY HOME foi aprovado. Você já pode"
                + " entrar no app:\nhttps://app");
  }

  @Test
  void registrationApproved_semLinkFalha() {
    assertThatThrownBy(
            () ->
                renderer.render(
                    WhatsAppTemplate.REGISTRATION_APPROVED, Map.of("greetingName", "Maria")))
        .isInstanceOf(WhatsAppSendException.class);
  }

  @Test
  void registrationRejected_comMotivo() {
    assertThat(
            renderer.render(
                WhatsAppTemplate.REGISTRATION_REJECTED,
                Map.of("greetingName", "Maria", "reason", "  não é morador da unidade ")))
        .isEqualTo(
            "Olá, Maria!\n\nSeu cadastro no HELBOR TRILOGY HOME não foi aprovado.\n\n"
                + "Motivo: não é morador da unidade\n\n"
                + "Se você acha que houve um engano, procure a administração do condomínio.");
  }

  @Test
  void registrationRejected_semMotivoNemNome() {
    assertThat(renderer.render(WhatsAppTemplate.REGISTRATION_REJECTED, Map.of("reason", " ")))
        .isEqualTo(
            "Olá!\n\nSeu cadastro no HELBOR TRILOGY HOME não foi aprovado.\n\n"
                + "Se você acha que houve um engano, procure a administração do condomínio.");
  }
}
